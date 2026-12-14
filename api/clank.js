// CLANK engine: one Vercel function.
// Every coin launched here is a pump.fun coin whose on-chain creator is its own "clanker" wallet. The creator fees
// that pump.fun pays on every trade land in that wallet's creator vault; the keeper claims them, trades them by the
// clanker's public rules (a model may pick among the candidates the rules allow), and pays 70% of any profit above
// the high-water mark to the coin's holders in SOL. Every action carries a memo, so the chain is the log.
'use strict';
const { Connection, PublicKey, Keypair, SystemProgram, ComputeBudgetProgram, Transaction, TransactionInstruction, TransactionMessage, VersionedTransaction, AddressLookupTableAccount } = require('@solana/web3.js');
const SPL = require('@solana/spl-token');
const BN = require('bn.js');
const bs58 = (m => m.default || m)(require('bs58'));
const crypto = require('crypto');
const CFG = require('./clank-config.json');
let _pump = null; const pump = () => _pump || (_pump = require('@pump-fun/pump-sdk')); // heavy, so only loaded by the routes that need it

// ---------------------------------------------------------------- environment
const ENV = process.env;
const RPCS = [ENV.RPC_URL, ...(ENV.RPC_ONLY ? [] : ['https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com'])].filter(Boolean);
const JUP = ENV.JUP_BASE || (ENV.JUP_API_KEY ? 'https://api.jup.ag' : 'https://lite-api.jup.ag');
const JUP_H = ENV.JUP_API_KEY ? { 'x-api-key': ENV.JUP_API_KEY } : {};
const AI_URL = ENV.AI_GATEWAY_URL || 'https://ai-gateway.vercel.sh/v1/chat/completions';
const SOL = 'So11111111111111111111111111111111111111112';
const MEMO = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
const TAG = new PublicKey(ENV.CLANK_TAG || CFG.tag);
const ORDER = CFG.order, BOT = CFG.bots, KINDS = [...ORDER, 'fleet'];
const KEEP = CFG.keeper, PAY = CFG.payout, SPLIT = CFG.split.holders / 100;
const LAMPORTS = 1e9;
const MASTER = () => (ENV.CLANK_MASTER && ENV.CLANK_MASTER.length >= 32 ? ENV.CLANK_MASTER : null);
const LIVE = () => ENV.CLANK_LIVE === '1' || ENV.CLANK_LIVE === 'true';
const AI_ON = () => ENV.CLANK_AI !== 'off';
const MODEL = () => ENV.CLANK_MODEL || CFG.ai.model;
const EXCLUDE = new Set(CFG.exclude);

// ---------------------------------------------------------------- small helpers
const sleep = ms => new Promise(r => setTimeout(r, ms));
const httpErr = (status, msg) => Object.assign(new Error(msg), { status });
const out = (res, code, b, cache) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.setHeader('cache-control', cache || 'no-store'); res.end(JSON.stringify(b)); };
const body = req => new Promise(ok => { if (req.body) return ok(typeof req.body === 'string' ? safeJSON(req.body) : req.body); let d = ''; req.on('data', c => { d += c; if (d.length > 3e6) d = ''; }); req.on('end', () => ok(safeJSON(d))); });
const safeJSON = s => { try { return JSON.parse(s || '{}'); } catch { return {}; } };
const pk = (s, what) => { try { return new PublicKey(String(s || '').trim()); } catch { throw new Error(what || 'bad address'); } };
const wallet = (s, what) => { const p = pk(s, what); if (!PublicKey.isOnCurve(p.toBytes())) throw new Error((what || 'that address') + ': not a wallet anyone can sign with'); return p; };
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>"\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const lam = x => Math.round(Number(x) * LAMPORTS);
const sol = l => Number(l) / LAMPORTS;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const num = x => (x == null || !isFinite(+x) ? null : +x);
const host = req => ENV.SITE_URL ? ENV.SITE_URL.replace(/\/$/, '') : `https://${req.headers['x-forwarded-host'] || req.headers.host}`;
const cache = new Map();
function memo(k, ttl, fn) { const c = cache.get(k); if (c && Date.now() - c.t < ttl) return c.p; const p = Promise.resolve().then(fn); cache.set(k, { t: Date.now(), p }); p.catch(() => cache.delete(k)); if (cache.size > 3000) cache.delete(cache.keys().next().value); return p; }

// ---------------------------------------------------------------- RPC: several endpoints, the first that answers wins
async function rpcFetch(url, opts) { let last = null; for (let round = 0; round < 2; round++) { for (const u of RPCS) { try { const r = await fetch(u, { ...opts, signal: AbortSignal.timeout(15000) }); if (r.status === 429 || r.status === 401 || r.status === 403 || r.status >= 500) { last = r; continue; } return r; } catch (e) { last = e; } } await sleep(500); } if (last instanceof Error) throw last; return last; }
const conn = new Connection(RPCS[0], { commitment: 'confirmed', fetch: rpcFetch, disableRetryOnRateLimit: true });
async function rpc(method, params) { const r = await rpcFetch(RPCS[0], { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }); const j = await r.json(); if (j.error) throw new Error(`${method}: ${j.error.message || 'rpc error'}`); return j.result; }
async function getJ(url, ms = 9000) { for (let k = 0; k < 3; k++) { let r; try { r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { accept: 'application/json', ...JUP_H } }); } catch (e) { if (k === 2) throw new Error(url.split('/')[2] + ' did not answer'); await sleep(600); continue; } if (r.status === 429 && k < 2) { await sleep(1200 * (k + 1)); continue; } if (!r.ok) throw new Error(url.split('/')[2] + ' answered ' + r.status); return r.json(); } }
async function postJ(url, b, ms = 12000) { const r = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(ms), headers: { 'content-type': 'application/json', ...JUP_H }, body: JSON.stringify(b) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error((j && (j.error || j.message)) || url.split('/')[2] + ' answered ' + r.status); return j; }
const rent = size => memo('rent:' + size, 3600e3, () => conn.getMinimumBalanceForRentExemption(size));

// ---------------------------------------------------------------- instructions we add to transactions
const memoIx = (signer, text) => new TransactionInstruction({ programId: MEMO, keys: [{ pubkey: signer, isSigner: true, isWritable: false }], data: Buffer.from(text, 'utf8') });
const tagIx = from => SystemProgram.transfer({ fromPubkey: from, toPubkey: TAG, lamports: 0 }); // makes getSignaturesForAddress(TAG) the index of everything CLANK does
const cuLimit = units => ComputeBudgetProgram.setComputeUnitLimit({ units });
const cuPrice = micro => ComputeBudgetProgram.setComputeUnitPrice({ microLamports: micro });
const ser = t => Buffer.from(t.serialize({ requireAllSignatures: false, verifySignatures: false })).toString('base64');

// ---------------------------------------------------------------- the memo ledger. Every engine memo ends with an HMAC of its text under CLANK_MASTER,
// so the site can tell the engine's lines from anyone else's memos to the same addresses. Format: "clank1 <op> k=v k=v ... #<hmac>"
const hmac = s => crypto.createHmac('sha256', MASTER() || 'unset').update(s).digest('hex').slice(0, 10);
const signMemo = s => `${s} #${hmac(s)}`;
const memoTexts = m => String(m || '').split(/;\s*(?=\[\d+\])/).map(x => x.replace(/^\[\d+\]\s*/, '').trim()).filter(Boolean);
function parseMemo(text) { const t = String(text || '').trim(); if (!t.startsWith('clank1 ')) return null; const h = t.match(/\s#([0-9a-f]{10})$/); const core = h ? t.slice(0, h.index) : t;
  const parts = core.match(/(?:[^\s"]+|"[^"]*")+/g) || []; const kv = {}; for (const p of parts.slice(2)) { const i = p.indexOf('='); if (i > 0) kv[p.slice(0, i)] = p.slice(i + 1).replace(/^"|"$/g, ''); }
  return { op: parts[1], kv, ok: !!(h && MASTER() && h[1] === hmac(core)), text: core }; }
const quote = s => `"${clean(s, 90).replace(/"/g, "'")}"`;

// ---------------------------------------------------------------- clanker keys: derived, never stored. One wallet per coin, bound to its clanker type.
function clankerKey(bot, mint) { const m = MASTER(); if (!m) throw httpErr(503, 'the engine is not switched on yet: the operator has not set CLANK_MASTER'); if (!KINDS.includes(bot)) throw new Error('unknown clanker');
  return Keypair.fromSeed(crypto.createHmac('sha256', m).update(`clank:v1:${bot}:${mint}`).digest()); }

// ---------------------------------------------------------------- chain reads: pump.fun's Global and both fee configs, decoded with pump.fun's own SDK
const chainGlobal = () => memo('global', 300e3, async () => { const P = pump(); const ai = await conn.getAccountInfo(P.GLOBAL_PDA); if (!ai) throw new Error('pump.fun global account not found'); return P.PUMP_SDK.decodeGlobal(ai); });
const AMM_FEE_CONFIG = () => PublicKey.findProgramAddressSync([Buffer.from('fee_config'), pump().PUMP_AMM_PROGRAM_ID.toBuffer()], pump().PUMP_FEE_PROGRAM_ID)[0];
const feeConfigs = () => memo('feecfg', 600e3, async () => { const P = pump(); const [a, b] = await conn.getMultipleAccountsInfo([P.PUMP_FEE_CONFIG_PDA, AMM_FEE_CONFIG()]);
  return { curve: a ? P.PUMP_SDK.decodeFeeConfig(a) : null, amm: b ? P.PUMP_SDK.decodeFeeConfig(b) : null }; });
const bpsOf = f => ({ creator: +f.creatorFeeBps.toString(), protocol: +f.protocolFeeBps.toString(), lp: +f.lpFeeBps.toString() });
function curveMath(g) { const V0 = BigInt(g.initialVirtualSolReserves.toString()), T0 = BigInt(g.initialVirtualTokenReserves.toString()), R = BigInt(g.initialRealTokenReserves.toString()), S = BigInt(g.tokenTotalSupply.toString());
  const T1 = T0 - R, V1 = V0 * T0 / T1; return { startMcapSol: Number(V0 * S / T0) / 1e9, gradRaiseSol: Number(V1 - V0) / 1e9, gradMcapSol: Number(V1 * S / T1) / 1e9, sold: Number(R) / Number(S), supply: Number(S) / 1e6, virtualSol: Number(V0) / 1e9, virtualTokens: Number(T0) / 1e6, realTokens: Number(R) / 1e6, migrationFeeSol: +(g.poolMigrationFee || 0).toString() / 1e9 }; }

// ---------------------------------------------------------------- prices and token data (Jupiter)
async function prices(mints) { const outp = {}; const L = [...new Set(mints)].filter(Boolean); for (let i = 0; i < L.length; i += 50) { try { const j = await getJ(`${JUP}/price/v3?ids=${L.slice(i, i + 50).join(',')}`); for (const [k, v] of Object.entries(j || {})) if (v && v.usdPrice != null) outp[k] = +v.usdPrice; } catch { } } return outp; }
const solUsd = () => memo('solusd', 30e3, async () => (await prices([SOL]))[SOL] || null);
async function search(mints) { const o = {}; const L = [...new Set(mints)].filter(Boolean); for (let i = 0; i < L.length; i += 90) { const j = await getJ(`${JUP}/tokens/v2/search?query=${L.slice(i, i + 90).join(',')}`); for (const t of j || []) o[t.id] = t; } return o; }
const LISTS = ['recent', 'toptrending/1h', 'toporganicscore/1h', 'toptraded/24h', 'toporganicscore/24h'];
const listCache = new Map(); // each Jupiter list keeps its last good copy, so one 429 never empties a clanker's view
async function fetchList(l) { const c = listCache.get(l); if (c && Date.now() - c.t < 110e3) return c; try { const j = await getJ(`${JUP}/tokens/v2/${l}${l === 'recent' ? '' : '?limit=100'}`); const v = { t: Date.now(), data: Array.isArray(j) ? j : [] }; listCache.set(l, v); return v; } catch (e) { if (c && Date.now() - c.t < 15 * 60e3) return { ...c, stale: true }; throw e; } }
const universe = () => memo('universe', 100e3, async () => { const all = new Map(), lists = {};
  for (const l of LISTS) { const had = listCache.get(l), fresh = had && Date.now() - had.t < 110e3; try { const v = await fetchList(l); for (const t of v.data) if (t && t.id && !all.has(t.id)) all.set(t.id, t); lists[l] = v.stale ? v.data.length + ' (kept from ' + Math.round((Date.now() - v.t) / 60000) + ' min ago)' : v.data.length; } catch (e) { lists[l] = 'failed: ' + e.message; } if (!fresh) await sleep(350); }
  if (!all.size) throw new Error('Jupiter did not return any token lists right now'); return { at: Date.now(), tokens: [...all.values()].map(norm), lists }; });
function norm(t) { const s5 = t.stats5m || {}, s1 = t.stats1h || {}, s24 = t.stats24h || {}, created = (t.firstPool && t.firstPool.createdAt) || t.createdAt, a = t.audit || {};
  return { mint: t.id, symbol: clean(t.symbol, 16) || t.id.slice(0, 4), name: clean(t.name, 40), icon: t.icon || null, decimals: t.decimals ?? null, mcap: num(t.mcap ?? t.fdv), liq: num(t.liquidity), price: num(t.usdPrice), holders: num(t.holderCount),
    organic: num(t.organicScore) || 0, verified: !!t.isVerified, ageH: created ? (Date.now() - Date.parse(created)) / 3600e3 : null,
    mintAuth: !!t.mintAuthority || a.mintAuthorityDisabled === false, freezeAuth: !!t.freezeAuthority || a.freezeAuthorityDisabled === false, top: num(a.topHoldersPercentage),
    ch5m: num(s5.priceChange), ch1h: num(s1.priceChange), ch24h: num(s24.priceChange), buy1h: +s1.buyVolume || 0, sell1h: +s1.sellVolume || 0, vol24h: (+s24.buyVolume || 0) + (+s24.sellVolume || 0), holderCh1h: num(s1.holderChange), traders1h: num(s1.numTraders), tags: t.tags || [], launchpad: t.launchpad || null }; }
const excluded = n => EXCLUDE.has(n.mint) || n.tags.some(x => /\b(lst|stable)/i.test(x)) || /^(w?sol|usd\w*|\w*usd|\w*sol)$/i.test(n.symbol) || !(n.mcap > 0) || !(n.liq > 0);

// ---------------------------------------------------------------- the five clankers: rules (hard filters), then a score to rank what passes
const usd = x => x == null ? '—' : x >= 1e9 ? '$' + (x / 1e9).toFixed(2) + 'B' : x >= 1e6 ? '$' + (x / 1e6).toFixed(2) + 'M' : x >= 1e3 ? '$' + (x / 1e3).toFixed(1) + 'K' : '$' + Math.round(x);
const pctS = x => x == null ? '—' : (x >= 0 ? '+' : '') + x.toFixed(1) + '%';
const hrs = h => h == null ? '—' : h < 1 ? Math.round(h * 60) + 'm' : h < 48 ? h.toFixed(1) + 'h' : Math.round(h / 24) + 'd';
function checks(n, bot) { const r = BOT[bot].rules, C = []; const add = (k, ok, v) => C.push({ k, ok: !!ok, v });
  add('mint authority off', !n.mintAuth, n.mintAuth ? 'live' : 'off'); add('freeze authority off', !n.freezeAuth, n.freezeAuth ? 'live' : 'off');
  if (r.ageMaxH != null) add(`under ${hrs(r.ageMaxH)} old`, n.ageH != null && n.ageH <= r.ageMaxH, hrs(n.ageH));
  if (r.ageMinH != null) add(`over ${hrs(r.ageMinH)} old`, n.ageH != null && n.ageH >= r.ageMinH, hrs(n.ageH));
  if (r.mcapMin != null) add(r.mcapMax ? `cap ${usd(r.mcapMin)}–${usd(r.mcapMax)}` : `cap over ${usd(r.mcapMin)}`, n.mcap >= r.mcapMin && (r.mcapMax == null || n.mcap <= r.mcapMax), usd(n.mcap));
  if (r.liqMin != null) add(`liquidity ${usd(r.liqMin)}+`, n.liq >= r.liqMin, usd(n.liq));
  if (r.organicMin != null) add(`organic score ${r.organicMin}+`, n.organic >= r.organicMin, Math.round(n.organic));
  if (r.holdersMin != null) add(`${r.holdersMin}+ holders`, (n.holders || 0) >= r.holdersMin, n.holders == null ? '—' : n.holders.toLocaleString('en-US'));
  if (r.ch1hMin != null) add(r.ch1hMin > 0 ? `up ${r.ch1hMin}%+ in 1h` : 'green hour', n.ch1h != null && n.ch1h >= r.ch1hMin, pctS(n.ch1h));
  if (r.ch5mMin != null) add(`5m above ${r.ch5mMin}%`, n.ch5m != null && n.ch5m >= r.ch5mMin, pctS(n.ch5m));
  if (r.topMax != null) add(`top holders under ${r.topMax}%`, n.top == null || n.top <= r.topMax, n.top == null ? '—' : n.top.toFixed(0) + '%');
  return C; }
const pressure = n => { const t = n.buy1h + n.sell1h; return t > 0 ? (n.buy1h - n.sell1h) / t : 0; };
const SCORE = {
  fresh: n => n.organic * (1 + clamp(pressure(n), -0.9, 1)) * clamp(1 - (n.ageH ?? 72) / 72, 0.05, 1),
  momentum: n => clamp(n.ch1h || 0, 0, 200) * (n.organic / 100) * clamp((n.buy1h + n.sell1h) / 100e3, 0.2, 3),
  lowcap: n => n.organic * (1 + clamp((n.holderCh1h || 0) / 100, -0.5, 2)) * (1 + clamp(pressure(n), -0.9, 1)),
  midcap: n => n.organic * clamp(n.vol24h / Math.max(n.mcap || 1, 1), 0.01, 3) * (1 + clamp((n.ch24h || 0) / 100, -0.5, 1)),
  dip: n => n.organic * (1 + clamp(-(n.ch24h || 0), 0, 40) / 10) };
const tokenView = (n, extra) => ({ mint: n.mint, symbol: n.symbol, name: n.name, icon: n.icon, mcap: n.mcap, liq: n.liq, holders: n.holders, organic: Math.round(n.organic), ageH: n.ageH, ch5m: n.ch5m, ch1h: n.ch1h, ch24h: n.ch24h, vol1h: n.buy1h + n.sell1h, pressure: +pressure(n).toFixed(2), verified: n.verified, ...extra });
function rank(bot, tokens, skip) { const rows = []; let scanned = 0; const fails = {};
  for (const n of tokens) { if (excluded(n) || (skip && skip.has(n.mint))) continue; scanned++; const C = checks(n, bot), bad = C.filter(c => !c.ok);
    if (bad.length) fails[bad[0].k] = (fails[bad[0].k] || 0) + 1; rows.push({ n, C, bad: bad.length, score: bad.length ? 0 : SCORE[BOT[bot].score](n) }); }
  const pass = rows.filter(r => !r.bad).sort((a, b) => b.score - a.score), near = rows.filter(r => r.bad === 1).sort((a, b) => b.n.organic - a.n.organic);
  return { scanned, pass, near, fails }; }
async function radar(which) { const U = await universe(); const bots = {};
  for (const b of which === 'all' ? ORDER : [which]) { const r = rank(b, U.tokens); bots[b] = { scanned: r.scanned, passed: r.pass.length, top: r.pass.slice(0, 12).map(x => tokenView(x.n, { score: +x.score.toFixed(2), checks: x.C })), near: r.near.slice(0, 8).map(x => tokenView(x.n, { checks: x.C, missed: x.C.find(c => !c.ok).k })), fails: r.fails }; }
  return { at: U.at, scanned: U.tokens.length, lists: U.lists, bots }; }

// ---------------------------------------------------------------- metadata: the URI written on chain carries everything, so nothing needs storing
const BOT_IMG = bot => `/assets/img/bots/${KINDS.includes(bot) ? bot : 'fleet'}.png`;
function metaUri(h, f) { const q = new URLSearchParams(); q.set('n', f.name); q.set('s', f.symbol); q.set('b', f.bot); if (f.image && f.image !== 'c') q.set('i', f.image); for (const [k, v] of [['x', f.twitter], ['t', f.telegram], ['w', f.website], ['d', f.description]]) if (v) q.set(k, v); return `${h}/m?${q.toString()}`; }
function blobBase() { const id = (ENV.BLOB_STORE_ID || '').replace(/^store_/, '') || String(ENV.BLOB_READ_WRITE_TOKEN || '').split('_')[3] || ''; return id ? `https://${id.toLowerCase()}.public.blob.vercel-storage.com/` : null; }
function imageUrl(h, bot, i) { if (!i || i === 'c') return h + BOT_IMG(bot); if (i === 'p') return h + '/assets/img/clank-pfp.png'; if (/^b:[0-9a-f]{16}$/.test(i)) { const b = blobBase(); return b ? b + 'clank/img/' + i.slice(2) : h + BOT_IMG(bot); } if (/^https:\/\/[^\s"<>]+$/.test(i)) return i; return h + BOT_IMG(bot); }
function botLine(bot) { return bot === 'fleet' ? 'all five clankers' : `${bot} (${BOT[bot].style.toLowerCase()})`; }
function meta(q, h) { const bot = KINDS.includes(q.b) ? q.b : 'fleet', name = clean(q.n, 32) || 'CLANK coin', symbol = clean(q.s, 10) || 'CLANK';
  const site = /^https:\/\/[^\s"<>]+$/.test(q.w || '') ? q.w : h, tw = /^https:\/\/(x|twitter)\.com\/[^\s"<>]+$/.test(q.x || '') ? q.x : undefined, tg = /^https:\/\/t\.me\/[^\s"<>]+$/.test(q.t || '') ? q.t : undefined;
  const description = clean(q.d, 240) || `${name} runs on CLANK. Its creator is a clanker: ${botLine(bot)}. Creator fees fund its trades; 70% of profit above its high-water mark goes to holders in SOL. ${h}`;
  return { name, symbol, description, image: imageUrl(h, bot, q.i), showName: true, createdOn: h, website: site, twitter: tw, telegram: tg, attributes: [{ trait_type: 'clanker', value: bot }], properties: { category: 'image', files: [{ uri: imageUrl(h, bot, q.i), type: 'image/png' }] } }; }

// ---------------------------------------------------------------- launch: tx 1 creates the coin (creator = its clanker), tx 2 (optional) is your first buy, built after tx 1 lands
async function buildLaunch(req) { const b = await body(req), P = pump(), h = host(req);
  const user = wallet(b.wallet, 'connect a wallet first'); const bot = String(b.bot || ''); if (!KINDS.includes(bot)) throw new Error('pick a clanker');
  const name = clean(b.name, 32), symbol = clean(b.symbol, 10).replace(/[^A-Za-z0-9$._-]/g, '').toUpperCase();
  if (name.length < 2) throw new Error('give the coin a name (2 to 32 characters)'); if (symbol.length < 2) throw new Error('give it a ticker (2 to 10 letters or digits)');
  let image = 'c'; if (b.image === 'p') image = 'p'; else if (/^b:[0-9a-f]{16}$/.test(b.image || '')) image = b.image; else if (b.image && b.image !== 'c') { if (!/^https:\/\/[^\s"<>]+$/.test(b.image)) throw new Error('the image link has to start with https://'); image = b.image; }
  const f = { name, symbol, bot, image, twitter: /^https:\/\/(x|twitter)\.com\/\S+$/.test(b.twitter || '') ? b.twitter : '', telegram: /^https:\/\/t\.me\/\S+$/.test(b.telegram || '') ? b.telegram : '', website: /^https:\/\/\S+$/.test(b.website || '') ? b.website : '', description: clean(b.description, 120) };
  const uri = metaUri(h, f); if (uri.length > 200) throw new Error(`the coin's links are too long to fit on chain (${uri.length} of 200 characters). Shorten the description, links or image link`);
  const mint = Keypair.generate(), clanker = clankerKey(bot, mint.publicKey.toBase58()).publicKey;
  const create = await P.PUMP_SDK.createV2Instruction({ mint: mint.publicKey, name, symbol, uri, creator: clanker, user, mayhemMode: false });
  const note = signMemo(`clank1 launch bot=${bot} mint=${mint.publicKey.toBase58()} sym=${symbol}`);
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed');
  const t = new Transaction({ feePayer: user, recentBlockhash: blockhash }); t.add(cuLimit(260000), cuPrice(CFG.launch.cuPriceMicroLamports), create, memoIx(user, note), tagIx(user)); t.partialSign(mint);
  const g = await chainGlobal(); const cm = curveMath(g);
  return { mint: mint.publicKey.toBase58(), clanker: clanker.toBase58(), bot, uri, tx: ser(t), lastValidBlockHeight, startMcapSol: cm.startMcapSol, note: 'Sign to create the coin. Its creator on chain is the clanker wallet above, not you.' }; }
async function buildFirstBuy(req) { const b = await body(req), P = pump(); const user = wallet(b.wallet, 'connect a wallet first'), mint = pk(b.mint, 'bad mint'); const want = Number(b.sol);
  if (!(want > 0)) throw new Error('enter how much SOL to buy with'); if (want > CFG.launch.maxFirstBuySol) throw new Error(`the first buy here is capped at ${CFG.launch.maxFirstBuySol} SOL`);
  const slip = clamp(Number(b.slippage) || CFG.launch.firstBuySlippagePct, 1, 25);
  const online = new P.OnlinePumpSdk(conn); const [global, fc, st] = await Promise.all([chainGlobal(), feeConfigs(), online.fetchBuyState(mint, user, SPL.TOKEN_2022_PROGRAM_ID)]);
  if (st.bondingCurve.complete) throw new Error('this coin has already left the bonding curve; buy it on PumpSwap or Jupiter');
  const spend = new BN(Math.floor(lam(want) * 100 / (100 + slip))); // worst case with slippage = exactly what you typed
  const amount = P.getBuyTokenAmountFromSolAmount({ global, feeConfig: fc.curve, mintSupply: st.bondingCurve.tokenTotalSupply, bondingCurve: st.bondingCurve, amount: spend });
  const ixs = await P.PUMP_SDK.buyInstructions({ global, bondingCurveAccountInfo: st.bondingCurveAccountInfo, bondingCurve: st.bondingCurve, associatedUserAccountInfo: st.associatedUserAccountInfo, mint, user, amount, solAmount: spend, slippage: slip, tokenProgram: SPL.TOKEN_2022_PROGRAM_ID });
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed');
  const t = new Transaction({ feePayer: user, recentBlockhash: blockhash }); t.add(cuLimit(220000), cuPrice(CFG.launch.cuPriceMicroLamports), ...ixs);
  return { tx: ser(t), lastValidBlockHeight, tokens: +amount.toString() / 1e6, maxSol: want }; }

// ---------------------------------------------------------------- relay: sends a signed transaction for the programs this site uses, nothing else
const ALLOWED = new Set([SystemProgram.programId.toBase58(), SPL.TOKEN_PROGRAM_ID.toBase58(), SPL.TOKEN_2022_PROGRAM_ID.toBase58(), SPL.ASSOCIATED_TOKEN_PROGRAM_ID.toBase58(), MEMO.toBase58(), ComputeBudgetProgram.programId.toBase58(), '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P']);
async function relay(req) { const b = await body(req); const raw = Buffer.from(String(b.tx || ''), 'base64'); if (raw.length < 64 || raw.length > 1232) throw new Error('that is not a transaction this site built');
  let progs = []; try { const v = VersionedTransaction.deserialize(raw); progs = v.message.compiledInstructions.map(i => v.message.staticAccountKeys[i.programIdIndex].toBase58()); } catch { throw new Error('could not read that transaction'); }
  for (const p of progs) if (!ALLOWED.has(p)) throw new Error('that transaction calls a program this relay does not send for');
  const sig = await rpc('sendTransaction', [raw.toString('base64'), { encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: 5 }]); return { sig }; }
async function status(q) { const s = String(q.sig || ''); if (!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(s)) throw new Error('bad signature'); const r = await rpc('getSignatureStatuses', [[s], { searchTransactionHistory: false }]); const v = r && r.value && r.value[0]; return v ? { status: v.confirmationStatus, err: v.err || null, slot: v.slot } : { status: null }; }

// ---------------------------------------------------------------- discovery: every launch carries a signed memo and a 0-SOL transfer to the TAG address
async function tagSigs(limit = 1000) { return memo('tagsigs:' + limit, 15e3, () => rpc('getSignaturesForAddress', [TAG.toBase58(), { limit }])); }
const launches = () => memo('launches', 20e3, async () => { if (!MASTER()) return []; const P = pump(); const sigs = await tagSigs(); const seen = new Map();
  for (const s of sigs) { if (s.err) continue; for (const t of memoTexts(s.memo)) { const m = parseMemo(t); if (!m || m.op !== 'launch' || !m.ok) continue; const { bot, mint, sym } = m.kv; if (!KINDS.includes(bot) || seen.has(mint)) continue; seen.set(mint, { mint, bot, symbol: sym, sig: s.signature, time: s.blockTime || null }); } }
  const L = [...seen.values()]; if (!L.length) return [];
  const curves = []; for (let i = 0; i < L.length; i += 100) curves.push(...await conn.getMultipleAccountsInfo(L.slice(i, i + 100).map(x => P.bondingCurvePda(new PublicKey(x.mint)))));
  const outL = []; L.forEach((x, i) => { const ai = curves[i]; if (!ai) return; let c; try { c = P.PUMP_SDK.decodeBondingCurve(ai); } catch { return; } const k = clankerKey(x.bot, x.mint).publicKey;
    if (!c.creator.equals(k)) return; outL.push({ ...x, clanker: k.toBase58(), complete: !!c.complete, progress: curveProgress(c) }); });
  return outL; });
function curveProgress(c) { if (c.complete) return 1; const init = 793100000000000n, left = BigInt(c.realTokenReserves.toString()); return Math.max(0, Math.min(1, Number(init - left) / Number(init))); }
async function coins() { const L = await launches(); if (!L.length) return { coins: [], engine: engineState() };
  const info = await search(L.map(x => x.mint)).catch(() => ({})); const P = pump();
  const accs = []; const keys = L.flatMap(x => [new PublicKey(x.clanker), P.creatorVaultPda(new PublicKey(x.clanker))]); for (let i = 0; i < keys.length; i += 100) accs.push(...await conn.getMultipleAccountsInfo(keys.slice(i, i + 100)));
  const vr = await rent(0);
  return { engine: engineState(), coins: L.map((x, i) => { const t = info[x.mint] ? norm(info[x.mint]) : null, w = accs[2 * i], v = accs[2 * i + 1];
    return { ...x, name: t ? t.name : null, icon: t ? t.icon : null, mcap: t ? t.mcap : null, price: t ? t.price : null, holders: t ? t.holders : null, ch24h: t ? t.ch24h : null, clankerSol: w ? sol(w.lamports) : 0, unclaimedCurveSol: v ? sol(Math.max(0, v.lamports - vr)) : 0 }; }).sort((a, b) => (b.time || 0) - (a.time || 0)) }; }

// ---------------------------------------------------------------- a clanker's state: balances, positions with their entry lines, and the ledger (claimed / paid / high-water mark)
async function clankerLog(addr, limit = 300) { const sigs = await rpc('getSignaturesForAddress', [addr, { limit }]); const L = [];
  for (const s of sigs) for (const t of memoTexts(s.memo)) { const m = parseMemo(t); if (m && m.ok) L.push({ sig: s.signature, time: s.blockTime || null, err: !!s.err, op: m.op, kv: m.kv, text: m.text }); }
  return L; }
async function stateOf(coin, opts = {}) { const P = pump(); const kp = clankerKey(coin.bot, coin.mint), me = kp.publicKey, online = new P.OnlinePumpSdk(conn);
  const [lamports, unclaimed, a1, a2, log] = await Promise.all([conn.getBalance(me), online.getCreatorVaultBalanceBothPrograms(me).then(x => +x.toString()).catch(() => 0),
    conn.getParsedTokenAccountsByOwner(me, { programId: SPL.TOKEN_PROGRAM_ID }), conn.getParsedTokenAccountsByOwner(me, { programId: SPL.TOKEN_2022_PROGRAM_ID }), clankerLog(me.toBase58())]);
  const held = {}; for (const x of [...a1.value, ...a2.value]) { const i = x.account.data.parsed.info; const raw = BigInt(i.tokenAmount.amount); if (i.mint === coin.mint) continue; held[i.mint] = { raw: (held[i.mint] ? held[i.mint].raw : 0n) + raw, ui: (held[i.mint] ? held[i.mint].ui : 0) + (+i.tokenAmount.uiAmount || 0), decimals: i.tokenAmount.decimals, account: x.pubkey.toBase58(), program: x.account.owner.toBase58() }; }
  const ok = log.filter(x => !x.err); const led = ok.find(x => x.kv.L); const [c, p, h] = led ? led.kv.L.split('/').map(Number) : [0, 0, 0];
  const entries = {}, exits = {}; for (const x of [...ok].reverse()) { if (x.op === 'buy' && x.kv.tok) entries[x.kv.tok] = { sol: +x.kv.sol || 0, amt: x.kv.amt, sym: x.kv.sym, by: x.kv.by || coin.bot, time: x.time, why: x.kv.why || '' }; if (x.op === 'sell' && x.kv.tok) { delete entries[x.kv.tok]; exits[x.kv.tok] = x.time; } }
  const mints = Object.keys(held).filter(m => held[m].raw > 0n); const px = await prices([SOL, ...mints]); const su = px[SOL] || await solUsd();
  const positions = mints.map(m => { const e = entries[m], v = px[m] != null && su ? held[m].ui * px[m] / su : null; return { mint: m, symbol: e ? e.sym : m.slice(0, 4), by: e ? e.by : null, amount: held[m].ui, raw: held[m].raw.toString(), decimals: held[m].decimals, account: held[m].account, program: held[m].program, valueSol: v, costSol: e ? sol(e.sol) : null, pnlPct: e && v != null && e.sol > 0 ? (v / sol(e.sol) - 1) * 100 : null, since: e ? e.time : null, why: e ? e.why : null, tracked: !!e }; });
  const posSol = positions.filter(x => x.tracked && x.valueSol != null).reduce((s, x) => s + x.valueSol, 0);
  const equity = sol(lamports) + posSol, pnl = equity + sol(p) - sol(c), above = pnl - sol(h);
  return { me, kp, lamports, sol: sol(lamports), unclaimedSol: sol(unclaimed), positions, entries, exits, ledger: { claimedSol: sol(c), paidSol: sol(p), hwmSol: sol(h), raw: [c, p, h] }, equitySol: equity, pnlSol: pnl, aboveMarkSol: above, solUsd: su, log: opts.withLog ? log.slice(0, 120) : undefined, lastBuy: ok.find(x => x.op === 'buy') || null, lastBuyBy: Object.fromEntries(ORDER.map(b => [b, (ok.find(x => x.op === 'buy' && (x.kv.by || coin.bot) === b) || {}).time || null])) }; }
async function coinView(q) { const mint = pk(q.mint, 'bad mint').toBase58(); const L = await launches(); const coin = L.find(x => x.mint === mint); if (!coin) throw httpErr(404, 'that coin was not launched through CLANK');
  const [st, info] = await Promise.all([stateOf(coin, { withLog: true }), search([mint]).catch(() => ({}))]); const t = info[mint] ? norm(info[mint]) : null;
  return { coin: { ...coin, name: t ? t.name : null, icon: t ? t.icon : null, mcap: t ? t.mcap : null, price: t ? t.price : null, holders: t ? t.holders : null, liq: t ? t.liq : null, ch24h: t ? t.ch24h : null },
    clanker: { address: st.me.toBase58(), sol: st.sol, unclaimedSol: st.unclaimedSol, equitySol: st.equitySol, pnlSol: st.pnlSol, aboveMarkSol: st.aboveMarkSol, ledger: st.ledger, payoutAtSol: payoutTrigger(st), positions: st.positions.map(x => ({ ...x, raw: undefined, account: undefined, program: undefined })), solUsd: st.solUsd },
    log: st.log.map(x => ({ sig: x.sig, time: x.time, op: x.op, kv: { ...x.kv, L: undefined }, text: x.text })), rules: coin.bot === 'fleet' ? ORDER.map(b => ({ bot: b, ...BOT[b] })) : [{ bot: coin.bot, ...BOT[coin.bot] }], engine: engineState() }; }
const payoutTrigger = st => Math.max(PAY.minSol, st.ledger.claimedSol * PAY.minProfitPct / 100);
async function feed(q) { const sigs = await tagSigs(200); const L = [];
  for (const s of sigs) for (const t of memoTexts(s.memo)) { const m = parseMemo(t); if (m && m.ok) L.push({ sig: s.signature, time: s.blockTime || null, err: !!s.err, op: m.op, kv: { ...m.kv, L: undefined }, text: m.text }); }
  return { tag: TAG.toBase58(), items: L.slice(0, Math.min(100, +q.n || 60)), engine: engineState() }; }

// ---------------------------------------------------------------- the model: picks one of the candidates the rules already passed, or none. Code does everything else.
let goodModel = null; // the last model that answered, remembered per instance
// The gateway says which models this team may call (GET /v1/models?include_availability). Eligible models go first; cached an hour.
const MODELS_URL = AI_URL.replace(/\/chat\/completions$/, '/models');
const eligible = key => MODELS_URL === AI_URL ? Promise.resolve(null) : memo('eligible', 3600e3, async () => { const r = await fetch(MODELS_URL + '?include_availability', { signal: AbortSignal.timeout(6000), headers: { authorization: 'Bearer ' + key } }); if (!r.ok) throw new Error('models ' + r.status); const ok = new Set(); for (const m of (await r.json()).data || []) if (m.model_eligibility && m.model_eligibility.status === 'eligible') ok.add(m.id); return ok.size ? ok : null; }).catch(() => null);
async function aiPick(bot, cands, holding, oidc) { if (!AI_ON() || !cands.length) return null; const key = ENV.AI_GATEWAY_API_KEY || ENV.VERCEL_OIDC_TOKEN || oidc; if (!key) return null;
  const B = BOT[bot], sys = `You are ${bot}, a trading bot on Solana with one style: ${B.style.toLowerCase()}. ${B.line} Hard rules already filtered the candidates below and code sets the size, stop (-${B.stop}%) and target (+${B.take}%). Your only job: pick at most one candidate to buy now, or none. Prefer organic buyers, sane liquidity and coins that are not already extended. Reply with JSON only, no other text: {"pick":"<the candidate's mint, or null>","why":"<12 words max: why this one, or why none>"}`;
  const user = JSON.stringify({ holding, candidates: cands.map(c => ({ mint: c.mint, symbol: c.symbol, mcapUsd: Math.round(c.mcap || 0), liquidityUsd: Math.round(c.liq || 0), holders: c.holders, organicScore: Math.round(c.organic), ageHours: c.ageH == null ? null : +c.ageH.toFixed(1), change5m: c.ch5m, change1h: c.ch1h, change24h: c.ch24h, volume1hUsd: Math.round(c.buy1h + c.sell1h), buyPressure1h: +pressure(c).toFixed(2) })) });
  let list = [...new Set([MODEL(), ...(ENV.CLANK_MODEL ? [] : CFG.ai.fallbacks || [])])]; const ok = await eligible(key); // the configured model first whenever the plan allows it
  if (ok) list = [...list.filter(m => ok.has(m)), ...list.filter(m => !ok.has(m))]; else if (goodModel) list = [goodModel, ...list.filter(m => m !== goodModel)]; list = list.slice(0, 4); let last = 'no model answered';
  for (const model of list) { try { const r = await fetch(AI_URL, { method: 'POST', signal: AbortSignal.timeout(15000), headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify({ model, temperature: 0.2, max_tokens: 200, messages: [{ role: 'system', content: sys }, { role: 'user', content: user }] }) });
      if (!r.ok) { let m = ''; try { const e = await r.json(); m = (e.error && (e.error.message || e.error.type)) || e.message || ''; } catch { } last = 'model answered ' + r.status + (m ? ': ' + clean(m, 120) : ''); if (r.status === 401) break; continue; }
      const j = await r.json(); const txt = (((j.choices || [])[0] || {}).message || {}).content || ''; const m = safeJSON((txt.match(/\{[\s\S]*\}/) || ['{}'])[0]); if (!('pick' in m)) { last = model + ' gave no usable answer'; continue; } goodModel = model;
      const pk = String(m.pick == null ? '' : m.pick).trim(), pn = pk.replace(/^\$+/, '').toLowerCase(), none = !pk || /^(null|none|no|nothing|-)$/i.test(pk);
      const pick = none ? null : cands.find(c => c.mint === pk) || cands.find(c => String(c.symbol || '').replace(/^\$+/, '').toLowerCase() === pn) || (pk.length >= 6 && cands.find(c => c.mint.startsWith(pk))) || null;
      return { pick, why: !none && !pick ? 'its answer named no candidate' : clean(m.why, 80) || (pick ? 'picked' : 'nothing worth it'), model }; } catch (e) { last = e.message; } }
  return { error: last }; }

// ---------------------------------------------------------------- sending as a clanker
async function confirm(sig, ms = 30000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { const r = await rpc('getSignatureStatuses', [[sig], { searchTransactionHistory: false }]).catch(() => null); const v = r && r.value && r.value[0]; if (v) { if (v.err) throw new Error('transaction failed: ' + JSON.stringify(v.err)); if (v.confirmationStatus === 'confirmed' || v.confirmationStatus === 'finalized') return sig; } await sleep(1200); } throw new Error('not confirmed in time: ' + sig); }
async function sendLegacy(kp, ixs, units) { const { blockhash } = await conn.getLatestBlockhash('confirmed'); const t = new Transaction({ feePayer: kp.publicKey, recentBlockhash: blockhash }); t.add(cuLimit(units || 200000), cuPrice(KEEP.cuPriceMicroLamports), ...ixs); t.sign(kp);
  const raw = t.serialize(); const sig = await rpc('sendTransaction', [Buffer.from(raw).toString('base64'), { encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: 5 }]); return confirm(sig); }
const toIx = i => new TransactionInstruction({ programId: new PublicKey(i.programId), keys: i.accounts.map(a => ({ pubkey: new PublicKey(a.pubkey), isSigner: a.isSigner, isWritable: a.isWritable })), data: Buffer.from(i.data, 'base64') });
async function alts(addrs) { const L = []; for (const a of addrs) { const r = await conn.getAddressLookupTable(new PublicKey(a)); if (r && r.value) L.push(r.value); } return L; }
async function jupQuote(inMint, outMint, amount, slipBps) { return getJ(`${JUP}/swap/v1/quote?inputMint=${inMint}&outputMint=${outMint}&amount=${amount}&slippageBps=${slipBps}&restrictIntermediateTokens=true&maxAccounts=48`); }
async function jupSwap(kp, q, note) { const si = await postJ(`${JUP}/swap/v1/swap-instructions`, { quoteResponse: q, userPublicKey: kp.publicKey.toBase58(), wrapAndUnwrapSol: true, dynamicComputeUnitLimit: true, prioritizationFeeLamports: { priorityLevelWithMaxLamports: { maxLamports: KEEP.maxPriorityLamports, priorityLevel: 'high' } } });
  if (si.error) throw new Error(si.error); const core = [...(si.computeBudgetInstructions || []).map(toIx), ...(si.setupInstructions || []).map(toIx), toIx(si.swapInstruction), ...(si.cleanupInstruction ? [toIx(si.cleanupInstruction)] : []), ...(si.otherInstructions || []).map(toIx)];
  const tables = await alts(si.addressLookupTableAddresses || []); const { blockhash } = await conn.getLatestBlockhash('confirmed');
  const build = ixs => { const v = new VersionedTransaction(new TransactionMessage({ payerKey: kp.publicKey, recentBlockhash: blockhash, instructions: ixs }).compileToV0Message(tables)); v.sign([kp]); const raw = v.serialize(); if (raw.length > 1232) throw new Error('too large'); return raw; };
  let raw, separate = false; try { raw = build([...core, memoIx(kp.publicKey, note), tagIx(kp.publicKey)]); } catch { raw = build(core); separate = true; }
  const sig = await rpc('sendTransaction', [Buffer.from(raw).toString('base64'), { encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: 5 }]); await confirm(sig);
  if (separate) await sendLegacy(kp, [memoIx(kp.publicKey, note), tagIx(kp.publicKey)], 40000).catch(() => null); return sig; }

// ---------------------------------------------------------------- holders snapshot (for payouts): every token account of the mint, wallets only, the clanker and pools left out
async function holders(mint, exclude) { const accs = await rpc('getProgramAccounts', [SPL.TOKEN_2022_PROGRAM_ID.toBase58(), { encoding: 'base64', filters: [{ memcmp: { offset: 0, bytes: mint } }], dataSlice: { offset: 32, length: 40 } }]);
  const by = new Map(); for (const a of accs || []) { const d = Buffer.from(a.account.data[0], 'base64'); if (d.length < 40) continue; const owner = new PublicKey(d.subarray(0, 32)), amt = d.readBigUInt64LE(32); if (amt <= 0n) continue; const o = owner.toBase58(); if (exclude.has(o) || !PublicKey.isOnCurve(owner.toBytes())) continue; by.set(o, (by.get(o) || 0n) + amt); }
  return [...by.entries()].map(([owner, amt]) => ({ owner, amt })).sort((a, b) => (b.amt > a.amt ? 1 : -1)); }

// ---------------------------------------------------------------- the keeper: one pass over every coin. Dry unless CLANK_LIVE=1 (and dry=1 always forces a dry pass).
async function keeper(req, q) { const secret = ENV.KEEPER_SECRET || ENV.CRON_SECRET; const auth = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '') || req.headers['x-keeper-key'];
  if (!secret) throw httpErr(503, 'the keeper is off: set KEEPER_SECRET'); if (auth !== secret) throw httpErr(401, 'wrong keeper key'); if (!MASTER()) throw httpErr(503, 'set CLANK_MASTER first');
  const dry = q.dry === '1' || !LIVE(), t0 = Date.now(), oidc = req.headers['x-vercel-oidc-token']; let L = await launches(); if (q.mint) L = L.filter(x => x.mint === q.mint);
  const start = L.length ? Math.floor(Date.now() / 60000) % L.length : 0; L = [...L.slice(start), ...L.slice(0, start)];
  const report = []; for (const coin of L) { if (Date.now() - t0 > KEEP.budgetMs) { report.push({ mint: coin.mint, skipped: 'out of time this pass' }); continue; } try { report.push(await cycle(coin, dry, oidc, { force: q.force === '1' })); } catch (e) { report.push({ mint: coin.mint, error: e.message }); } }
  return { dry, live: LIVE(), coins: L.length, ms: Date.now() - t0, report }; }
const seedOf = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const due = (b, mint, force) => force || ((Math.floor(Date.now() / 60000) + seedOf(mint)) % BOT[b].every) < (+ENV.KEEPER_EVERY_MIN || 10);
async function cycle(coin, dry, oidc, o = {}) { const P = pump(); const R = { mint: coin.mint, bot: coin.bot, actions: [] }; const act = (kind, detail) => R.actions.push({ kind, ...detail });
  let st = await stateOf(coin); const kp = st.kp, me = st.me; const [c0, p0, h0] = st.ledger.raw;
  // 1. claim the creator fees waiting in the vaults (bonding curve and PumpSwap)
  if (st.unclaimedSol >= KEEP.claimMinSol) { const amt = lam(st.unclaimedSol), L = `${c0 + amt}/${p0}/${h0}`; const note = signMemo(`clank1 claim mint=${coin.mint} sol=${amt} L=${L}`);
    if (dry) act('claim', { sol: st.unclaimedSol, dry: true }); else { // before graduation only the bonding-curve vault can hold fees; claiming the PumpSwap leg then would pay rent for an empty vault
      const ixs = coin.complete ? await new P.OnlinePumpSdk(conn).collectCoinCreatorFeeInstructions(me, me) : [await P.getPumpProgram(conn).methods.collectCreatorFee().accountsPartial({ creator: me }).instruction()]; const sig = await sendLegacy(kp, [...ixs, memoIx(me, note), tagIx(me)], 250000); act('claim', { sol: st.unclaimedSol, sig }); st = await stateOf(coin); } }
  const bots = coin.bot === 'fleet' ? ORDER : [coin.bot], share = 1 / bots.length; const U = await universe().catch(() => null);
  // 2. exits: stop, target, time. Positions with no entry line (sent in from outside) are adopted at today's value so nothing is ever lost from the books.
  for (const p of st.positions) { const by = p.by && BOT[p.by] ? p.by : bots[0], B = BOT[by];
    if (!p.tracked) { if (p.valueSol != null && p.valueSol > 0.001) { const note = signMemo(`clank1 buy mint=${coin.mint} tok=${p.mint} sym=${clean(p.symbol, 12)} sol=${lam(p.valueSol)} amt=${p.raw} by=${by} why="adopted at market"`); if (dry) act('adopt', { symbol: p.symbol, sol: p.valueSol, dry: true }); else { await sendLegacy(kp, [memoIx(me, note), tagIx(me)], 40000); act('adopt', { symbol: p.symbol, sol: p.valueSol }); } } continue; }
    if (p.pnlPct == null) continue; const ageH = p.since ? (Date.now() / 1000 - p.since) / 3600 : 0;
    const why = p.pnlPct <= -B.stop ? 'stop' : p.pnlPct >= B.take ? 'take' : ageH >= B.maxHoldH ? 'time' : null; if (!why) continue;
    if (dry) { act('sell', { symbol: p.symbol, why, pnlPct: +p.pnlPct.toFixed(1), dry: true }); continue; }
    try { const q = await jupQuote(p.mint, SOL, p.raw, B.slipBps); const outL = +q.outAmount; const note = signMemo(`clank1 sell mint=${coin.mint} tok=${p.mint} sym=${clean(p.symbol, 12)} sol=${outL} amt=${p.raw} pnl=${p.pnlPct.toFixed(1)} why=${why} by=${by}`);
      const sig = await jupSwap(kp, q, note); act('sell', { symbol: p.symbol, why, pnlPct: +p.pnlPct.toFixed(1), sol: sol(outL), sig });
      const ata = new PublicKey(p.account); const left = await conn.getTokenAccountBalance(ata).catch(() => null); if (left && left.value && left.value.amount === '0') await sendLegacy(kp, [SPL.createCloseAccountInstruction(ata, me, me, [], new PublicKey(p.program))], 60000).catch(() => null);
    } catch (e) { act('sell-failed', { symbol: p.symbol, why, error: e.message }); } }
  if (!dry && R.actions.some(a => a.kind === 'sell')) st = await stateOf(coin);
  // 3. entries: each clanker on its own clock, within its own slice of capital
  if (U) for (const b of bots) { const B = BOT[b]; const last = st.lastBuyBy[b]; if (last && Date.now() / 1000 - last < B.every * 60) continue; if (!due(b, coin.mint, o.force)) { act('wait', { bot: b, why: `next look in this clanker's ${B.every}-minute window` }); continue; }
    const mine = st.positions.filter(x => x.tracked && (x.by || coin.bot) === b); if (mine.length >= B.maxOpen) continue;
    const budget = st.equitySol * share, inUse = mine.reduce((s, x) => s + (x.valueSol || 0), 0), free = st.sol - KEEP.reserveSol;
    const size = Math.min(budget * B.maxPos / 100, budget - inUse, free); if (size < KEEP.minTradeSol) { act('wait', { bot: b, why: `size ${size.toFixed(3)} SOL is under the ${KEEP.minTradeSol} SOL minimum` }); continue; }
    const cool = new Set([coin.mint, ...st.positions.map(x => x.mint), ...Object.entries(st.exits).filter(([, t]) => t && Date.now() / 1000 - t < KEEP.cooldownH * 3600).map(([m]) => m)]);
    const r = rank(b, U.tokens, cool); if (!r.pass.length) { act('wait', { bot: b, why: 'nothing passes the rules right now' }); continue; }
    const cands = r.pass.slice(0, CFG.ai.maxCandidates).map(x => x.n); const ai = o.noAi ? null : await aiPick(b, cands, st.positions.map(x => x.symbol), oidc);
    let pick = cands[0], why = `top score: ${B.scoreLine}`; if (ai && !ai.error) { if (!ai.pick) { act('pass', { bot: b, why: ai.why, model: ai.model }); continue; } pick = ai.pick; why = ai.why; }
    const amount = lam(size); if (dry) { act('buy', { bot: b, symbol: pick.symbol, mint: pick.mint, sol: +size.toFixed(4), why: o.noAi ? 'top of ' + cands.length + ' that pass; the model picks among these when the keeper runs' : why, among: cands.map(c => c.symbol), model: ai && !ai.error ? ai.model : null, dry: true }); continue; }
    try { const q = await jupQuote(SOL, pick.mint, amount, B.slipBps); const impact = +q.priceImpactPct * 100; if (impact > B.maxImpact) { act('skip', { bot: b, symbol: pick.symbol, why: `price impact ${impact.toFixed(2)}% is over the ${B.maxImpact}% cap` }); continue; }
      const note = signMemo(`clank1 buy mint=${coin.mint} tok=${pick.mint} sym=${clean(pick.symbol, 12)} sol=${amount} amt=${q.outAmount} by=${b} why=${quote(why)}`); const sig = await jupSwap(kp, q, note);
      act('buy', { bot: b, symbol: pick.symbol, sol: size, sig, why }); st = await stateOf(coin); } catch (e) { act('buy-failed', { bot: b, symbol: pick.symbol, error: e.message }); } }
  // 4. payout: 70% of profit above the high-water mark, in SOL, to holders pro rata
  const trigger = payoutTrigger(st); if (st.aboveMarkSol >= trigger) { const want = st.aboveMarkSol * SPLIT, free = st.sol - KEEP.reserveSol, pot = Math.min(want, free);
    if (pot < PAY.minSol) act('payout-wait', { why: `${st.aboveMarkSol.toFixed(4)} SOL above the mark, but only ${Math.max(0, free).toFixed(4)} SOL is free (the rest is in positions)` });
    else { const R2 = await payout(coin, st, pot, dry); act(R2.wait ? 'payout-wait' : 'payout', R2); } }
  else act('mark', { equitySol: +st.equitySol.toFixed(4), pnlSol: +st.pnlSol.toFixed(4), hwmSol: st.ledger.hwmSol, needSol: +(trigger - st.aboveMarkSol).toFixed(4) });
  return R; }
async function payout(coin, st, potSol, dry) { const P = pump(), me = st.me; const ex = new Set([me.toBase58(), P.bondingCurvePda(new PublicKey(coin.mint)).toBase58()]);
  const list = await holders(coin.mint, ex); const px = (await prices([coin.mint]))[coin.mint]; const minTok = px ? Math.max(PAY.minHoldUsd / px, PAY.minHoldTokens) : PAY.minHoldTokens;
  const elig = list.filter(x => Number(x.amt) / 1e6 >= minTok).slice(0, PAY.maxHolders); if (!elig.length) return { holders: 0, why: 'no holder is over the minimum yet' };
  const total = elig.reduce((s, x) => s + x.amt, 0n), potL = BigInt(lam(potSol)); let shares = elig.map(x => ({ owner: x.owner, l: Number(potL * x.amt / total) })).filter(x => x.l >= lam(PAY.minShareSol));
  const infos = []; for (let i = 0; i < shares.length; i += 100) infos.push(...await conn.getMultipleAccountsInfo(shares.slice(i, i + 100).map(x => new PublicKey(x.owner)))); const r0 = await rent(0);
  shares = shares.filter((x, i) => infos[i] || x.l >= r0); const sum = shares.reduce((s, x) => s + x.l, 0);
  if (sum < Number(potL) * 0.8 && potSol < 1) return { dry, holders: shares.length, of: elig.length, wait: true, why: `the pot is still thin across ${elig.length} holders; it grows until most of them get at least ${PAY.minShareSol} SOL` };
  if (dry) return { dry: true, holders: shares.length, sol: sol(sum), minTokens: Math.round(minTok) };
  const [c, p, h] = st.ledger.raw; let paid = 0; const sigs = [];
  for (let i = 0; i < shares.length; i += PAY.perTx) { const part = shares.slice(i, i + PAY.perTx), amt = part.reduce((s, x) => s + x.l, 0); const np = p + paid + amt, nh = h + Math.round((paid + amt) / SPLIT);
    const note = signMemo(`clank1 pay mint=${coin.mint} sol=${amt} n=${part.length} part=${i / PAY.perTx + 1}/${Math.ceil(shares.length / PAY.perTx)} L=${c}/${np}/${nh}`);
    try { const sig = await sendLegacy(st.kp, [...part.map(x => SystemProgram.transfer({ fromPubkey: me, toPubkey: new PublicKey(x.owner), lamports: x.l })), memoIx(me, note), tagIx(me)], 120000); paid += amt; sigs.push(sig); } catch (e) { return { holders: shares.length, paidSol: sol(paid), sigs, error: e.message }; } }
  return { holders: shares.length, paidSol: sol(paid), sigs }; }
async function plan(q, req) { const mint = pk(q.mint, 'bad mint').toBase58(); const L = await launches(); const coin = L.find(x => x.mint === mint); if (!coin) throw httpErr(404, 'that coin was not launched through CLANK');
  const r = await memo('plan:' + mint, 30e3, () => cycle(coin, true, null, { force: true, noAi: true })); return { ...r, note: 'what the keeper would do if it ran right now (nothing is sent)' }; }

// ---------------------------------------------------------------- anatomy: a real create_v2 built by this engine (fresh keys, never sent) and the deposits a real launch paid, read from the latest one on chain
const anatomy = () => memo('anatomy', 600e3, async () => { const P = pump(); const mint = Keypair.generate().publicKey, user = Keypair.generate().publicKey, clanker = Keypair.generate().publicKey;
  const ix = await P.PUMP_SDK.createV2Instruction({ mint, name: 'Your coin', symbol: 'COIN', uri: 'https://<this site>/m?...', creator: clanker, user, mayhemMode: false });
  const names = P.pumpIdl.instructions.find(i => i.name === 'create_v2').accounts.map(a => a.name);
  const role = { mint: 'new mint (a fresh keypair; it signs once)', user: 'you: you pay and you sign', bonding_curve: 'the coin\'s bonding curve', associated_bonding_curve: 'the curve\'s token account', mint_authority: 'pump.fun mint authority', global: 'pump.fun global settings' };
  const accounts = ix.keys.map((k, i) => ({ name: names[i] || 'extra', address: k.pubkey.toBase58(), signer: k.isSigner, writable: k.isWritable, role: role[names[i]] || null }));
  const args = { creator: clanker.toBase58(), creatorVault: P.creatorVaultPda(clanker).toBase58() };
  let real = null; try { real = await lastCreate(); } catch (e) { real = { error: e.message }; }
  return { program: P.PUMP_PROGRAM_ID.toBase58(), instruction: 'create_v2', dataBytes: ix.data.length, accounts, args, real }; });
const MINT_AUTH = 'TSLvdd1pWpHVjahSpsvCXUbgwsL3JAcvokwaKt1eokM'; // pump.fun's mint authority: it signs into every pump.fun create
async function lastCreate() { const P = pump(), names = P.pumpIdl.instructions.find(i => i.name === 'create_v2').accounts.map(a => a.name), PID = P.PUMP_PROGRAM_ID.toBase58(), DISC = Buffer.from([214, 144, 76, 236, 95, 139, 49, 180]);
  const sigs = await rpc('getSignaturesForAddress', [MINT_AUTH, { limit: 20 }]);
  for (const s of sigs) { if (s.err) continue; const tx = await rpc('getTransaction', [s.signature, { encoding: 'json', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }]); if (!tx || !tx.meta) continue;
    const keys = tx.transaction.message.accountKeys.map(k => (typeof k === 'string' ? k : k.pubkey)), roleOf = {}; let create = null;
    for (const ins of tx.transaction.message.instructions || []) { if (keys[ins.programIdIndex] !== PID) continue; let d; try { d = Buffer.from(bs58.decode(ins.data)); } catch { continue; } if (d.subarray(0, 8).equals(DISC)) { create = ins; (ins.accounts || []).forEach((ix, j) => { roleOf[keys[ix]] = names[j] || null; }); } }
    if (!create) continue; const pre = tx.meta.preBalances, post = tx.meta.postBalances;
    const made = keys.map((k, i) => ({ address: k, role: roleOf[k] || null, i })).filter(x => pre[x.i] === 0 && post[x.i] > 0);
    if (made.some(x => /mayhem/.test(x.role || ''))) continue; // mayhem-mode coins create extra accounts; CLANK coins never use mayhem
    const mine = made.filter(x => ['mint', 'bonding_curve', 'associated_bonding_curve'].includes(x.role)); if (!mine.length) continue;
    const infos = await conn.getMultipleAccountsInfo(mine.map(x => new PublicKey(x.address))); const created = [];
    for (let i = 0; i < mine.length; i++) { const bytes = infos[i] ? infos[i].data.length : null; if (bytes == null) continue; created.push({ address: mine[i].address, role: mine[i].role, bytes, sol: sol(await rent(bytes)) }); }
    return { sig: s.signature, slot: tx.slot, time: tx.blockTime, feeSol: sol(tx.meta.fee), created, depositsSol: created.reduce((a, x) => a + x.sol, 0), version: tx.version, note: 'rent deposits for the accounts create_v2 makes (mint, bonding curve, curve token account), at their current sizes' }; }
  return null; }

// ---------------------------------------------------------------- live views that show the tech working on real data
async function rpcBatch(calls) { try { const r = await rpcFetch(RPCS[0], { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(calls.map((c, i) => ({ jsonrpc: '2.0', id: i, method: c[0], params: c[1] }))) }); const j = await r.json(); if (!Array.isArray(j)) throw new Error('no batch'); const o = []; for (const x of j) o[x.id] = x.result || null; return o; }
  catch { const o = []; for (const c of calls) o.push(await rpc(c[0], c[1]).catch(() => null)); return o; } }
// the creator seat, live: the latest pump.fun creates, who paid, and who got the creator seat
const pulse = () => memo('pulse', 20e3, async () => { const P = pump(), PID = P.PUMP_PROGRAM_ID.toBase58(), coder = P.getPumpProgram(conn).coder; const sigs = (await rpc('getSignaturesForAddress', [MINT_AUTH, { limit: 40 }])).filter(x => !x.err).slice(0, 16);
  const txs = await rpcBatch(sigs.map(x => ['getTransaction', [x.signature, { encoding: 'json', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }]])); const items = [];
  txs.forEach((tx, i) => { if (!tx || !tx.meta || tx.meta.err) return; const keys = tx.transaction.message.accountKeys.map(k => (typeof k === 'string' ? k : k.pubkey)), logs = tx.meta.logMessages || [];
    for (const ins of tx.transaction.message.instructions || []) { if (keys[ins.programIdIndex] !== PID) continue; let d; try { d = coder.instruction.decode(Buffer.from(bs58.decode(ins.data))); } catch { continue; } if (!d || !/^create/.test(d.name)) continue;
      const payer = keys[0], creator = d.data.creator ? d.data.creator.toBase58() : null; items.push({ sig: sigs[i].signature, time: tx.blockTime || sigs[i].blockTime, name: clean(d.data.name, 32), symbol: clean(d.data.symbol, 12), mint: keys[ins.accounts[0]], payer, creator, seat: creator === payer ? 'payer' : 'other', mayhem: !!d.data.isMayhemMode, buys: logs.filter(l => /Instruction: Buy/.test(l)).length, version: tx.version }); break; } });
  return { at: Date.now(), items, payerSeats: items.filter(x => x.seat === 'payer').length }; });
// creator fees flowing right now: the busiest pump.fun coins' 24h volume times the creator rate for their market cap, read from chain
function creatorRate(fc, capSol, gradSol) { const cur = fc.curve ? bpsOf(fc.curve.feeTiers.length ? fc.curve.feeTiers[0].fees : fc.curve.flatFees).creator : 30; if (capSol == null || !fc.amm) return { bps: cur, where: 'curve' }; if (capSol < gradSol) return { bps: cur, where: 'curve' };
  let k = 0; fc.amm.feeTiers.forEach((t, i) => { if (capSol >= +t.marketCapLamportsThreshold.toString() / 1e9) k = i; }); return { bps: bpsOf(fc.amm.feeTiers[k].fees).creator, where: 'PumpSwap tier ' + (k + 1) }; }
const flow = () => memo('flow', 120e3, async () => { const [U, su, fc, g] = await Promise.all([universe(), solUsd().catch(() => null), feeConfigs(), chainGlobal()]); const grad = curveMath(g).gradMcapSol;
  const rows = U.tokens.filter(n => /pump$/.test(n.mint) && n.vol24h > 0 && n.mcap > 0 && n.organic >= 25 && !n.mintAuth && !n.freezeAuth).sort((a, b) => b.vol24h - a.vol24h).slice(0, 12).map(n => { const capSol = su ? n.mcap / su : null, r = creatorRate(fc, capSol, grad), usd = n.vol24h * r.bps / 1e4;
    return tokenView(n, { vol24h: n.vol24h, bps: r.bps, where: r.where, feesUsd: usd, feesSol: su ? usd / su : null }); });
  return { at: Date.now(), solUsd: su, rows, totalUsd: rows.reduce((a, x) => a + x.feesUsd, 0), totalSol: su ? rows.reduce((a, x) => a + x.feesUsd, 0) / su : null, note: '24h volume across all venues times the creator rate for each coin\'s market cap. Trades outside pump.fun and PumpSwap pay no creator fee, so this is an upper bound.' }; });
// ask a clanker: the real model, the real candidates, nothing bought
async function ask(q, req) { const b = ORDER.includes(q.bot) ? q.bot : 'cupsey'; return memo('ask:' + b, 300e3, async () => { const U = await universe(); const r = rank(b, U.tokens); const cands = r.pass.slice(0, CFG.ai.maxCandidates).map(x => x.n);
  if (!cands.length) return { bot: b, at: Date.now(), candidates: [], pick: null, why: 'nothing passes its rules right now', model: null, error: null };
  const ai = await aiPick(b, cands, [], req.headers['x-vercel-oidc-token']); const top = tokenView(cands[0], { score: +r.pass[0].score.toFixed(2) });
  return { bot: b, at: Date.now(), candidates: cands.map(c => tokenView(c)), pick: ai && ai.pick ? tokenView(ai.pick) : null, why: ai && !ai.error ? ai.why : null, model: ai && !ai.error ? ai.model : null, error: !ai ? 'the model is switched off here' : ai.error || null, fallback: top }; }); }
// probe: a live Jupiter quote for each clanker's top candidate, checked against its caps the way the keeper does before signing
const probe = () => memo('probe', 90e3, async () => { const U = await universe(), size = 0.5, bots = {};
  for (const b of ORDER) { const B = BOT[b], t = rank(b, U.tokens).pass[0]; if (!t) { bots[b] = null; continue; }
    try { const q = await jupQuote(SOL, t.n.mint, lam(size), B.slipBps); const imp = +q.priceImpactPct * 100, labels = [...new Set((q.routePlan || []).map(x => x.swapInfo && x.swapInfo.label).filter(Boolean))];
      bots[b] = { symbol: t.n.symbol, mint: t.n.mint, icon: t.n.icon, tokens: t.n.decimals != null ? +q.outAmount / 10 ** t.n.decimals : null, impactPct: imp, capPct: B.maxImpact, slipPct: B.slipBps / 100, pass: imp <= B.maxImpact, route: labels, hops: (q.routePlan || []).length };
    } catch (e) { bots[b] = { symbol: t.n.symbol, mint: t.n.mint, error: e.message }; } await sleep(300); }
  return { at: Date.now(), sizeSol: size, bots }; });
// verify: does this memo carry the engine's signature?
function verify(q) { let t = String(q.t || '').trim().slice(0, 700).replace(/^\[\d+\]\s*/, ''); if (!t) throw new Error('paste a memo that starts with clank1'); if (!MASTER()) return { configured: false, ok: false, why: 'the engine is not switched on here, so it cannot check signatures' };
  const m = parseMemo(t); if (!m) return { configured: true, ok: false, why: 'that is not a CLANK memo (they start with clank1)' }; return { configured: true, ok: m.ok, op: m.op, kv: { ...m.kv }, why: m.ok ? 'signed by this engine' : 'the signature does not match: this line was not written by this engine' }; }

// ---------------------------------------------------------------- stats: what the site shows everywhere
function engineState() { return { configured: !!MASTER(), live: LIVE(), ai: AI_ON() ? MODEL() : null, keeper: !!(ENV.KEEPER_SECRET || ENV.CRON_SECRET), storage: !!ENV.BLOB_READ_WRITE_TOKEN, tag: TAG.toBase58() }; }
const stats = () => memo('stats', 30e3, async () => { const [slot, su, g, fc, L] = await Promise.all([conn.getSlot('confirmed'), solUsd().catch(() => null), chainGlobal(), feeConfigs(), launches().catch(() => [])]);
  const curve = fc.curve ? bpsOf(fc.curve.feeTiers.length ? fc.curve.feeTiers[0].fees : fc.curve.flatFees) : null;
  const amm = fc.amm ? fc.amm.feeTiers.map(t => ({ fromSol: +t.marketCapLamportsThreshold.toString() / 1e9, ...bpsOf(t.fees) })) : [];
  return { at: Date.now(), slot, solUsd: su, curve: curveMath(g), fees: { curve, amm, ammFlat: fc.amm ? bpsOf(fc.amm.flatFees) : null, curveConfig: pump().PUMP_FEE_CONFIG_PDA.toBase58(), ammConfig: AMM_FEE_CONFIG().toBase58() }, coins: L.length, engine: engineState() }; });
function config() { return { bots: Object.fromEntries(ORDER.map(b => [b, BOT[b]])), order: ORDER, fleet: CFG.fleet, split: CFG.split, keeper: KEEP, payout: PAY, launch: CFG.launch, ai: { model: MODEL(), on: AI_ON(), maxCandidates: CFG.ai.maxCandidates }, engine: engineState() }; }

// ---------------------------------------------------------------- images: a small proxy for token icons, and uploads (only when the operator set up Vercel Blob)
async function img(q, res) { const u = String(q.u || ''); if (!/^https:\/\/[^\s"<>]+$/.test(u) || u.length > 600) throw new Error('bad image link'); const r = await fetch(u, { signal: AbortSignal.timeout(8000), headers: { accept: 'image/*' } }); const ct = r.headers.get('content-type') || '';
  if (!r.ok || !/^image\/(png|jpe?g|webp|gif|svg\+xml|avif)/.test(ct)) throw new Error('not an image'); const buf = Buffer.from(await r.arrayBuffer()); if (buf.length > 2e6) throw new Error('image too large');
  res.statusCode = 200; res.setHeader('content-type', ct); res.setHeader('cache-control', 'public, max-age=86400, s-maxage=604800'); res.setHeader('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'"); res.end(buf); }
async function upload(req) { if (!ENV.BLOB_READ_WRITE_TOKEN) throw httpErr(503, 'uploads are off here. Use your clanker\'s face or an https image link'); const b = await body(req); const m = String(b.data || '').match(/^data:(image\/(png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/); if (!m) throw new Error('send a PNG, JPEG, WebP or GIF');
  const buf = Buffer.from(m[3], 'base64'); if (buf.length > 1.5e6) throw new Error('keep the image under 1.5 MB'); const id = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
  await require('@vercel/blob').put('clank/img/' + id, buf, { access: 'public', addRandomSuffix: false, allowOverwrite: true, contentType: m[1], cacheControlMaxAge: 31536000 }); return { image: 'b:' + id, url: blobBase() + 'clank/img/' + id }; }

// ---------------------------------------------------------------- router
module.exports = async (req, res) => { const u = new URL(req.url, 'http://x'), q = Object.fromEntries(u.searchParams), a = q.a || '';
  try { switch (a) {
    case 'stats': return out(res, 200, await stats(), 'public, max-age=10, s-maxage=20, stale-while-revalidate=60');
    case 'config': return out(res, 200, config(), 'public, max-age=60, s-maxage=300');
    case 'radar': { const w = q.bot && (ORDER.includes(q.bot) || q.bot === 'all') ? q.bot : 'all'; return out(res, 200, await radar(w), 'public, max-age=30, s-maxage=90, stale-while-revalidate=600'); }
    case 'pulse': return out(res, 200, await pulse(), 'public, max-age=10, s-maxage=20, stale-while-revalidate=60');
    case 'flow': return out(res, 200, await flow(), 'public, max-age=60, s-maxage=120, stale-while-revalidate=600');
    case 'ask': return out(res, 200, await ask(q, req), 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
    case 'probe': return out(res, 200, await probe(), 'public, max-age=30, s-maxage=90, stale-while-revalidate=600');
    case 'verify': return out(res, 200, verify(q));
    case 'meta': return out(res, 200, meta(q, host(req)), 'public, max-age=86400, s-maxage=31536000, immutable');
    case 'anatomy': return out(res, 200, await anatomy(), 'public, max-age=60, s-maxage=600');
    case 'coins': return out(res, 200, await coins(), 'public, max-age=10, s-maxage=20, stale-while-revalidate=60');
    case 'coin': return out(res, 200, await coinView(q), 'public, max-age=10, s-maxage=15');
    case 'plan': return out(res, 200, await plan(q, req), 'public, max-age=30, s-maxage=60');
    case 'feed': return out(res, 200, await feed(q), 'public, max-age=10, s-maxage=15');
    case 'status': return out(res, 200, await status(q));
    case 'img': return await img(q, res);
    case 'launch': if (req.method !== 'POST') throw httpErr(405, 'POST'); return out(res, 200, await buildLaunch(req));
    case 'firstbuy': if (req.method !== 'POST') throw httpErr(405, 'POST'); return out(res, 200, await buildFirstBuy(req));
    case 'send': if (req.method !== 'POST') throw httpErr(405, 'POST'); return out(res, 200, await relay(req));
    case 'upload': if (req.method !== 'POST') throw httpErr(405, 'POST'); return out(res, 200, await upload(req));
    case 'keeper': return out(res, 200, await keeper(req, q));
    default: return out(res, 404, { error: 'unknown action' }); } }
  catch (e) { return out(res, e.status || 400, { error: String(e.message || e).slice(0, 300) }); } };
module.exports._test = { parseMemo, signMemo, memoTexts, checks, rank, norm, SCORE, metaUri, meta, clankerKey, curveMath, hmac, creatorRate };

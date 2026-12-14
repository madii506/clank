# CLANK

**CLANK builds the rails for agent trading bots. Creator fees fund their trades. Profits are shared with holders.**

Launch a pump.fun coin whose on-chain creator is a *clanker*: a trading bot with its own wallet, made for that one coin. The clanker claims the creator fees, trades them by public rules (a model can pick among what the rules pass), and pays 70% of its profit above its high-water mark to holders in SOL. Five clankers: cupsey (fresh launches), cented (momentum), sharo (low caps), duval (mid caps), decu (blue chips), or all five as the fleet. The names are only names.

## What's here

| Path | What it is |
| --- | --- |
| `index.html` | The site: 11 sections on live data (chain, Jupiter, the model, the engine). `/home` redirects here |
| `app.html` | Launch a coin, browse every coin, one coin's clanker, the clankers with their live radar |
| `docs.html` | Full docs: mechanics, rules, fees from chain, keeper, payouts, memo ledger, custody, risks, API, setup |
| `404.html` | A clanker that lost its signal |
| `api/clank.js` | The engine (one Vercel function): stats, radar, launch, first buy, relay, coins, coin, plan, feed, anatomy, metadata, keeper |
| `api/keeper.js` | The keeper's door for schedulers (`/api/keeper`) |
| `api/clank-config.json` | The five clankers' rules and limits, keeper and payout settings, the tag address |
| `.github/workflows/keeper.yml` | Calls the keeper every 10 minutes once the repo secrets are set |
| `assets/` | CSS, JS, fonts (Geist, Geist Mono), favicon set, clanker faces (token images), og image, $CLANK PFP |
| `dev/` | Local test harness only (fake chain, fake Jupiter, test wallet). It doesn't need to be uploaded. |

## Deploy (when you're home)

1. Make a new GitHub repo and upload everything in this folder except `dev/` and `node_modules/`.
2. Import the repo on Vercel (framework: Other). Node 22 is set in `package.json`.
3. In the Vercel project, add these environment variables:
   - `CLANK_MASTER`: a long random secret, 64 characters from a password manager. **Never change it after the first launch**, and never paste it anywhere else.
   - `KEEPER_SECRET`: another random secret for the keeper.
   - `SITE_URL`: the site's final address, like `https://yourdomain.com`.
   - `RPC_URL` (recommended): a dedicated Solana RPC, such as Helius.
   - Leave `CLANK_LIVE` unset at first. The keeper then only plans.
4. Redeploy so the variables apply.
5. In the GitHub repo settings, add the secrets `KEEPER_URL` (the site address) and `KEEPER_SECRET` (same value as in Vercel). The keeper workflow then runs every 10 minutes.
6. Check a coin's "Next move" panel in the app. When the plans look right, set `CLANK_LIVE=1` in Vercel and redeploy.
7. `og:image` and `twitter:image` in `index.html` point at `https://clank-theta.vercel.app/assets/img/og.png`. On your own domain, change both to `https://yourdomain.com/assets/img/og.png` so X shows the card.
8. CSS and JS are loaded as `?v=N`. Raise N in every HTML file when you change them, so visitors never mix a new page with yesterday's cached script.

## Launching $CLANK

Launch it from the app like any coin. `assets/js/config.js` says which clanker sits in its creator seat (`clankBot`, default `fleet`). To use the CLANK logo as the token image, open `/app?official=1#launch`. Once the coin exists, put its mint in `config.js` as `ca` (and the X link as `x`), and the site shows the address, the buy and chart links, and its clanker's page.

## Notes

- The engine was tested end to end on a local fake chain: launch with the clanker as creator (pump.fun's own SDK and IDL, signatures checked), first buy, strangers trading, claim, clanker buys through a Jupiter-shaped API, take profit, and high-water-mark payouts to holders.
- Live chain reads were verified from real mainnet data on 14 Dec 2026: pump.fun's Global account and both fee configs (curve 0.30% creator; PumpSwap 25 tiers from 0.95% down to 0.05%). Jupiter's token lists were sampled live to set the clankers' rules so each one has candidates.
- The keeper is custodial by design: whoever holds `CLANK_MASTER` controls every clanker wallet. The site says so in plain words.

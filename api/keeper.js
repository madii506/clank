// The keeper's door for schedulers (Vercel Cron, GitHub Actions, cron-job.org). Same rules as /api/clank?a=keeper:
// it needs "Authorization: Bearer <KEEPER_SECRET or CRON_SECRET>", and it only sends transactions when CLANK_LIVE=1.
const clank = require('./clank.js');
module.exports = (req, res) => { const u = new URL(req.url, 'http://x'); u.searchParams.set('a', 'keeper'); req.url = '/api/clank?' + u.searchParams.toString(); return clank(req, res); };

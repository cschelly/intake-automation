// Cloudflare serves static pages and runs the API from worker/index.mjs, so that build skips
// the *.node.js files and uses *.cf.js. Every other build does the opposite.
const cloudflare = Boolean(process.env.WORKERS_CI);
export default {
  pageExtensions: [cloudflare ? 'cf.js' : 'node.js', 'js'],
  ...(cloudflare ? { output: 'export' } : {})
};

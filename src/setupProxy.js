// Development only (react-scripts loads this file): what netlify/edge-functions/live.js does in production, for the
// API running on this machine (tbot-lambda-collection/serverless-live-execution-api, npm run local:demo).
const { createProxyMiddleware } = require('http-proxy-middleware');

module.exports = (app) => {
  app.get('/api/session', (_, res) => res.json({ user: 'local', role: 'admin' }));
  // the Bots page, from tbot-management-ui (npm run build:module && npm run preview), and its API (serverless offline)
  app.use('/bots-app', createProxyMiddleware({ target: 'http://localhost:4173', changeOrigin: true, pathRewrite: { '^/bots-app': '' } }));
  app.use('/api/bots', createProxyMiddleware({ target: process.env.BOTS_API_URL || 'http://localhost:3001', changeOrigin: true }));
  app.use(
    '/api/live',
    createProxyMiddleware({
      target: process.env.LIVE_API_URL || 'http://localhost:4000',
      changeOrigin: true,
      pathRewrite: { '^/api/live': '' },
      headers: { Authorization: `Bearer ${process.env.LIVE_API_KEY || 'local-development-key-not-a-secret'}`, 'X-User': 'local' },
    })
  );
};

// Development only (react-scripts loads this file): what netlify/edge-functions/live.js does in production, for the
// API running on this machine (tbot-lambda-collection/serverless-live-execution-api, npm run local:demo).
const { createProxyMiddleware } = require('http-proxy-middleware');

module.exports = (app) => {
  app.get('/api/session', (_, res) => res.json({ user: 'local', role: 'admin' }));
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

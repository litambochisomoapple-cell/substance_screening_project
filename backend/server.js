// server.js - starts everything: database, services, HTTP API and Socket.io.
require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const { pool, testConnection } = require('./src/config/db');
const { createContainer } = require('./src/container');
const { createAuthMiddleware } = require('./src/middleware/auth');
const { createApp } = require('./src/app');
const {
  registerSocketBroadcasts, registerCacheInvalidation, registerSmsLogger,
} = require('./src/infrastructure/listeners');

const config = {
  port: Number(process.env.PORT) || 5000,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  mlServiceUrl: process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000',
};

if (!config.jwtSecret) {
  console.error('[FAIL] JWT_SECRET is missing from backend/.env');
  process.exit(1);
}

const container = createContainer({ pool, config });
const middleware = createAuthMiddleware(container.services);
const app = createApp({ services: container.services, middleware, pool, config });

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: config.clientUrl } });
io.use(middleware.socketAuth); // only signed-in dashboards receive live events

registerSocketBroadcasts(container.events, io);
registerCacheInvalidation(container.events, container.cache);
registerSmsLogger(container.events);

(async () => {
  await testConnection();
  server.listen(config.port, () =>
    console.log(`API running on http://localhost:${config.port}`));
})();

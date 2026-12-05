// src/app.js - builds the Express app from already-wired services.
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const { registerRoutes } = require('./routes');
const { errorHandler, notFoundApi } = require('./middleware/errorHandler');

function createApp({ services, middleware, pool, config }) {
  const app = express();
  app.set('trust proxy', 'loopback');
  app.use(cors({ origin: config.clientUrl }));
  app.use(express.json({ limit: '100kb' }));
  // Express 5 leaves req.body undefined when no body is sent; routes can always read req.body.x.
  app.use((req, res, next) => { req.body ??= {}; next(); });

  app.get('/api/health', async (req, res) => {
    const [[db]] = await pool.query('SELECT COUNT(*) AS stations FROM stations');
    const ml = await services.modelService.health();
    res.json({ status: 'ok', db, ml_service: ml.status || 'ok' });
  });

  registerRoutes(app, services, middleware);
  app.use('/api', notFoundApi);

  // Serve the built React dashboard (dashboard/dist) from the same port, if it exists.
  // Hashed asset files are cached for a year; index.html is never cached so updates show at once.
  const dist = path.join(__dirname, '..', '..', 'dashboard', 'dist');
  if (fs.existsSync(path.join(dist, 'index.html'))) {
    app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }));
    app.use(express.static(dist, { index: false }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || !req.accepts('html')) return next();
      res.set('Cache-Control', 'no-cache');
      return res.sendFile(path.join(dist, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };

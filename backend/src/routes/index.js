// src/routes/index.js - thin HTTP controllers.
// They only read the request, call one service method and send the result.
// No SQL and no business rules live here (Single Responsibility).
// Express 5 forwards rejected promises to the error handler automatically.
const express = require('express');
const v = require('../core/validate');

const STAFF = ['admin', 'supervisor', 'officer'];
const MANAGERS = ['admin', 'supervisor'];
const ANALYSTS = ['admin', 'supervisor', 'analyst'];

// Shorthand for "send JSON" with optional HTTP cache hint.
const send = (res, data, { status = 200, maxAge } = {}) => {
  if (maxAge) res.set('Cache-Control', `private, max-age=${maxAge}`);
  res.status(status).json(data);
};

function authRoutes({ authService }, { verifyToken }) {
  const r = express.Router();
  r.post('/login', async (req, res) =>
    send(res, await authService.login(req.body.email, req.body.password, req.ip)));
  r.get('/me', verifyToken, async (req, res) => send(res, await authService.me(req.user.id)));
  r.post('/change-password', verifyToken, async (req, res) =>
    send(res, await authService.changePassword(req.user, req.body.current_password, req.body.new_password)));
  return r;
}

function deviceRoutes({ deviceService }, { verifyToken, requireRole, deviceAuth }) {
  const r = express.Router();
  r.post('/readings', deviceAuth, async (req, res) =>
    send(res, await deviceService.ingestReading(req.device, req.body), { status: 201 }));
  r.get('/', verifyToken, async (req, res) => send(res, await deviceService.list()));
  r.post('/', verifyToken, requireRole('admin'), async (req, res) =>
    send(res, await deviceService.register(req.user, req.body), { status: 201 }));
  r.patch('/:id', verifyToken, requireRole(...MANAGERS), async (req, res) =>
    send(res, await deviceService.update(req.user, v.id(req.params.id), req.body)));
  r.post('/:id/rotate-key', verifyToken, requireRole('admin'), async (req, res) =>
    send(res, await deviceService.rotateKey(req.user, v.id(req.params.id))));
  return r;
}

function inspectionRoutes({ inspectionService, evidenceService, labService }, { verifyToken, requireRole }) {
  const r = express.Router();
  r.use(verifyToken);
  r.get('/', async (req, res) => send(res, await inspectionService.list(req.query)));
  r.get('/map', async (req, res) => send(res, await inspectionService.mapPoints(req.query.limit)));
  r.post('/start', requireRole(...STAFF), async (req, res) =>
    send(res, await inspectionService.start(req.user, req.body), { status: 201 }));
  r.get('/:id', async (req, res) => send(res, await inspectionService.detail(v.id(req.params.id))));
  r.get('/:id/readings', async (req, res) =>
    send(res, await inspectionService.readingsFor(v.id(req.params.id))));
  r.post('/:id/complete', requireRole(...STAFF), async (req, res) =>
    send(res, await inspectionService.complete(req.user, v.id(req.params.id))));
  r.post('/:id/cancel', requireRole(...STAFF), async (req, res) =>
    send(res, await inspectionService.cancel(req.user, v.id(req.params.id), req.body.reason)));
  r.post('/:id/evidence', requireRole(...STAFF), async (req, res) =>
    send(res, await evidenceService.add(req.user, v.id(req.params.id), req.body), { status: 201 }));
  r.post('/:id/lab-result', requireRole(...MANAGERS), async (req, res) =>
    send(res, await labService.record(req.user, v.id(req.params.id), req.body), { status: 201 }));
  return r;
}

function alertRoutes({ alertService }, { verifyToken, requireRole }) {
  const r = express.Router();
  r.use(verifyToken);
  r.get('/', async (req, res) => send(res, await alertService.list(req.query)));
  r.patch('/:id', requireRole(...MANAGERS), async (req, res) =>
    send(res, await alertService.updateStatus(req.user, v.id(req.params.id), req.body.status)));
  return r;
}

function evidenceRoutes({ evidenceService }, { verifyToken }) {
  const r = express.Router();
  r.use(verifyToken);
  r.get('/:id', async (req, res) => send(res, await evidenceService.list(v.id(req.params.id))));
  r.get('/:id/verify', async (req, res) => send(res, await evidenceService.verify(v.id(req.params.id))));
  return r;
}

function userRoutes({ userService }, { verifyToken, requireRole }) {
  const r = express.Router();
  r.use(verifyToken);
  // Managers can read the list (to assign devices); only admins can change users.
  r.get('/', requireRole(...MANAGERS), async (req, res) => send(res, await userService.list()));
  r.post('/', requireRole('admin'), async (req, res) =>
    send(res, await userService.create(req.user, req.body), { status: 201 }));
  r.patch('/:id', requireRole('admin'), async (req, res) =>
    send(res, await userService.update(req.user, v.id(req.params.id), req.body)));
  return r;
}

function reportingRoutes({ stationService, statsService, modelService, auditService }, { verifyToken, requireRole }) {
  const r = express.Router();
  r.use(verifyToken);
  r.get('/stations', async (req, res) => send(res, await stationService.list(), { maxAge: 300 }));
  r.get('/stats/overview', async (req, res) => send(res, await statsService.overview()));
  r.get('/models/evaluation', requireRole(...ANALYSTS), async (req, res) =>
    send(res, await modelService.evaluation()));
  r.get('/models/training', requireRole(...ANALYSTS), async (req, res) =>
    send(res, await modelService.training()));
  r.post('/models/sync', requireRole('admin'), async (req, res) =>
    send(res, await modelService.syncActiveFromService(req.user)));
  r.get('/audit-logs', requireRole('admin'), async (req, res) =>
    send(res, await auditService.list(v.pagination(req.query, { defaultSize: 50 }))));
  return r;
}

function registerRoutes(app, services, mw) {
  app.use('/api/auth', authRoutes(services, mw));
  app.use('/api/devices', deviceRoutes(services, mw));
  app.use('/api/inspections', inspectionRoutes(services, mw));
  app.use('/api/alerts', alertRoutes(services, mw));
  app.use('/api/evidence', evidenceRoutes(services, mw));
  app.use('/api/users', userRoutes(services, mw));
  app.use('/api', reportingRoutes(services, mw));
}

module.exports = { registerRoutes };

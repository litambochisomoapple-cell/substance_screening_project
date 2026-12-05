// src/middleware/auth.js - JWT for people, X-Device-Key for devices, role checks.
const { Unauthorized, Forbidden } = require('../core/errors');

function createAuthMiddleware({ authService, deviceService }) {
  function verifyToken(req, res, next) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return next(Unauthorized('No token'));
    try {
      req.user = { ...authService.verifyToken(token), ip: req.ip };
      return next();
    } catch {
      return next(Unauthorized('Invalid or expired token'));
    }
  }

  // requireRole('admin', 'supervisor')
  function requireRole(...roles) {
    return (req, res, next) => {
      if (!req.user || !roles.includes(req.user.role)) return next(Forbidden());
      return next();
    };
  }

  async function deviceAuth(req, res, next) {
    try {
      req.device = await deviceService.authenticate(req.body && req.body.device_uid, req.headers['x-device-key']);
      next();
    } catch (err) {
      next(err);
    }
  }

  // Socket.io handshake: the dashboard sends { auth: { token } }.
  function socketAuth(socket, next) {
    try {
      socket.user = authService.verifyToken(socket.handshake.auth && socket.handshake.auth.token);
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  }

  return { verifyToken, requireRole, deviceAuth, socketAuth };
}

module.exports = { createAuthMiddleware };

// src/core/errors.js - typed errors so services never touch HTTP objects.
// The central error handler turns these into status codes.
class AppError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const BadRequest = (msg, details) => new AppError(400, msg, details);
const Unauthorized = (msg = 'Not authenticated') => new AppError(401, msg);
const Forbidden = (msg = 'Not allowed') => new AppError(403, msg);
const NotFound = (msg = 'Not found') => new AppError(404, msg);
const Conflict = (msg) => new AppError(409, msg);
const Unavailable = (msg) => new AppError(503, msg);

module.exports = { AppError, BadRequest, Unauthorized, Forbidden, NotFound, Conflict, Unavailable };

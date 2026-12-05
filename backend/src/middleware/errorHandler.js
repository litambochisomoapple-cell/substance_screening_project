// src/middleware/errorHandler.js - one place that turns errors into HTTP responses.
const { AppError } = require('../core/errors');

function notFoundApi(req, res) {
  res.status(404).json({ error: `No API route for ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body is not valid JSON' });
  }
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ error: 'A record with that value already exists' });
  }
  if (err.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(400).json({ error: 'A referenced record (station, user or device) does not exist' });
  }
  console.error('[error]', req.method, req.originalUrl, err);
  return res.status(500).json({ error: 'Server error' });
}

module.exports = { errorHandler, notFoundApi };

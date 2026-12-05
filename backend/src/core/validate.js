// src/core/validate.js - tiny input helpers that throw 400 errors.
const { BadRequest } = require('./errors');

const ROLES = ['admin', 'supervisor', 'officer', 'analyst'];
const CATEGORIES = ['cosmetic', 'food', 'beverage', 'pharmaceutical', 'other'];
const EVIDENCE_ACTIONS = ['screened', 'sample_collected', 'sent_to_lab', 'lab_result_received', 'released', 'closed'];
const ALERT_STATUSES = ['new', 'acknowledged', 'escalated', 'closed'];
const LAB_OUTCOMES = ['positive', 'negative', 'inconclusive'];

function id(value, name = 'id') {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw BadRequest(`${name} must be a positive whole number`);
  return n;
}

function optionalId(value, name) {
  if (value === undefined || value === null || value === '') return null;
  return id(value, name);
}

function oneOf(value, allowed, name) {
  if (!allowed.includes(value)) throw BadRequest(`${name} must be one of: ${allowed.join(', ')}`);
  return value;
}

function required(value, name) {
  if (value === undefined || value === null || String(value).trim() === '') {
    throw BadRequest(`${name} is required`);
  }
  return typeof value === 'string' ? value.trim() : value;
}

function optionalNumber(value, name, { min = -Infinity, max = Infinity } = {}) {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) throw BadRequest(`${name} must be a number between ${min} and ${max}`);
  return n;
}

function optionalDate(value, name) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw BadRequest(`${name} must be a date like 2026-12-05`);
  return value;
}

function password(value) {
  if (typeof value !== 'string' || value.length < 8) {
    throw BadRequest('Password must be at least 8 characters');
  }
  return value;
}

function pagination(query, { defaultSize = 25, maxSize = 500 } = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const pageSize = Math.min(maxSize, Math.max(1, Number.parseInt(query.pageSize, 10) || defaultSize));
  return { page, pageSize, offset: (page - 1) * pageSize };
}

module.exports = {
  ROLES, CATEGORIES, EVIDENCE_ACTIONS, ALERT_STATUSES, LAB_OUTCOMES,
  id, optionalId, oneOf, required, optionalNumber, optionalDate, password, pagination,
};

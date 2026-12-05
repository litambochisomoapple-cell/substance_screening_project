// src/core/events.js - domain event bus.
// Services publish what happened; listeners (socket push, cache invalidation)
// react to it. New reactions can be added without editing the services
// (Open/Closed principle).
const { EventEmitter } = require('events');

const EVENTS = Object.freeze({
  READING_RECEIVED: 'reading.received',
  INSPECTION_STARTED: 'inspection.started',
  INSPECTION_COMPLETED: 'inspection.completed',
  INSPECTION_CANCELLED: 'inspection.cancelled',
  ALERT_CREATED: 'alert.created',
  ALERT_UPDATED: 'alert.updated',
  LAB_RECORDED: 'lab.recorded',
  EVIDENCE_ADDED: 'evidence.added',
  DEVICE_CHANGED: 'device.changed',
  MODEL_CHANGED: 'model.changed',
});

function createEventBus() {
  const bus = new EventEmitter();
  bus.setMaxListeners(50);
  return bus;
}

module.exports = { EVENTS, createEventBus };

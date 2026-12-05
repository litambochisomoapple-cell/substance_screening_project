// src/infrastructure/listeners.js - reactions to domain events.
// Adding a new reaction (e.g. sending an SMS) means adding a listener here,
// not editing the services that publish the events (Open/Closed principle).
const { EVENTS } = require('../core/events');

// Push events to every signed-in dashboard over Socket.io.
function registerSocketBroadcasts(events, io) {
  const forward = (event, socketName) => events.on(event, (payload) => io.emit(socketName, payload));

  forward(EVENTS.READING_RECEIVED, 'reading');
  forward(EVENTS.ALERT_CREATED, 'new_alert');
  forward(EVENTS.ALERT_UPDATED, 'alert_updated');
  forward(EVENTS.INSPECTION_STARTED, 'inspection_started');
  forward(EVENTS.INSPECTION_COMPLETED, 'inspection_completed');
  forward(EVENTS.INSPECTION_CANCELLED, 'inspection_cancelled');
  forward(EVENTS.LAB_RECORDED, 'lab_recorded');
  forward(EVENTS.DEVICE_CHANGED, 'device_changed');
}

// Clear cached read models whenever the data behind them changes.
function registerCacheInvalidation(events, cache) {
  const clear = (...prefixes) => () => prefixes.forEach((p) => cache.invalidate(p));

  events.on(EVENTS.INSPECTION_STARTED, clear('stats:'));
  events.on(EVENTS.INSPECTION_COMPLETED, clear('stats:', 'models:evaluation'));
  events.on(EVENTS.INSPECTION_CANCELLED, clear('stats:'));
  events.on(EVENTS.ALERT_CREATED, clear('stats:'));
  events.on(EVENTS.ALERT_UPDATED, clear('stats:'));
  events.on(EVENTS.LAB_RECORDED, clear('stats:', 'models:evaluation'));
  events.on(EVENTS.DEVICE_CHANGED, clear('stats:'));
  events.on(EVENTS.MODEL_CHANGED, clear('models:'));
}

// Placeholder SMS hook: the SIM800L on the device sends the real SMS.
// Here we only log it, as the build guide allows ("say which in your report").
function registerSmsLogger(events) {
  events.on(EVENTS.ALERT_CREATED, (a) => {
    if (a.severity === 'high') {
      console.log(`[sms-mock] HIGH alert #${a.alert_id} for inspection ${a.inspection_id} (confidence ${a.confidence})`);
    }
  });
}

module.exports = { registerSocketBroadcasts, registerCacheInvalidation, registerSmsLogger };

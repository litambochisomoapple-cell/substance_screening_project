const crypto = require('crypto');
const bcrypt = require('bcrypt');
const { BadRequest, NotFound, Conflict, Unauthorized } = require('../core/errors');
const { EVENTS } = require('../core/events');
const v = require('../core/validate');

class DeviceService {
  constructor({ deviceRepository, readingRepository, inspectionRepository, auditService, events }) {
    this.devices = deviceRepository;
    this.readings = readingRepository;
    this.inspections = inspectionRepository;
    this.audit = auditService;
    this.events = events;
  }

  list() {
    return this.devices.list();
  }

  static async newKey() {
    const apiKey = crypto.randomBytes(24).toString('hex');
    return { apiKey, hash: await bcrypt.hash(apiKey, 10) };
  }

  // The plain key is returned ONCE; only its bcrypt hash is stored.
  async register(actor, body) {
    const { apiKey, hash } = await DeviceService.newKey();
    const device_uid = v.required(body.device_uid, 'device_uid');
    const id = await this.devices.create({
      device_uid,
      name: body.name || null,
      api_key_hash: hash,
      firmware_version: body.firmware_version || null,
      station_id: v.optionalId(body.station_id, 'station_id'),
      assigned_officer_id: v.optionalId(body.assigned_officer_id, 'assigned_officer_id'),
    });
    await this.audit.record(actor, 'CREATE_DEVICE', 'device', id);
    this.events.emit(EVENTS.DEVICE_CHANGED, { id });
    return { id, device_uid, api_key: apiKey, note: 'Save this key now. It will not be shown again.' };
  }

  async update(actor, id, body) {
    const fields = {};
    if (body.name !== undefined) fields.name = body.name || null;
    if (body.station_id !== undefined) fields.station_id = v.optionalId(body.station_id, 'station_id');
    if (body.assigned_officer_id !== undefined) {
      fields.assigned_officer_id = v.optionalId(body.assigned_officer_id, 'assigned_officer_id');
    }
    if (body.maintenance !== undefined) fields.status = body.maintenance ? 'maintenance' : 'offline';

    const changed = await this.devices.update(id, fields);
    if (!changed && !(await this.devices.findById(id))) throw NotFound('Device not found');
    await this.audit.record(actor, 'UPDATE_DEVICE', 'device', id);
    this.events.emit(EVENTS.DEVICE_CHANGED, { id });
    return { id, ...fields };
  }

  async rotateKey(actor, id) {
    const device = await this.devices.findById(id);
    if (!device) throw NotFound('Device not found');
    const { apiKey, hash } = await DeviceService.newKey();
    await this.devices.update(id, { api_key_hash: hash });
    await this.audit.record(actor, 'ROTATE_DEVICE_KEY', 'device', id);
    return { id, device_uid: device.device_uid, api_key: apiKey, note: 'The old key no longer works.' };
  }

  // Used by the device-auth middleware.
  async authenticate(uid, key) {
    if (!uid || !key) throw Unauthorized('Missing X-Device-Key header or device_uid');
    const device = await this.devices.findByUid(uid);
    if (!device || !(await bcrypt.compare(String(key), device.api_key_hash))) {
      throw Unauthorized('Invalid device credentials');
    }
    return { id: device.id, uid: device.device_uid, status: device.status };
  }

  async ingestReading(device, b) {
    const recordedAt = b.recorded_at ? new Date(b.recorded_at) : new Date();
    if (Number.isNaN(recordedAt.getTime())) throw BadRequest('recorded_at is not a valid date');

    const inspectionId = v.optionalId(b.inspection_id, 'inspection_id');
    if (inspectionId) {
      const insp = await this.inspections.findById(inspectionId);
      if (!insp || insp.device_id !== device.id) throw BadRequest('inspection_id does not belong to this device');
      if (insp.status !== 'in_progress') throw Conflict('That inspection is no longer in progress');
    }

    const reading = {
      inspection_id: inspectionId,
      device_id: device.id,
      mq2_value: v.optionalNumber(b.mq2_value, 'mq2_value', { min: 0, max: 100000 }),
      mq135_value: v.optionalNumber(b.mq135_value, 'mq135_value', { min: 0, max: 100000 }),
      mq138_value: v.optionalNumber(b.mq138_value, 'mq138_value', { min: 0, max: 100000 }),
      temperature_c: v.optionalNumber(b.temperature_c, 'temperature_c', { min: -50, max: 120 }),
      humidity_pct: v.optionalNumber(b.humidity_pct, 'humidity_pct', { min: 0, max: 100 }),
      latitude: v.optionalNumber(b.latitude, 'latitude', { min: -90, max: 90 }),
      longitude: v.optionalNumber(b.longitude, 'longitude', { min: -180, max: 180 }),
      recorded_at: recordedAt,
    };
    const battery = v.optionalNumber(b.battery_level, 'battery_level', { min: 0, max: 100 });

    const readingId = await this.readings.create(reading);
    await this.devices.heartbeat(device.id, battery === null ? null : Math.round(battery));

    this.events.emit(EVENTS.READING_RECEIVED, {
      id: readingId,
      device_uid: device.uid,
      battery_level: battery,
      ...reading,
      recorded_at: recordedAt.toISOString(),
    });
    return { ok: true, reading_id: readingId };
  }
}

module.exports = { DeviceService };

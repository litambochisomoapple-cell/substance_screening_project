const { BadRequest, NotFound, Conflict, Unavailable } = require('../core/errors');
const { EVENTS } = require('../core/events');
const v = require('../core/validate');

// Alert severity rule (state this in the report):
// confidence > 0.85 -> high, > 0.65 -> medium, otherwise low.
function severityFor(confidence) {
  if (confidence > 0.85) return 'high';
  if (confidence > 0.65) return 'medium';
  return 'low';
}

class InspectionService {
  constructor(deps) {
    this.inspections = deps.inspectionRepository;
    this.readings = deps.readingRepository;
    this.devices = deps.deviceRepository;
    this.stations = deps.stationRepository;
    this.classifications = deps.classificationRepository;
    this.alerts = deps.alertRepository;
    this.labResults = deps.labResultRepository;
    this.models = deps.modelRepository;
    this.evidence = deps.evidenceService;
    this.ml = deps.mlClient;
    this.withTransaction = deps.withTransaction;
    this.audit = deps.auditService;
    this.events = deps.events;
  }

  async list(query) {
    const filters = {
      status: query.status ? v.oneOf(query.status, ['in_progress', 'completed', 'cancelled'], 'status') : null,
      label: query.label ? v.oneOf(query.label, ['normal', 'suspicious', 'pending'], 'label') : null,
      category: query.category ? v.oneOf(query.category, v.CATEGORIES, 'category') : null,
      station_id: v.optionalId(query.station_id, 'station_id'),
      device_uid: query.device_uid || null,
      from: v.optionalDate(query.from, 'from'),
      to: v.optionalDate(query.to, 'to'),
      q: query.q ? String(query.q).trim().slice(0, 60) : null,
    };
    const paging = v.pagination(query);
    const { rows, total } = await this.inspections.list(filters, paging);
    return { data: rows, page: paging.page, pageSize: paging.pageSize, total };
  }

  mapPoints(limit) {
    return this.inspections.mapPoints(Math.min(Number(limit) || 300, 1000));
  }

  async detail(id) {
    const inspection = await this.inspections.findDetail(id);
    if (!inspection) throw NotFound('Inspection not found');
    const [readings, classification, alerts, evidence, lab] = await Promise.all([
      this.readings.listForInspection(id, 300),
      this.classifications.findLatestForInspection(id),
      this.alerts.listForInspection(id),
      this.evidence.list(id),
      this.labResults.findForInspection(id),
    ]);
    return { inspection, readings, classification, alerts, evidence, lab_result: lab };
  }

  async readingsFor(id) {
    const insp = await this.inspections.findById(id);
    if (!insp) throw NotFound('Inspection not found');
    return this.readings.listForInspection(id, 500);
  }

  // INS-YYYYMMDD-#### ; based on the highest existing number, so deletions never cause duplicates.
  async nextRef() {
    const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const prefix = `INS-${day}-`;
    const last = await this.inspections.lastRefWithPrefix(prefix);
    const next = last ? Number(last.slice(prefix.length)) + 1 : 1;
    return prefix + String(next).padStart(4, '0');
  }

  async start(actor, body) {
    const deviceUid = v.required(body.device_uid, 'device_uid');
    const category = v.oneOf(body.item_category, v.CATEGORIES, 'item_category');

    const device = await this.devices.findByUid(deviceUid);
    if (!device) throw NotFound('Unknown device');
    if (device.status === 'maintenance') throw Conflict('This device is under maintenance');

    const active = await this.inspections.findActiveForDevice(device.id);
    if (active) {
      throw Conflict(`Device already has inspection ${active.inspection_ref} in progress. Complete or cancel it first.`);
    }

    // No GPS from the client? Fall back to the station's coordinates so it still shows on the map.
    let lat = v.optionalNumber(body.latitude, 'latitude', { min: -90, max: 90 });
    let lng = v.optionalNumber(body.longitude, 'longitude', { min: -180, max: 180 });
    if ((lat === null || lng === null) && device.station_id) {
      const st = await this.stations.findById(device.station_id);
      if (st) { lat = st.latitude; lng = st.longitude; }
    }

    // Retry once if two officers start at the same second and collide on the reference.
    for (let attempt = 0; ; attempt += 1) {
      const ref = await this.nextRef();
      try {
        const id = await this.inspections.create({
          inspection_ref: ref,
          device_id: device.id,
          officer_id: actor.id,
          station_id: device.station_id,
          item_category: category,
          item_description: body.item_description ? String(body.item_description).slice(0, 255) : null,
          latitude: lat,
          longitude: lng,
        });
        await this.audit.record(actor, 'START_INSPECTION', 'inspection', id);
        this.events.emit(EVENTS.INSPECTION_STARTED, { id, inspection_ref: ref, device_uid: deviceUid });
        return { id, inspection_ref: ref, status: 'in_progress', device_uid: deviceUid };
      } catch (err) {
        if (err.code !== 'ER_DUP_ENTRY' || attempt >= 2) throw err;
      }
    }
  }

  async cancel(actor, id, reason) {
    const insp = await this.inspections.findById(id);
    if (!insp) throw NotFound('Inspection not found');
    if (insp.status !== 'in_progress') throw Conflict('Inspection is not in progress');
    await this.inspections.setStatus(id, 'cancelled');
    await this.audit.record(actor, 'CANCEL_INSPECTION', 'inspection', id);
    this.events.emit(EVENTS.INSPECTION_CANCELLED, { id, reason: reason || null });
    return { id, status: 'cancelled' };
  }

  // Ask the ML service for a verdict, then save classification + alert + evidence in ONE transaction.
  async complete(actor, id) {
    const insp = await this.inspections.findById(id);
    if (!insp) throw NotFound('Inspection not found');
    if (insp.status !== 'in_progress') throw Conflict('Inspection is not in progress');

    const avg = await this.readings.averagesForInspection(id);
    if (!Number(avg.n)) throw BadRequest('No readings were received for this inspection yet');
    const features = {
      mq2_value: Number(avg.mq2_value),
      mq135_value: Number(avg.mq135_value),
      mq138_value: Number(avg.mq138_value),
      temperature_c: Number(avg.temperature_c),
      humidity_pct: Number(avg.humidity_pct),
    };

    const model = await this.models.findActive();
    if (!model) throw Unavailable('No active ML model is registered in the database');

    let verdict;
    try {
      verdict = await this.ml.predict(features);
    } catch (err) {
      console.error('[ml] predict failed:', err.message);
      throw Unavailable('ML service is not reachable. Is it running on port 8000?');
    }

    const severity = verdict.label === 'suspicious' ? severityFor(verdict.confidence) : null;

    const { classificationId, alertId } = await this.withTransaction(async (conn) => {
      // Re-check inside the transaction so a double click cannot classify twice.
      const fresh = await this.inspections.findById(id, conn);
      if (fresh.status !== 'in_progress') throw Conflict('Inspection was already completed');

      const cId = await this.classifications.create({
        inspection_id: id,
        model_id: model.id,
        label: verdict.label,
        confidence: verdict.confidence,
        response_time_ms: verdict.responseTimeMs,
      }, conn);
      await this.inspections.setStatus(id, 'completed', conn);

      let aId = null;
      if (severity) {
        aId = await this.alerts.create({ inspection_id: id, classification_id: cId, severity }, conn);
      }
      await this.evidence.append(conn, {
        inspectionId: id,
        action: 'screened',
        userId: actor.id,
        notes: `Screened: ${verdict.label} (confidence ${verdict.confidence})`,
        lat: insp.latitude,
        lng: insp.longitude,
      });
      return { classificationId: cId, alertId: aId };
    });

    await this.audit.record(actor, 'COMPLETE_INSPECTION', 'inspection', id);

    const result = {
      inspection_id: id,
      classification_id: classificationId,
      label: verdict.label,
      confidence: verdict.confidence,
      severity,
      alert_id: alertId,
      response_time_ms: verdict.responseTimeMs,
      readings_used: Number(avg.n),
      features,
    };
    // Published only after commit, so listeners never see data that was rolled back.
    this.events.emit(EVENTS.INSPECTION_COMPLETED, result);
    if (alertId) {
      this.events.emit(EVENTS.ALERT_CREATED, {
        alert_id: alertId, inspection_id: id, severity, label: verdict.label, confidence: verdict.confidence,
      });
    }
    return result;
  }
}

module.exports = { InspectionService, severityFor };

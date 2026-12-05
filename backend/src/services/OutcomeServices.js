// Alerts and lab results: what happens after an inspection is classified.
const { NotFound, Conflict } = require('../core/errors');
const { EVENTS } = require('../core/events');
const v = require('../core/validate');

class AlertService {
  constructor({ alertRepository, auditService, events }) {
    this.alerts = alertRepository;
    this.audit = auditService;
    this.events = events;
  }

  list(query) {
    const status = query.status
      ? v.oneOf(query.status, [...v.ALERT_STATUSES, 'open'], 'status')
      : null;
    const limit = Math.min(Number(query.limit) || 100, 500);
    return this.alerts.list({ status, limit });
  }

  async updateStatus(actor, id, status) {
    v.oneOf(status, ['acknowledged', 'escalated', 'closed'], 'status');
    const changed = await this.alerts.updateStatus(id, status, actor.id);
    if (!changed) throw NotFound('Alert not found');
    await this.audit.record(actor, `ALERT_${status.toUpperCase()}`, 'alert', id);
    this.events.emit(EVENTS.ALERT_UPDATED, { id, status, by: actor.name });
    return { id, status };
  }
}

class LabService {
  constructor({ labResultRepository, inspectionRepository, evidenceService, withTransaction, auditService, events }) {
    this.labResults = labResultRepository;
    this.inspections = inspectionRepository;
    this.evidence = evidenceService;
    this.withTransaction = withTransaction;
    this.audit = auditService;
    this.events = events;
  }

  async record(actor, inspectionId, body) {
    const outcome = v.oneOf(body.outcome, v.LAB_OUTCOMES, 'outcome');
    const insp = await this.inspections.findById(inspectionId);
    if (!insp) throw NotFound('Inspection not found');
    if (insp.status !== 'completed') throw Conflict('Only completed inspections can receive a lab result');

    try {
      await this.withTransaction(async (conn) => {
        await this.labResults.create({
          inspection_id: inspectionId,
          lab_reference: body.lab_reference || null,
          outcome,
          substance_class: body.substance_class || null,
          entered_by: actor.id,
        }, conn);
        await this.evidence.append(conn, {
          inspectionId, action: 'lab_result_received', userId: actor.id, notes: `Lab outcome: ${outcome}`,
        });
      });
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') throw Conflict('A lab result already exists for this inspection');
      throw err;
    }
    await this.audit.record(actor, 'LAB_RESULT', 'inspection', inspectionId);
    this.events.emit(EVENTS.LAB_RECORDED, { inspection_id: inspectionId, outcome });
    return { inspection_id: inspectionId, outcome };
  }
}

module.exports = { AlertService, LabService };

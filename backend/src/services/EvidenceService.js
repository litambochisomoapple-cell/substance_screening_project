const crypto = require('crypto');
const { NotFound } = require('../core/errors');
const { EVENTS } = require('../core/events');
const v = require('../core/validate');

// record_hash = SHA256(previous_hash | inspection_id | action | performed_by | created_at)
// Format is unchanged from the first version so existing chains still verify.
function computeHash(prev, inspectionId, action, userId, createdAtIso) {
  return crypto.createHash('sha256')
    .update(`${prev || ''}|${inspectionId}|${action}|${userId}|${createdAtIso}`)
    .digest('hex');
}

class EvidenceService {
  constructor({ evidenceRepository, inspectionRepository, withTransaction, auditService, events }) {
    this.evidence = evidenceRepository;
    this.inspections = inspectionRepository;
    this.withTransaction = withTransaction;
    this.audit = auditService;
    this.events = events;
  }

  // Appends one link to the chain. Must be called inside a transaction (conn).
  async append(conn, { inspectionId, action, userId, notes, lat, lng }) {
    const prev = await this.evidence.lastHash(inspectionId, conn);
    const createdAt = new Date();
    createdAt.setMilliseconds(0); // MySQL DATETIME keeps whole seconds
    const hash = computeHash(prev, inspectionId, action, userId, createdAt.toISOString());
    await this.evidence.create({
      inspection_id: inspectionId,
      action,
      performed_by: userId,
      notes: notes || null,
      latitude: lat ?? null,
      longitude: lng ?? null,
      previous_hash: prev,
      record_hash: hash,
      created_at: createdAt,
    }, conn);
    return hash;
  }

  async add(actor, inspectionId, body) {
    const action = v.oneOf(body.action, v.EVIDENCE_ACTIONS, 'action');
    const insp = await this.inspections.findById(inspectionId);
    if (!insp) throw NotFound('Inspection not found');

    await this.withTransaction((conn) => this.append(conn, {
      inspectionId, action, userId: actor.id, notes: body.notes ? String(body.notes).slice(0, 500) : null,
    }));
    await this.audit.record(actor, 'ADD_EVIDENCE', 'inspection', inspectionId);
    this.events.emit(EVENTS.EVIDENCE_ADDED, { inspection_id: inspectionId, action });
    return { inspection_id: inspectionId, action };
  }

  list(inspectionId) {
    return this.evidence.listForInspection(inspectionId);
  }

  // Recomputes every hash; the first mismatch shows where the chain was tampered with.
  async verify(inspectionId) {
    const rows = await this.evidence.listForInspection(inspectionId);
    if (!rows.length) throw NotFound('No evidence records for this inspection');

    let prev = null;
    let brokenAt = null;
    let reason = null;
    for (const row of rows) {
      if ((row.previous_hash || null) !== prev) {
        brokenAt = row.id; reason = 'previous_hash does not match the earlier record'; break;
      }
      const expected = computeHash(
        prev, row.inspection_id, row.action, row.performed_by, new Date(row.created_at).toISOString());
      if (expected !== row.record_hash) {
        brokenAt = row.id; reason = 'record contents were changed'; break;
      }
      prev = row.record_hash;
    }
    return {
      inspection_id: inspectionId,
      entries: rows.length,
      valid: brokenAt === null,
      broken_at_record: brokenAt,
      reason,
      checked_at: new Date().toISOString(),
    };
  }
}

module.exports = { EvidenceService, computeHash };

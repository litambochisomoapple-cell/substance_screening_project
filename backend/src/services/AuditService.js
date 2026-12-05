// Records who did what. A failed audit write is logged but never breaks the user's request.
class AuditService {
  constructor({ auditRepository }) {
    this.repo = auditRepository;
  }

  async record(actor, action, entity, entityId) {
    try {
      await this.repo.create({
        user_id: actor ? actor.id : null,
        action,
        entity,
        entity_id: entityId ?? null,
        ip_address: actor ? actor.ip : null,
      });
    } catch (err) {
      console.error('[audit] could not record', action, err.message);
    }
  }

  async list(paging) {
    const { rows, total } = await this.repo.list(paging);
    return { data: rows, page: paging.page, pageSize: paging.pageSize, total };
  }
}

module.exports = { AuditService };

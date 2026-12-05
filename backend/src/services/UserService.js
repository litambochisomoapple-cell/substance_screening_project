const bcrypt = require('bcrypt');
const { BadRequest, NotFound } = require('../core/errors');
const v = require('../core/validate');

class UserService {
  constructor({ userRepository, auditService }) {
    this.users = userRepository;
    this.audit = auditService;
  }

  list() {
    return this.users.list();
  }

  async create(actor, body) {
    const user = {
      service_number: v.required(body.service_number, 'service_number'),
      full_name: v.required(body.full_name, 'full_name'),
      email: v.required(body.email, 'email').toLowerCase(),
      phone: body.phone ? String(body.phone).trim() : null,
      role: v.oneOf(body.role || 'officer', v.ROLES, 'role'),
      station_id: v.optionalId(body.station_id, 'station_id'),
      password_hash: await bcrypt.hash(v.password(body.password), 10),
    };
    if (!/^\S+@\S+\.\S+$/.test(user.email)) throw BadRequest('email is not valid');

    const id = await this.users.create(user); // duplicate email/service number -> 409 via error handler
    await this.audit.record(actor, 'CREATE_USER', 'user', id);
    return this.users.findById(id);
  }

  async update(actor, id, body) {
    const existing = await this.users.findById(id);
    if (!existing) throw NotFound('User not found');

    const fields = {};
    if (body.full_name !== undefined) fields.full_name = v.required(body.full_name, 'full_name');
    if (body.phone !== undefined) fields.phone = body.phone || null;
    if (body.role !== undefined) fields.role = v.oneOf(body.role, v.ROLES, 'role');
    if (body.station_id !== undefined) fields.station_id = v.optionalId(body.station_id, 'station_id');
    if (body.is_active !== undefined) fields.is_active = body.is_active ? 1 : 0;
    if (body.password) fields.password_hash = await bcrypt.hash(v.password(body.password), 10);

    // An admin must not be able to lock themselves out.
    if (id === actor.id && (fields.is_active === 0 || (fields.role && fields.role !== 'admin'))) {
      throw BadRequest('You cannot deactivate or demote your own account');
    }

    await this.users.update(id, fields);
    await this.audit.record(actor, 'UPDATE_USER', 'user', id);
    return this.users.findById(id);
  }
}

module.exports = { UserService };

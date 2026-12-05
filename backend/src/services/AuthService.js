const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { BadRequest, Unauthorized, NotFound } = require('../core/errors');
const v = require('../core/validate');

class AuthService {
  constructor({ userRepository, auditService, config }) {
    this.users = userRepository;
    this.audit = auditService;
    this.config = config;
  }

  async login(email, password, ip) {
    if (!email || !password) throw BadRequest('Email and password are required');
    const user = await this.users.findActiveByEmail(String(email).trim().toLowerCase());
    // Same message for "no such user" and "wrong password" so emails cannot be probed.
    if (!user || !(await bcrypt.compare(String(password), user.password_hash))) {
      throw Unauthorized('Invalid email or password');
    }

    await this.users.touchLastLogin(user.id);
    await this.audit.record({ id: user.id, ip }, 'LOGIN', 'user', user.id);

    const token = jwt.sign(
      { id: user.id, role: user.role, name: user.full_name },
      this.config.jwtSecret,
      { expiresIn: this.config.jwtExpiresIn });

    return {
      token,
      user: { id: user.id, full_name: user.full_name, email: user.email, role: user.role, station_id: user.station_id },
    };
  }

  verifyToken(token) {
    return jwt.verify(token, this.config.jwtSecret);
  }

  async me(userId) {
    const user = await this.users.findById(userId);
    if (!user) throw NotFound('User not found');
    return user;
  }

  async changePassword(actor, currentPassword, newPassword) {
    v.password(newPassword);
    const row = await this.users.findPasswordHash(actor.id);
    if (!row || !(await bcrypt.compare(String(currentPassword || ''), row.password_hash))) {
      throw BadRequest('Current password is incorrect');
    }
    await this.users.update(actor.id, { password_hash: await bcrypt.hash(newPassword, 10) });
    await this.audit.record(actor, 'CHANGE_PASSWORD', 'user', actor.id);
    return { ok: true };
  }
}

module.exports = { AuthService };

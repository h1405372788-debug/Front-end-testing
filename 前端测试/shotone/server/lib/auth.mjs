import { randomBytes, randomUUID } from 'node:crypto';
import { encryptSecret, decryptSecret, hashPassword, verifyPassword, sha256, randomToken } from './crypto.mjs';
import { generateTotpSecret, otpauthUri, verifyTotp } from './totp.mjs';

const SESSION_ABSOLUTE_MS = 12 * 60 * 60 * 1000;
const SESSION_IDLE_MS = 8 * 60 * 60 * 1000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 5;

export class AuthError extends Error {
  constructor(code, message, status = 401) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
    this.status = status;
  }
}

function normalizeEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AuthError('invalid_email', '请输入有效邮箱', 400);
  return email;
}

function publicUser(row) {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    workspaceId: row.workspace_id,
    totpEnabled: Boolean(row.totp_enabled),
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at
  };
}

function generateRecoveryCodes() {
  return Array.from({ length: 8 }, () => randomBytes(6).toString('hex').toUpperCase().match(/.{1,4}/g).join('-'));
}

function normalizeRecoveryCode(value) {
  return String(value || '').toUpperCase().replace(/[^A-F0-9]/g, '');
}

function recoveryHash(code) {
  return sha256(`recovery:${normalizeRecoveryCode(code)}`);
}

export function setupStatus(db) {
  const owners = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'owner' AND disabled = 0").get().count;
  return { needsOwner: owners === 0, ownerCount: owners };
}

export function createOwner(db, { email, password, key }) {
  if (!setupStatus(db).needsOwner) throw new AuthError('already_initialized', '系统已经初始化', 409);
  return createUser(db, { email, password, role: 'owner', key, requireStrongPassword: true });
}

export function createUser(db, { email, password, role = 'operator', key, requireStrongPassword = false, createdBy = null }) {
  if (!['owner', 'operator'].includes(role)) throw new AuthError('invalid_role', '无效角色', 400);
  if (typeof password !== 'string' || password.length < (requireStrongPassword ? 10 : 8)) {
    throw new AuthError('weak_password', `密码至少 ${requireStrongPassword ? 10 : 8} 位`, 400);
  }
  const normalizedEmail = normalizeEmail(email);
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) throw new AuthError('email_exists', '该邮箱已存在', 409);
  const id = randomUUID();
  const secret = generateTotpSecret();
  const encrypted = encryptSecret(secret, key, `user:${id}:totp`);
  const recoveryCodes = generateRecoveryCodes();
  const recoveryHashes = recoveryCodes.map(recoveryHash);
  db.prepare(`
    INSERT INTO users (id, workspace_id, email, password_hash, role, totp_secret, totp_enabled, recovery_hashes, disabled, created_at)
    VALUES (?, 'default', ?, ?, ?, ?, 0, ?, 0, ?)
  `).run(id, normalizedEmail, hashPassword(password), role, encrypted, JSON.stringify(recoveryHashes), Date.now());
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  return {
    user: publicUser(user),
    secret,
    otpauth: otpauthUri({ secret, account: normalizedEmail }),
    recoveryCodes,
    createdBy
  };
}

export function confirmTotpSetup(db, { userId, code, key }) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) throw new AuthError('not_found', '用户不存在', 404);
  if (user.totp_enabled) return publicUser(user);
  const secret = decryptSecret(user.totp_secret, key, `user:${user.id}:totp`);
  if (!verifyTotp(secret, code)) throw new AuthError('invalid_totp', '动态验证码不正确', 401);
  db.prepare('UPDATE users SET totp_enabled = 1 WHERE id = ?').run(user.id);
  return publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(user.id));
}

function recordLoginAttempt(db, attemptKey, success) {
  db.prepare('INSERT INTO login_attempts (attempt_key, success, attempted_at) VALUES (?, ?, ?)').run(attemptKey, success ? 1 : 0, Date.now());
  db.prepare('DELETE FROM login_attempts WHERE attempted_at < ?').run(Date.now() - 24 * 60 * 60 * 1000);
}

function assertRateLimit(db, attemptKey) {
  const row = db.prepare('SELECT COUNT(*) AS count FROM login_attempts WHERE attempt_key = ? AND success = 0 AND attempted_at > ?').get(attemptKey, Date.now() - LOGIN_WINDOW_MS);
  if (row.count >= LOGIN_MAX_FAILURES) throw new AuthError('rate_limited', '尝试次数过多，请 15 分钟后再试', 429);
}

function consumeRecoveryCode(db, user, code) {
  const hashes = JSON.parse(user.recovery_hashes || '[]');
  const target = recoveryHash(code);
  const index = hashes.indexOf(target);
  if (index < 0) return false;
  hashes.splice(index, 1);
  db.prepare('UPDATE users SET recovery_hashes = ? WHERE id = ?').run(JSON.stringify(hashes), user.id);
  return true;
}

export function login(db, { email, password, code, key, ip = '', userAgent = '' }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const attemptKey = `${normalizedEmail}|${ip || 'unknown'}`;
  assertRateLimit(db, attemptKey);
  const user = db.prepare('SELECT * FROM users WHERE email = ? AND disabled = 0').get(normalizedEmail);
  if (!user || !verifyPassword(String(password || ''), user.password_hash)) {
    recordLoginAttempt(db, attemptKey, false);
    throw new AuthError('invalid_credentials', '账号或密码不正确', 401);
  }
  if (!user.totp_enabled) {
    throw new AuthError('totp_setup_required', '请先完成动态验证码绑定', 409);
  }
  const secret = decryptSecret(user.totp_secret, key, `user:${user.id}:totp`);
  const validTotp = verifyTotp(secret, code);
  const validRecovery = !validTotp && consumeRecoveryCode(db, user, code);
  if (!validTotp && !validRecovery) {
    recordLoginAttempt(db, attemptKey, false);
    throw new AuthError('invalid_totp', '动态验证码不正确', 401);
  }
  recordLoginAttempt(db, attemptKey, true);
  const token = randomToken(32);
  const csrf = randomToken(24);
  const now = Date.now();
  db.prepare(`
    INSERT INTO sessions (id, user_id, token_hash, csrf_token, created_at, expires_at, last_seen_at, ip, user_agent)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(randomUUID(), user.id, sha256(token), csrf, now, now + SESSION_ABSOLUTE_MS, now, ip, userAgent);
  db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(now, user.id);
  return {
    token,
    csrf,
    expiresAt: now + SESSION_ABSOLUTE_MS,
    user: publicUser({ ...user, last_login_at: now }),
    recoveryUsed: validRecovery
  };
}

export function createSessionForUser(db, userId, { ip = '', userAgent = '' } = {}) {
  const user = db.prepare("SELECT * FROM users WHERE id = ? AND disabled = 0 AND role = 'owner'").get(userId);
  if (!user) throw new AuthError('not_found', '演示账户不存在', 404);
  const token = randomToken(32);
  const csrf = randomToken(24);
  const now = Date.now();
  db.prepare(`
    INSERT INTO sessions (id, user_id, token_hash, csrf_token, created_at, expires_at, last_seen_at, ip, user_agent)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(randomUUID(), user.id, sha256(token), csrf, now, now + SESSION_ABSOLUTE_MS, now, ip, userAgent);
  return { token, csrf, expiresAt: now + SESSION_ABSOLUTE_MS, user: publicUser(user) };
}

export function getSession(db, token) {
  if (!token) return null;
  const session = db.prepare(`
    SELECT s.*, u.id AS user_id, u.email, u.role, u.workspace_id, u.totp_enabled, u.disabled, u.last_login_at, u.created_at AS user_created_at
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND u.disabled = 0
  `).get(sha256(token));
  if (!session) return null;
  const now = Date.now();
  if (session.expires_at <= now || now - session.last_seen_at > SESSION_IDLE_MS) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(session.id);
    return null;
  }
  db.prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?').run(now, session.id);
  return {
    session: {
      id: session.id,
      csrf: session.csrf_token,
      expiresAt: session.expires_at,
      lastSeenAt: now
    },
    user: publicUser({
      id: session.user_id,
      email: session.email,
      role: session.role,
      workspace_id: session.workspace_id,
      totp_enabled: session.totp_enabled,
      last_login_at: session.last_login_at,
      created_at: session.user_created_at
    })
  };
}

export function revokeSession(db, token) {
  if (!token) return;
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
}

export function revokeUserSessions(db, userId) {
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}

export function requireRole(user, roles) {
  if (!user || !roles.includes(user.role)) throw new AuthError('forbidden', '没有权限执行此操作', 403);
}

export function resetTotp(db, { userId, key }) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) throw new AuthError('not_found', '用户不存在', 404);
  const secret = generateTotpSecret();
  db.prepare('UPDATE users SET totp_secret = ?, totp_enabled = 0 WHERE id = ?').run(encryptSecret(secret, key, `user:${user.id}:totp`), user.id);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
  return {
    secret,
    otpauth: otpauthUri({ secret, account: user.email })
  };
}

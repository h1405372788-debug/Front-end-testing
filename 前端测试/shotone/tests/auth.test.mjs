import test from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from '../server/lib/db.mjs';
import { totpCode } from '../server/lib/totp.mjs';
import {
  createOwner,
  createUser,
  confirmTotpSetup,
  login,
  getSession,
  revokeSession,
  setupStatus,
  AuthError
} from '../server/lib/auth.mjs';

const key = Buffer.alloc(32, 3);

function freshDb() {
  return createDatabase(':memory:');
}

test('owner setup requires TOTP confirmation before login', () => {
  const db = freshDb();
  assert.equal(setupStatus(db).needsOwner, true);
  const owner = createOwner(db, { email: 'owner@shotone.cn', password: 'a-very-strong-password', key });
  assert.equal(setupStatus(db).needsOwner, false);
  assert.match(owner.otpauth, /^otpauth:\/\/totp\//);
  assert.equal(owner.recoveryCodes.length, 8);
  assert.throws(
    () => login(db, { email: owner.user.email, password: 'a-very-strong-password', code: totpCode(owner.secret), key, ip: '127.0.0.1' }),
    (error) => error instanceof AuthError && error.code === 'totp_setup_required'
  );
  confirmTotpSetup(db, { userId: owner.user.id, code: totpCode(owner.secret), key });
  const session = login(db, { email: owner.user.email, password: 'a-very-strong-password', code: totpCode(owner.secret), key, ip: '127.0.0.1' });
  assert.ok(session.token);
  assert.ok(session.csrf);
  assert.equal(session.user.role, 'owner');
  const loaded = getSession(db, session.token);
  assert.equal(loaded.user.email, 'owner@shotone.cn');
  revokeSession(db, session.token);
  assert.equal(getSession(db, session.token), null);
  db.close();
});

test('operator account cannot become owner through input', () => {
  const db = freshDb();
  const owner = createOwner(db, { email: 'owner@shotone.cn', password: 'a-very-strong-password', key });
  confirmTotpSetup(db, { userId: owner.user.id, code: totpCode(owner.secret), key });
  const operator = createUser(db, {
    email: 'ops@shotone.cn',
    password: 'operator-password',
    role: 'operator',
    key,
    createdBy: owner.user.id
  });
  assert.equal(operator.user.role, 'operator');
  confirmTotpSetup(db, { userId: operator.user.id, code: totpCode(operator.secret), key });
  const session = login(db, { email: operator.user.email, password: 'operator-password', code: totpCode(operator.secret), key, ip: '127.0.0.1' });
  assert.equal(session.user.role, 'operator');
  db.close();
});

test('wrong passwords and codes are rate limited', () => {
  const db = freshDb();
  const owner = createOwner(db, { email: 'owner@shotone.cn', password: 'a-very-strong-password', key });
  confirmTotpSetup(db, { userId: owner.user.id, code: totpCode(owner.secret), key });
  for (let index = 0; index < 5; index += 1) {
    assert.throws(
      () => login(db, { email: owner.user.email, password: 'wrong-password', code: totpCode(owner.secret), key, ip: '10.0.0.1' }),
      (error) => error instanceof AuthError
    );
  }
  assert.throws(
    () => login(db, { email: owner.user.email, password: 'a-very-strong-password', code: totpCode(owner.secret), key, ip: '10.0.0.1' }),
    (error) => error instanceof AuthError && error.code === 'rate_limited'
  );
  db.close();
});

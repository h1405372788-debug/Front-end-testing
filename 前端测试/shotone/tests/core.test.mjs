import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  hashPassword,
  verifyPassword,
  encryptSecret,
  decryptSecret,
  loadMasterKey
} from '../server/lib/crypto.mjs';
import { createDatabase } from '../server/lib/db.mjs';
import { totpCode, verifyTotp, generateTotpSecret, base32Decode } from '../server/lib/totp.mjs';

function tempDir() {
  return mkdtempSync(join(tmpdir(), 'shotone-core-'));
}

test('password hashing verifies the right password only', () => {
  const hash = hashPassword('correct horse battery staple');
  assert.match(hash, /^scrypt\$/);
  assert.equal(verifyPassword('correct horse battery staple', hash), true);
  assert.equal(verifyPassword('wrong password', hash), false);
});

test('AES-GCM encrypts and rejects tampering', () => {
  const key = Buffer.alloc(32, 7);
  const sealed = encryptSecret('sk-test-secret', key, 'provider:1');
  assert.equal(sealed.includes('sk-test-secret'), false);
  assert.equal(decryptSecret(sealed, key, 'provider:1'), 'sk-test-secret');
  const tampered = sealed.slice(0, -2) + (sealed.endsWith('AA') ? 'BB' : 'AA');
  assert.throws(() => decryptSecret(tampered, key, 'provider:1'));
});

test('master key is created once and remains stable', () => {
  const dir = tempDir();
  try {
    const first = loadMasterKey(dir);
    const second = loadMasterKey(dir);
    assert.equal(first.length, 32);
    assert.deepEqual(first, second);
    assert.ok(existsSync(join(dir, 'master.key')));
    assert.equal(readFileSync(join(dir, 'master.key')).length, 32);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('database migrations are idempotent and seed a workspace', () => {
  const dir = tempDir();
  try {
    const db = createDatabase(join(dir, 'test.sqlite'));
    const tables = db.prepare("select name from sqlite_master where type='table'").all().map((row) => row.name);
    for (const table of ['users', 'sessions', 'assets', 'tasks', 'jobs', 'provider_routes', 'prompts', 'prompt_versions', 'workflow_versions', 'alerts', 'backups', 'audit_logs']) {
      assert.ok(tables.includes(table), `${table} table is required`);
    }
    assert.equal(db.prepare('select count(*) as count from workspaces').get().count, 1);
    db.close();
    const reopened = createDatabase(join(dir, 'test.sqlite'));
    assert.equal(reopened.prepare('select count(*) as count from workspaces').get().count, 1);
    reopened.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('TOTP matches RFC 6238 SHA-1 vector', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  assert.equal(base32Decode(secret).length, 20);
  assert.equal(totpCode(secret, 59_000), '287082');
  assert.equal(verifyTotp(secret, '287082', 59_000), true);
  assert.equal(verifyTotp(secret, '000000', 59_000), false);
  assert.equal(generateTotpSecret().length, 32);
});

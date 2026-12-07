import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/main.mjs';
import { totpCode } from '../server/lib/totp.mjs';

const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(128, 2)]);

test('production always disables demo access and demo UI markers', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'shotone-prod-'));
  const app = createApp({ dataDir: dir, key: Buffer.alloc(32, 8), production: true, demoAccessToken: 'must-not-survive' });
  const address = await app.listen(0, '127.0.0.1');
  const base = `http://127.0.0.1:${address.port}`;
  try {
    assert.equal(app.config.demoAccessToken, '');
    const status = await fetch(`${base}/api/setup/status`).then((r) => r.json());
    assert.equal(status.demoAvailable, false);
    const demoResponse = await fetch(`${base}/api/auth/demo`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: '{}' });
    assert.equal(demoResponse.status, 403);
    const admin = await fetch(`${base}/admin`).then((r) => r.text());
    assert.doesNotMatch(admin, /<meta[^>]+name="shotone-demo"/);
    const front = await fetch(`${base}/`).then((r) => r.text());
    assert.doesNotMatch(front, /<meta[^>]+name="shotone-demo"/);
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('first-run setup, 2FA login, upload and task API work end to end', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'shotone-http-'));
  const app = createApp({ dataDir: dir, key: Buffer.alloc(32, 9), secureCookie: false, demoAccessToken: 'test-demo-token' });
  const address = await app.listen(0, '127.0.0.1');
  const base = `http://127.0.0.1:${address.port}`;
  let cookie = '';
  const headers = (extra = {}) => ({ cookie, ...extra });
  try {
    const health = await fetch(`${base}/api/health`).then((r) => r.json());
    assert.equal(health.ok, true);
    const status = await fetch(`${base}/api/setup/status`).then((r) => r.json());
    assert.equal(status.needsOwner, true);
    assert.equal(status.demoAvailable, true);

    const setupResponse = await fetch(`${base}/api/setup/owner`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: base },
      body: JSON.stringify({ email: 'owner@shotone.cn', password: 'a-very-strong-password' })
    });
    assert.equal(setupResponse.status, 201);
    const setup = await setupResponse.json();
    const confirmResponse = await fetch(`${base}/api/setup/confirm`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: base },
      body: JSON.stringify({ userId: setup.user.id, code: totpCode(setup.secret) })
    });
    assert.equal(confirmResponse.status, 200);

    const loginResponse = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: base },
      body: JSON.stringify({ email: 'owner@shotone.cn', password: 'a-very-strong-password', code: totpCode(setup.secret) })
    });
    assert.equal(loginResponse.status, 200);
    cookie = loginResponse.headers.get('set-cookie').split(';')[0];
    const login = await loginResponse.json();
    const csrf = login.csrf;

    const form = new FormData();
    form.append('file', new Blob([png], { type: 'image/png' }), 'demo.png');
    const uploadResponse = await fetch(`${base}/api/uploads`, { method: 'POST', headers: headers({ origin: base, 'x-csrf-token': csrf }), body: form });
    assert.equal(uploadResponse.status, 201);
    const uploaded = await uploadResponse.json();

    const taskResponse = await fetch(`${base}/api/tasks`, {
      method: 'POST',
      headers: headers({ 'content-type': 'application/json', origin: base, 'x-csrf-token': csrf }),
      body: JSON.stringify({ assetId: uploaded.asset.id, title: '端到端香氛' })
    });
    assert.equal(taskResponse.status, 201);
    let task = (await taskResponse.json()).task;

    for (let attempt = 0; attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      task = (await fetch(`${base}/api/tasks/${task.id}`, { headers: headers() }).then((r) => r.json())).task;
      if (task.quality) break;
    }
    assert.ok(task.quality);
    assert.ok(['quality_ready', 'quality_soft_warn', 'quality_rejected'].includes(task.status));

    const noCsrf = await fetch(`${base}/api/tasks/${task.id}/white`, { method: 'POST', headers: headers({ origin: base, 'content-type': 'application/json' }), body: '{}' });
    assert.equal(noCsrf.status, 403, 'mutating calls require CSRF');
    const whiteResponse = await fetch(`${base}/api/tasks/${task.id}/white`, { method: 'POST', headers: headers({ origin: base, 'content-type': 'application/json', 'x-csrf-token': csrf }), body: '{}' });
    assert.equal(whiteResponse.status, 200);

    const dashboardResponse = await fetch(`${base}/api/admin/dashboard`, { headers: headers() });
    assert.equal(dashboardResponse.status, 200);
    const dashboard = await dashboardResponse.json();
    assert.equal(dashboard.user.role, 'owner');
    assert.ok(dashboard.prompts || dashboard.promptDrafts >= 0);

    const adminPage = await fetch(`${base}/admin`, { headers: headers() });
    assert.equal(adminPage.status, 200);
    assert.match(await adminPage.text(), /SHOTONE 运营后台/);
    const frontPage = await fetch(`${base}/`, { headers: headers() });
    assert.equal(frontPage.status, 200);
    assert.match(await frontPage.text(), /name="shotone-demo" content="1"/, 'front login exposes a one-click demo entry in demo mode');

    const demoUnauthorized = await fetch(`${base}/demo/admin?token=wrong`, { redirect: 'manual' });
    assert.equal(demoUnauthorized.status, 403);
    const demoLogin = await fetch(`${base}/demo/admin?token=test-demo-token`, { redirect: 'manual' });
    assert.equal(demoLogin.status, 302);
    assert.equal(demoLogin.headers.get('location'), '/admin');
    assert.match(demoLogin.headers.get('set-cookie'), /shotone_session=/);
    const demoSession = await fetch(`${base}/api/auth/demo`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: '{}' });
    assert.equal(demoSession.status, 200);
    const demoPayload = await demoSession.json();
    assert.equal(demoPayload.user.role, 'owner');
    assert.ok(demoPayload.csrf);
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

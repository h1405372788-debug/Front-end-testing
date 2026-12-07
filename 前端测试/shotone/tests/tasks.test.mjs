import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDatabase } from '../server/lib/db.mjs';
import { createOwner, confirmTotpSetup, createUser } from '../server/lib/auth.mjs';
import { totpCode } from '../server/lib/totp.mjs';
import { saveUpload, getAssetPath } from '../server/lib/storage.mjs';
import {
  createTask,
  processDueJobs,
  startWhiteGeneration,
  acceptWhite,
  setTaskInfo,
  setTaskStyle,
  generateStoryboard,
  startRender,
  advanceRenders,
  getTask
} from '../server/lib/tasks.mjs';

const key = Buffer.alloc(32, 5);
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(128, 1)]);

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'shotone-tasks-'));
  const db = createDatabase(join(dir, 'test.sqlite'));
  const owner = createOwner(db, { email: 'owner@shotone.cn', password: 'a-very-strong-password', key });
  confirmTotpSetup(db, { userId: owner.user.id, code: totpCode(owner.secret), key });
  return { dir, db, owner: owner.user };
}

test('storage rejects non-images and resolves authenticated paths only', () => {
  const { dir, db, owner } = setup();
  try {
    assert.throws(() => saveUpload(db, { dataDir: dir, workspaceId: 'default', buffer: Buffer.from('not an image'), mime: 'image/png' }));
    const asset = saveUpload(db, { dataDir: dir, workspaceId: 'default', buffer: png, mime: 'image/png', originalName: 'demo.png' });
    assert.equal(asset.mime, 'image/png');
    assert.ok(existsSync(getAssetPath(dir, asset)));
    assert.throws(() => getAssetPath(dir, { ...asset, filename: '../../master.key' }));
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('task completes the nine-step lifecycle', async () => {
  const { dir, db, owner } = setup();
  try {
    const asset = saveUpload(db, { dataDir: dir, workspaceId: 'default', buffer: png, mime: 'image/png', originalName: 'demo.png' });
    const task = createTask(db, { userId: owner.id, assetId: asset.id, title: '演示香氛' });
    assert.equal(task.status, 'checking');
    assert.equal(task.step, 2);

    await processDueJobs(db, { dataDir: dir, now: Date.now() + 5000 });
    let loaded = getTask(db, task.id);
    assert.ok(['quality_ready', 'quality_soft_warn', 'quality_rejected'].includes(loaded.status));
    assert.ok(loaded.quality.overall > 0);

    startWhiteGeneration(db, task.id);
    await processDueJobs(db, { dataDir: dir, now: Date.now() + 5000 });
    loaded = getTask(db, task.id);
    assert.ok(loaded.whiteAssetId);
    assert.equal(loaded.step, 3);

    acceptWhite(db, task.id, { dataDir: dir });
    loaded = getTask(db, task.id);
    assert.equal(loaded.views.length, 3);
    assert.equal(loaded.step, 4);

    setTaskInfo(db, task.id, { productName: '测试香氛', sellingPoint: '自然气息', material: '玻璃', audience: '通勤人群' });
    setTaskStyle(db, task.id, { style: 'studio', duration: '30 秒', ratio: '9:16' });
    generateStoryboard(db, task.id, { dataDir: dir });
    await processDueJobs(db, { dataDir: dir, now: Date.now() + 5000 });
    loaded = getTask(db, task.id);
    assert.equal(loaded.storyboard.length, 8);
    assert.equal(loaded.generationMode, 'mock');

    startRender(db, task.id);
    loaded = getTask(db, task.id);
    const started = loaded.render.startedAt;
    advanceRenders(db, { dataDir: dir, now: started + 9000 });
    loaded = getTask(db, task.id);
    assert.equal(loaded.status, 'completed');
    assert.equal(loaded.step, 9);
    assert.ok(loaded.resultAssetId);
  } finally {
    try { db.close(); } catch {}
    rmSync(dir, { recursive: true, force: true });
  }
});

test('operator tasks remain in the same single workspace', () => {
  const { dir, db, owner } = setup();
  try {
    const operator = createUser(db, { email: 'ops@shotone.cn', password: 'operator-password', role: 'operator', key });
    confirmTotpSetup(db, { userId: operator.user.id, code: totpCode(operator.secret), key });
    const asset = saveUpload(db, { dataDir: dir, workspaceId: 'default', buffer: png, mime: 'image/png' });
    const task = createTask(db, { userId: operator.user.id, assetId: asset.id, title: '运营任务' });
    assert.equal(task.workspaceId, 'default');
    assert.equal(getTask(db, task.id).userId, operator.user.id);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDatabase } from '../server/lib/db.mjs';
import {
  seedOperations,
  listPrompts,
  savePromptDraft,
  publishPromptVersion,
  rollbackPrompt,
  listWorkflowVersions,
  saveWorkflowDraft,
  publishWorkflowVersion,
  raiseAlert,
  createBackup,
  listBackups,
  backupPath
} from '../server/lib/ops.mjs';

test('prompt versions publish and rollback without touching the live copy', () => {
  const db = createDatabase(':memory:');
  seedOperations(db);
  const prompts = listPrompts(db);
  assert.equal(prompts.length, 4);
  assert.ok(prompts.every((prompt) => prompt.versions.length === 1));
  const draft = savePromptDraft(db, 'storyboard', '新草稿 {{productName}}', null, 'test');
  const published = publishPromptVersion(db, draft.id, null);
  assert.equal(published.status, 'published');
  const rollback = rollbackPrompt(db, draft.id, null);
  assert.equal(rollback.status, 'draft');
  assert.match(rollback.content, /新草稿/);
  const after = listPrompts(db).find((prompt) => prompt.key === 'storyboard');
  assert.equal(after.currentPublished.version, 2);
  db.close();
});

test('workflow drafts can be published as a new current version', () => {
  const db = createDatabase(':memory:');
  seedOperations(db);
  const versions = listWorkflowVersions(db);
  const nodes = versions[0].nodes.map((node) => node.key === 'copy' ? { ...node, promptKey: 'storyboard' } : node);
  const draft = saveWorkflowDraft(db, null, nodes, 'test');
  const published = publishWorkflowVersion(db, draft.id, null);
  assert.equal(published.status, 'published');
  assert.equal(listWorkflowVersions(db).filter((item) => item.status === 'published').length, 1);
  db.close();
});

test('backup archive is created and retained, alerts deduplicate', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'shotone-ops-'));
  const db = createDatabase(join(dir, 'db.sqlite'));
  try {
    seedOperations(db);
    const first = raiseAlert(db, { type: 'test', severity: 'warning', title: '测试告警', detail: '一次' });
    const second = raiseAlert(db, { type: 'test', severity: 'warning', title: '测试告警', detail: '二次' });
    assert.equal(first.created, true);
    assert.equal(second.created, false);
    const backup = await createBackup(db, { dataDir: dir });
    assert.equal(backup.status, 'completed');
    assert.ok(backup.bytes > 0);
    assert.ok(existsSync(backupPath(dir, backup.filename)));
    assert.equal(listBackups(db).length, 1);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

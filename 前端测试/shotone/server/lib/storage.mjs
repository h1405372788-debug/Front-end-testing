import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';

const RETENTION_DAYS = 30;
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export function detectImageType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  return null;
}

function assetsDir(dataDir) {
  return resolve(dataDir, 'assets');
}

function insertAsset(db, { id, workspaceId, taskId, kind, filename, mime, bytes, sha256, expiresAt }) {
  const now = Date.now();
  db.prepare(`
    INSERT INTO assets (id, workspace_id, task_id, kind, filename, mime, bytes, sha256, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, workspaceId, taskId || null, kind, filename, mime, bytes, sha256, now, expiresAt || now + RETENTION_DAYS * 24 * 60 * 60 * 1000);
  return db.prepare('SELECT * FROM assets WHERE id = ?').get(id);
}

export function saveUpload(db, { dataDir, workspaceId = 'default', buffer, mime, originalName = 'upload', maxBytes = MAX_UPLOAD_BYTES }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) throw Object.assign(new Error('文件为空'), { code: 'empty_file', status: 400 });
  if (buffer.length > maxBytes) throw Object.assign(new Error('文件超过大小限制'), { code: 'file_too_large', status: 413 });
  const detected = detectImageType(buffer);
  if (!detected || (mime && mime !== detected.mime)) throw Object.assign(new Error('只允许 JPEG、PNG 或 WebP 图片'), { code: 'unsupported_image', status: 415 });
  const dir = assetsDir(dataDir);
  mkdirSync(dir, { recursive: true });
  const id = randomUUID();
  const filename = `${id}.${detected.ext}`;
  writeFileSync(join(dir, filename), buffer, { mode: 0o600 });
  return insertAsset(db, {
    id,
    workspaceId,
    kind: 'upload',
    filename,
    mime: detected.mime,
    bytes: buffer.length,
    sha256: createHash('sha256').update(buffer).digest('hex')
  });
}

export function saveGeneratedAsset(db, { dataDir, workspaceId = 'default', taskId = null, kind, content, mime = 'image/svg+xml', ext = 'svg' }) {
  const buffer = Buffer.isBuffer(content) ? content : Buffer.from(String(content), 'utf8');
  const dir = assetsDir(dataDir);
  mkdirSync(dir, { recursive: true });
  const id = randomUUID();
  const filename = `${id}.${ext}`;
  writeFileSync(join(dir, filename), buffer, { mode: 0o600 });
  return insertAsset(db, {
    id,
    workspaceId,
    taskId,
    kind,
    filename,
    mime,
    bytes: buffer.length,
    sha256: createHash('sha256').update(buffer).digest('hex')
  });
}

export function attachAssetToTask(db, assetId, taskId) {
  db.prepare('UPDATE assets SET task_id = ? WHERE id = ?').run(taskId, assetId);
}

export function getAsset(db, id, workspaceId = 'default') {
  return db.prepare('SELECT * FROM assets WHERE id = ? AND workspace_id = ? AND deleted_at IS NULL').get(id, workspaceId) || null;
}

export function getAssetPath(dataDir, asset) {
  const dir = assetsDir(dataDir);
  const target = resolve(dir, asset.filename);
  if (target !== dir && !target.startsWith(dir + sep)) throw Object.assign(new Error('非法素材路径'), { code: 'invalid_path', status: 400 });
  statSync(target);
  return target;
}

export function readAsset(dataDir, asset) {
  return readFileSync(getAssetPath(dataDir, asset));
}

export function deleteAsset(db, dataDir, asset) {
  try { unlinkSync(getAssetPath(dataDir, asset)); } catch {}
  db.prepare('UPDATE assets SET deleted_at = ? WHERE id = ?').run(Date.now(), asset.id);
}

export function cleanupExpiredAssets(db, dataDir, now = Date.now()) {
  const rows = db.prepare('SELECT * FROM assets WHERE deleted_at IS NULL AND expires_at IS NOT NULL AND expires_at <= ?').all(now);
  for (const asset of rows) deleteAsset(db, dataDir, asset);
  return rows.length;
}

export function assetStats(db) {
  return db.prepare('SELECT COUNT(*) AS count, COALESCE(SUM(bytes), 0) AS bytes FROM assets WHERE deleted_at IS NULL').get();
}

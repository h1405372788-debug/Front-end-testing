import { randomUUID } from 'node:crypto';
import { decryptSecret, encryptSecret } from './crypto.mjs';
import { parseJson } from './db.mjs';

export function maskProvider(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    baseUrl: row.base_url,
    model: row.model,
    capability: row.capability,
    keyLast4: row.key_last4,
    priority: row.priority,
    enabled: Boolean(row.enabled),
    status: row.status,
    failures: row.failures,
    nextProbeAt: row.next_probe_at,
    lastOkAt: row.last_ok_at,
    lastError: row.last_error,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function listProviders(db) {
  return db.prepare('SELECT * FROM provider_routes ORDER BY priority ASC, created_at ASC').all().map(maskProvider);
}

export function createProvider(db, { key, name, baseUrl, model, apiKey, priority = 10, capability = 'text' }) {
  const id = randomUUID();
  const now = Date.now();
  const last4 = String(apiKey).slice(-4);
  db.prepare(`
    INSERT INTO provider_routes (id, workspace_id, name, base_url, model, capability, encrypted_key, key_last4, priority, enabled, status, created_at, updated_at)
    VALUES (?, 'default', ?, ?, ?, ?, ?, ?, ?, 1, 'unknown', ?, ?)
  `).run(id, name, String(baseUrl).replace(/\/+$/, ''), model, capability, encryptSecret(apiKey, key, `provider:${id}`), last4, priority, now, now);
  return maskProvider(db.prepare('SELECT * FROM provider_routes WHERE id = ?').get(id));
}

export function updateProvider(db, { key, id, name, baseUrl, model, apiKey, priority, enabled }) {
  const row = db.prepare('SELECT * FROM provider_routes WHERE id = ?').get(id);
  if (!row) throw Object.assign(new Error('线路不存在'), { code: 'not_found', status: 404 });
  const nextKey = apiKey ? encryptSecret(apiKey, key, `provider:${id}`) : row.encrypted_key;
  const last4 = apiKey ? String(apiKey).slice(-4) : row.key_last4;
  db.prepare(`
    UPDATE provider_routes
    SET name = ?, base_url = ?, model = ?, encrypted_key = ?, key_last4 = ?, priority = ?, enabled = ?, updated_at = ?
    WHERE id = ?
  `).run(
    name ?? row.name,
    baseUrl !== undefined ? String(baseUrl).replace(/\/+$/, '') : row.base_url,
    model ?? row.model,
    nextKey,
    last4,
    priority === undefined ? row.priority : Number(priority),
    enabled === undefined ? row.enabled : (enabled ? 1 : 0),
    Date.now(),
    id
  );
  return maskProvider(db.prepare('SELECT * FROM provider_routes WHERE id = ?').get(id));
}

export function deleteProvider(db, id) {
  db.prepare('DELETE FROM provider_routes WHERE id = ?').run(id);
}

export function enabledRoutes(db) {
  return db.prepare("SELECT * FROM provider_routes WHERE enabled = 1 AND capability = 'text' ORDER BY priority ASC, created_at ASC").all();
}

export function recordAttempt(db, { routeId, taskId, status, latencyMs, errorCode }) {
  db.prepare('INSERT INTO provider_attempts (route_id, task_id, status, latency_ms, error_code, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(routeId, taskId, status, latencyMs, errorCode, Date.now());
}

export function routeSecret(row, key) {
  if (!row.encrypted_key) throw Object.assign(new Error('线路尚未配置密钥'), { code: 'missing_key', status: 400 });
  return decryptSecret(row.encrypted_key, key, `provider:${row.id}`);
}

export async function callTextProvider(row, key, { system, user, timeoutMs = 25_000 }) {
  const apiKey = routeSecret(row, key);
  const url = `${String(row.base_url).replace(/\/+$/, '')}/chat/completions`;
  const started = Date.now();
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: row.model,
      temperature: 0.3,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user }
      ]
    }),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const latencyMs = Date.now() - started;
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    const error = new Error(`模型线路返回 ${response.status}${text ? `：${text.slice(0, 180)}` : ''}`);
    error.code = response.status === 401 || response.status === 403 ? 'auth_error' : 'provider_error';
    error.latencyMs = latencyMs;
    throw error;
  }
  const payload = await response.json();
  const content = payload?.choices?.[0]?.message?.content;
  if (!content) {
    const error = new Error('模型没有返回内容');
    error.code = 'empty_provider_response';
    error.latencyMs = latencyMs;
    throw error;
  }
  return { content, latencyMs, usage: payload.usage || null };
}

export function extractJson(content) {
  const value = String(content || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(value); } catch {}
  const start = value.indexOf('{');
  const end = value.lastIndexOf('}');
  if (start >= 0 && end > start) return parseJson(value.slice(start, end + 1), null);
  return null;
}

export async function testProvider(row, key) {
  const started = Date.now();
  const result = await callTextProvider(row, key, {
    system: '你是连通性测试助手。只回复 JSON：{"ok":true}',
    user: '请返回连通性测试结果。',
    timeoutMs: 15_000
  });
  return { ok: true, latencyMs: result.latencyMs, preview: result.content.slice(0, 120) };
}

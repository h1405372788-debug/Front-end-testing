import http from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdirSync, readFileSync } from 'node:fs';
import {
  assertSameOrigin,
  HttpError,
  parseCookies,
  parseMultipart,
  readBody,
  readJson,
  securityHeaders,
  sendJson,
  serveFile
} from './lib/http.mjs';
import { constantTimeEqual, loadMasterKey } from './lib/crypto.mjs';
import { createDatabase, getSetting, parseJson, setSetting, writeAudit } from './lib/db.mjs';
import {
  AuthError,
  confirmTotpSetup,
  createOwner,
  createUser,
  getSession,
  login,
  requireRole,
  resetTotp,
  createSessionForUser,
  revokeSession,
  setupStatus
} from './lib/auth.mjs';
import {
  createTask,
  getTask,
  listTasks,
  startWhiteGeneration,
  acceptWhite,
  startViewRegeneration,
  setTaskInfo,
  setTaskStyle,
  generateStoryboard,
  updateShot,
  startRender,
  advanceRenders,
  processDueJobs,
  generateDraft,
  taskSummary
} from './lib/tasks.mjs';
import { getAsset, getAssetPath, saveUpload, assetStats } from './lib/storage.mjs';
import {
  createProvider,
  deleteProvider,
  listProviders,
  updateProvider,
  testProvider
} from './lib/providers.mjs';
import {
  adminDashboard,
  backupPath,
  createBackup,
  currentWorkflow,
  getPromptVersion,
  listAlerts,
  listBackups,
  listPrompts,
  listWorkflowVersions,
  publishPromptVersion,
  publishWorkflowVersion,
  raiseAlert,
  resolveAlert,
  rollbackPrompt,
  saveNotificationChannel,
  savePromptDraft,
  saveWorkflowDraft,
  seedOperations,
  sendFeishu,
  listPrompts as _listPrompts
} from './lib/ops.mjs';
import { cleanupExpiredAssets } from './lib/storage.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const shotoneRoot = dirname(__dirname);
const COOKIE = 'shotone_session';

function json(res, status, payload) {
  securityHeaders(res);
  sendJson(res, status, payload);
}

function requestIp(req) {
  return String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
}

function sessionCookie(token, secure) {
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200${secure ? '; Secure' : ''}`;
}

function clearSessionCookie(secure) {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`;
}

function getAuth(db, req) {
  const cookies = parseCookies(req.headers.cookie);
  return getSession(db, cookies[COOKIE]);
}

function assertCsrf(req, auth) {
  if (!auth) throw new AuthError('unauthorized', '请先登录', 401);
  const token = req.headers['x-csrf-token'];
  if (!token || token !== auth.session.csrf) throw new AuthError('csrf_failed', '请求校验失败，请刷新页面重试', 403);
}

function requireUser(auth) {
  if (!auth) throw new AuthError('unauthorized', '请先登录', 401);
  return auth.user;
}

function maskEmail(value) {
  const [name, domain] = String(value).split('@');
  return `${name.slice(0, 2)}***@${domain || ''}`;
}

function renderPreview(content, variables) {
  return String(content).replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key) => String(variables?.[key] ?? `{{${key}}}`));
}

function publicRoute(path) {
  return path === '/' || path === '/index.html' || path === '/admin' || path === '/admin/' || path === '/admin/app.js' || path === '/admin/styles.css' || path === '/admin/favicon.svg';
}

function loopback(req) {
  const address = req.socket.remoteAddress || '';
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

function allowedStatic(path) {
  if (path === '/') return join(shotoneRoot, 'index.html');
  if (path === '/index.html') return join(shotoneRoot, 'index.html');
  if (path === '/admin' || path === '/admin/') return join(shotoneRoot, 'admin', 'index.html');
  if (path === '/admin/app.js') return join(shotoneRoot, 'admin', 'app.js');
  if (path === '/admin/styles.css') return join(shotoneRoot, 'admin', 'styles.css');
  if (path === '/admin/favicon.svg') return join(shotoneRoot, 'admin', 'favicon.svg');
  return null;
}

async function handleApi(req, res, ctx, path) {
  const { db, key, config } = ctx;
  const method = req.method;
  const url = new URL(req.url, 'http://local');
  const parts = path.split('/').filter(Boolean);
  const auth = getAuth(db, req);

  if (path === '/api/health' && method === 'GET') {
    return json(res, 200, { ok: true, service: 'shotone', time: Date.now(), version: 1 });
  }
  if (path === '/api/setup/status' && method === 'GET') {
    return json(res, 200, { ...setupStatus(db), demoAvailable: Boolean(config.demoAccessToken) && loopback(req) });
  }
  if (path === '/api/auth/demo' && method === 'POST') {
    assertSameOrigin(req);
    if (!config.demoAccessToken || !loopback(req)) throw new HttpError(403, 'demo_disabled', '演示登录不可用');
    const owner = db.prepare("SELECT id FROM users WHERE role = 'owner' AND disabled = 0 ORDER BY created_at LIMIT 1").get();
    if (!owner) throw new HttpError(409, 'demo_uninitialized', '演示数据尚未初始化');
    const session = createSessionForUser(db, owner.id, { ip: requestIp(req), userAgent: 'local-demo-button' });
    writeAudit(db, { userId: session.user.id, action: 'auth.demo_login', entity: 'user', entityId: owner.id, ip: requestIp(req) });
    res.setHeader('set-cookie', sessionCookie(session.token, config.secureCookie));
    return json(res, 200, { user: session.user, csrf: session.csrf, expiresAt: session.expiresAt });
  }
  if (path === '/api/setup/owner' && method === 'POST') {
    assertSameOrigin(req);
    const body = await readJson(req);
    const result = createOwner(db, { email: body.email, password: body.password, key });
    writeAudit(db, { action: 'owner.setup_started', entity: 'user', entityId: result.user.id, ip: requestIp(req) });
    return json(res, 201, { ...result, user: { ...result.user, email: maskEmail(result.user.email) } });
  }
  if (path === '/api/setup/confirm' && method === 'POST') {
    assertSameOrigin(req);
    const body = await readJson(req);
    const user = confirmTotpSetup(db, { userId: body.userId, code: body.code, key });
    writeAudit(db, { userId: user.id, action: 'owner.setup_confirmed', entity: 'user', entityId: user.id, ip: requestIp(req) });
    return json(res, 200, { ok: true, user });
  }
  if (path === '/api/auth/login' && method === 'POST') {
    assertSameOrigin(req);
    const body = await readJson(req);
    const result = login(db, {
      email: body.email,
      password: body.password,
      code: body.code,
      key,
      ip: requestIp(req),
      userAgent: String(req.headers['user-agent'] || '').slice(0, 240)
    });
    writeAudit(db, { userId: result.user.id, action: 'auth.login', entity: 'user', entityId: result.user.id, ip: requestIp(req) });
    res.setHeader('set-cookie', sessionCookie(result.token, config.secureCookie));
    return json(res, 200, { user: result.user, csrf: result.csrf, expiresAt: result.expiresAt, recoveryUsed: result.recoveryUsed });
  }
  if (path === '/api/auth/session' && method === 'GET') {
    if (!auth) return json(res, 401, { error: 'unauthorized', message: '请先登录' });
    return json(res, 200, { user: auth.user, csrf: auth.session.csrf, expiresAt: auth.session.expiresAt });
  }
  if (path === '/api/auth/logout' && method === 'POST') {
    assertSameOrigin(req);
    assertCsrf(req, auth);
    revokeSession(db, parseCookies(req.headers.cookie)[COOKIE]);
    writeAudit(db, { userId: auth.user.id, action: 'auth.logout', entity: 'user', entityId: auth.user.id, ip: requestIp(req) });
    res.setHeader('set-cookie', clearSessionCookie(config.secureCookie));
    return json(res, 200, { ok: true });
  }

  if (path === '/api/uploads' && method === 'POST') {
    assertSameOrigin(req);
    assertCsrf(req, auth);
    const maxBytes = Number(getSetting(db, 'upload_max_bytes', 15 * 1024 * 1024));
    const contentType = String(req.headers['content-type'] || '');
    if (!contentType.startsWith('multipart/form-data')) throw new HttpError(415, 'unsupported_media_type', '请使用 multipart/form-data 上传');
    const buffer = await readBody(req, maxBytes + 1024 * 1024);
    const parts = parseMultipart(buffer, contentType);
    const file = parts.find((part) => part.name === 'file' && part.filename);
    if (!file) throw new HttpError(400, 'file_missing', '未找到上传文件');
    const asset = saveUpload(db, {
      dataDir: config.dataDir,
      workspaceId: auth.user.workspaceId,
      buffer: file.data,
      mime: file.contentType,
      originalName: file.filename,
      maxBytes
    });
    writeAudit(db, { userId: auth.user.id, action: 'asset.uploaded', entity: 'asset', entityId: asset.id, detail: { bytes: asset.bytes }, ip: requestIp(req) });
    return json(res, 201, { asset: { id: asset.id, mime: asset.mime, bytes: asset.bytes, url: `/api/assets/${asset.id}` } });
  }

  const assetMatch = /^\/api\/assets\/([a-f0-9-]+)$/.exec(path);
  if (assetMatch && method === 'GET') {
    requireUser(auth);
    const asset = getAsset(db, assetMatch[1], auth.user.workspaceId);
    if (!asset) throw new HttpError(404, 'not_found', '素材不存在');
    await serveFile(res, getAssetPath(config.dataDir, asset), {
      contentType: asset.mime,
      downloadName: asset.kind === 'upload' ? null : `shotone-${asset.kind}.svg`,
      inline: true
    });
    return;
  }

  if (path === '/api/tasks' && method === 'POST') {
    assertSameOrigin(req);
    assertCsrf(req, auth);
    const body = await readJson(req);
    const task = createTask(db, { userId: auth.user.id, assetId: body.assetId, title: body.title || '未命名产品' });
    writeAudit(db, { userId: auth.user.id, action: 'task.created', entity: 'task', entityId: task.id, ip: requestIp(req) });
    return json(res, 201, { task });
  }
  if (path === '/api/tasks' && method === 'GET') {
    const user = requireUser(auth);
    return json(res, 200, { tasks: listTasks(db, { workspaceId: user.workspaceId }) });
  }

  const taskMatch = /^\/api\/tasks\/([a-f0-9-]+)(?:\/(.*))?$/.exec(path);
  if (taskMatch) {
    const user = requireUser(auth);
    const taskId = taskMatch[1];
    const action = taskMatch[2] || '';
    if (!action && method === 'GET') return json(res, 200, { task: getTask(db, taskId, user.workspaceId) });
    if (method !== 'GET' && method !== 'POST' && method !== 'PATCH') throw new HttpError(405, 'method_not_allowed', '不支持的方法');
    if (method !== 'GET') { assertSameOrigin(req); assertCsrf(req, auth); }
    let task;
    if (action === 'white' && method === 'POST') task = startWhiteGeneration(db, taskId);
    else if (action === 'white/accept' && method === 'POST') task = acceptWhite(db, taskId, { dataDir: config.dataDir });
    else if (/^views\/\d+\/regenerate$/.test(action) && method === 'POST') task = startViewRegeneration(db, taskId, Number(action.split('/')[1]));
    else if (action === 'info' && method === 'PATCH') task = setTaskInfo(db, taskId, (await readJson(req)).info || {});
    else if (action === 'draft' && method === 'POST') task = generateDraft(db, taskId);
    else if (action === 'style' && method === 'PATCH') task = setTaskStyle(db, taskId, (await readJson(req)).style || {});
    else if (action === 'storyboard' && method === 'POST') task = generateStoryboard(db, taskId, { dataDir: config.dataDir });
    else if (/^shots\/\d+$/.test(action) && method === 'PATCH') task = updateShot(db, taskId, Number(action.split('/')[1]), (await readJson(req)).subtitle);
    else if (action === 'render' && method === 'POST') task = startRender(db, taskId);
    else throw new HttpError(404, 'not_found', '接口不存在');
    return json(res, 200, { task });
  }

  if (path === '/api/admin/dashboard' && method === 'GET') {
    if (!auth) throw new AuthError('unauthorized', '请先登录', 401);
    return json(res, 200, { ...adminDashboard(db), user: auth.user, workflowVersion: currentWorkflow(db)?.version || null });
  }
  if (path === '/api/admin/tasks' && method === 'GET') {
    if (!auth) throw new AuthError('unauthorized', '请先登录', 401);
    return json(res, 200, { tasks: listTasks(db, { workspaceId: auth.user.workspaceId, limit: url.searchParams.get('limit') || 100 }), summary: taskSummary(db) });
  }
  const adminTaskMatch = /^\/api\/admin\/tasks\/([a-f0-9-]+)$/.exec(path);
  if (adminTaskMatch && method === 'GET') {
    if (!auth) throw new AuthError('unauthorized', '请先登录', 401);
    return json(res, 200, { task: getTask(db, adminTaskMatch[1], auth.user.workspaceId) });
  }

  if (path === '/api/admin/providers' && method === 'GET') {
    requireRole(requireUser(auth) && auth.user, ['owner']);
    return json(res, 200, { providers: listProviders(db) });
  }
  if (path === '/api/admin/providers' && method === 'POST') {
    requireRole(auth?.user, ['owner']); assertSameOrigin(req); assertCsrf(req, auth);
    const body = await readJson(req);
    const provider = createProvider(db, { key, name: body.name, baseUrl: body.baseUrl, model: body.model, apiKey: body.apiKey, priority: body.priority, capability: body.capability });
    writeAudit(db, { userId: auth.user.id, action: 'provider.created', entity: 'provider', entityId: provider.id, detail: { name: provider.name, model: provider.model }, ip: requestIp(req) });
    return json(res, 201, { provider });
  }
  const providerMatch = /^\/api\/admin\/providers\/([a-f0-9-]+)(?:\/(test))?$/.exec(path);
  if (providerMatch) {
    requireRole(auth?.user, ['owner']);
    const row = db.prepare('SELECT * FROM provider_routes WHERE id = ?').get(providerMatch[1]);
    if (!row) throw new HttpError(404, 'not_found', '线路不存在');
    if (providerMatch[2] === 'test' && method === 'POST') {
      assertSameOrigin(req); assertCsrf(req, auth);
      try {
        const result = await testProvider(row, key);
        db.prepare("UPDATE provider_routes SET status = 'healthy', last_ok_at = ?, last_error = NULL, failures = 0, updated_at = ? WHERE id = ?").run(Date.now(), Date.now(), row.id);
        return json(res, 200, result);
      } catch (error) {
        db.prepare("UPDATE provider_routes SET status = 'degraded', failures = failures + 1, last_error = ?, updated_at = ? WHERE id = ?").run(String(error.message).slice(0, 240), Date.now(), row.id);
        throw new HttpError(502, 'provider_test_failed', String(error.message));
      }
    }
    if (method === 'PATCH') {
      assertSameOrigin(req); assertCsrf(req, auth);
      const body = await readJson(req);
      const provider = updateProvider(db, { key, id: row.id, ...body });
      writeAudit(db, { userId: auth.user.id, action: 'provider.updated', entity: 'provider', entityId: provider.id, ip: requestIp(req) });
      return json(res, 200, { provider });
    }
    if (method === 'DELETE') {
      assertSameOrigin(req); assertCsrf(req, auth);
      deleteProvider(db, row.id);
      writeAudit(db, { userId: auth.user.id, action: 'provider.deleted', entity: 'provider', entityId: row.id, ip: requestIp(req) });
      return json(res, 200, { ok: true });
    }
  }

  if (path === '/api/admin/prompts' && method === 'GET') {
    requireRole(auth?.user, ['owner']);
    return json(res, 200, { prompts: listPrompts(db) });
  }
  const promptDraftMatch = /^\/api\/admin\/prompts\/([a-z0-9_-]+)\/draft$/.exec(path);
  if (promptDraftMatch && method === 'POST') {
    requireRole(auth?.user, ['owner']); assertSameOrigin(req); assertCsrf(req, auth);
    const body = await readJson(req);
    const version = savePromptDraft(db, promptDraftMatch[1], body.content, auth.user.id, body.note || '');
    writeAudit(db, { userId: auth.user.id, action: 'prompt.draft_saved', entity: 'prompt', entityId: promptDraftMatch[1], detail: { version: version.version }, ip: requestIp(req) });
    return json(res, 201, { version });
  }
  const promptVersionMatch = /^\/api\/admin\/prompt-versions\/([a-f0-9-]+)\/(publish|rollback|preview)$/.exec(path);
  if (promptVersionMatch) {
    requireRole(auth?.user, ['owner']); assertSameOrigin(req); assertCsrf(req, auth);
    const version = getPromptVersion(db, promptVersionMatch[1]);
    if (!version) throw new HttpError(404, 'not_found', '提示词版本不存在');
    if (promptVersionMatch[2] === 'preview') {
      const body = await readJson(req);
      return json(res, 200, { preview: renderPreview(version.content, body.variables || {}), content: version.content });
    }
    const body = await readJson(req);
    if (!body.confirm) throw new HttpError(400, 'confirmation_required', '发布或回滚需要显式确认');
    if (promptVersionMatch[2] === 'publish') {
      const published = publishPromptVersion(db, version.id, auth.user.id);
      writeAudit(db, { userId: auth.user.id, action: 'prompt.published', entity: 'prompt_version', entityId: version.id, detail: { version: version.version, reviewed: true }, ip: requestIp(req) });
      return json(res, 200, { version: published });
    }
    const draft = rollbackPrompt(db, version.id, auth.user.id);
    writeAudit(db, { userId: auth.user.id, action: 'prompt.rollback_draft', entity: 'prompt_version', entityId: draft.id, detail: { fromVersion: version.version }, ip: requestIp(req) });
    return json(res, 200, { version: draft });
  }

  if (path === '/api/admin/workflows' && method === 'GET') {
    requireRole(auth?.user, ['owner']);
    return json(res, 200, { versions: listWorkflowVersions(db), current: currentWorkflow(db) });
  }
  if (path === '/api/admin/workflows' && method === 'POST') {
    requireRole(auth?.user, ['owner']); assertSameOrigin(req); assertCsrf(req, auth);
    const body = await readJson(req);
    const version = saveWorkflowDraft(db, auth.user.id, body.nodes, body.note || '');
    writeAudit(db, { userId: auth.user.id, action: 'workflow.draft_saved', entity: 'workflow_version', entityId: version.id, ip: requestIp(req) });
    return json(res, 201, { version });
  }
  const workflowPublishMatch = /^\/api\/admin\/workflows\/([a-f0-9-]+)\/publish$/.exec(path);
  if (workflowPublishMatch && method === 'POST') {
    requireRole(auth?.user, ['owner']); assertSameOrigin(req); assertCsrf(req, auth);
    const body = await readJson(req);
    if (!body.confirm) throw new HttpError(400, 'confirmation_required', '发布工作流需要显式确认');
    const version = publishWorkflowVersion(db, workflowPublishMatch[1], auth.user.id);
    writeAudit(db, { userId: auth.user.id, action: 'workflow.published', entity: 'workflow_version', entityId: workflowPublishMatch[1], ip: requestIp(req) });
    return json(res, 200, { version });
  }

  if (path === '/api/admin/alerts' && method === 'GET') {
    requireUser(auth);
    return json(res, 200, { alerts: listAlerts(db, 100) });
  }
  const alertResolveMatch = /^\/api\/admin\/alerts\/([a-f0-9-]+)\/resolve$/.exec(path);
  if (alertResolveMatch && method === 'POST') {
    requireRole(auth?.user, ['owner']); assertSameOrigin(req); assertCsrf(req, auth);
    return json(res, 200, { alert: resolveAlert(db, alertResolveMatch[1]) });
  }

  if (path === '/api/admin/notifications' && method === 'GET') {
    requireRole(auth?.user, ['owner']);
    const row = db.prepare("SELECT id, type, enabled, updated_at FROM notification_channels WHERE type = 'feishu' LIMIT 1").get();
    return json(res, 200, { channel: row ? { ...row, configured: true } : { configured: false, type: 'feishu', enabled: false } });
  }
  if (path === '/api/admin/notifications' && method === 'PUT') {
    requireRole(auth?.user, ['owner']); assertSameOrigin(req); assertCsrf(req, auth);
    const body = await readJson(req);
    if (body.webhook && !/^https:\/\/open\.feishu\.cn\/open-apis\/bot\/v2\/hook\//.test(body.webhook)) throw new HttpError(400, 'invalid_webhook', '请输入有效的飞书机器人 Webhook');
    const channel = saveNotificationChannel(db, { key, webhook: body.webhook, enabled: body.enabled !== false });
    writeAudit(db, { userId: auth.user.id, action: 'notification.updated', entity: 'notification_channel', entityId: channel.id, ip: requestIp(req) });
    return json(res, 200, { channel });
  }
  if (path === '/api/admin/notifications/test' && method === 'POST') {
    requireRole(auth?.user, ['owner']); assertSameOrigin(req); assertCsrf(req, auth);
    const result = await sendFeishu(db, key, 'SHOTONE 管理后台测试消息：告警通道已连通。');
    return json(res, result.sent ? 200 : 502, result);
  }

  if (path === '/api/admin/backups' && method === 'GET') {
    requireRole(auth?.user, ['owner']);
    return json(res, 200, { backups: listBackups(db) });
  }
  if (path === '/api/admin/backups' && method === 'POST') {
    requireRole(auth?.user, ['owner']); assertSameOrigin(req); assertCsrf(req, auth);
    const backup = await createBackup(db, { dataDir: config.dataDir });
    writeAudit(db, { userId: auth.user.id, action: 'backup.created', entity: 'backup', entityId: backup.id, detail: { bytes: backup.bytes }, ip: requestIp(req) });
    return json(res, 201, { backup });
  }
  const backupDownloadMatch = /^\/api\/admin\/backups\/([a-f0-9-]+)\/download$/.exec(path);
  if (backupDownloadMatch && method === 'GET') {
    requireRole(auth?.user, ['owner']);
    const row = db.prepare('SELECT * FROM backups WHERE id = ?').get(backupDownloadMatch[1]);
    if (!row) throw new HttpError(404, 'not_found', '备份不存在');
    await serveFile(res, backupPath(config.dataDir, row.filename), { contentType: 'application/gzip', downloadName: row.filename, inline: false });
    return;
  }

  if (path === '/api/admin/audit' && method === 'GET') {
    requireRole(auth?.user, ['owner']);
    const logs = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200').all();
    return json(res, 200, { logs });
  }

  if (path === '/api/admin/users' && method === 'GET') {
    requireRole(auth?.user, ['owner']);
    const users = db.prepare('SELECT id, email, role, totp_enabled, disabled, last_login_at, created_at FROM users ORDER BY created_at').all();
    return json(res, 200, { users });
  }
  if (path === '/api/admin/users' && method === 'POST') {
    requireRole(auth?.user, ['owner']); assertSameOrigin(req); assertCsrf(req, auth);
    const body = await readJson(req);
    const created = createUser(db, { email: body.email, password: body.password, role: 'operator', key, createdBy: auth.user.id });
    db.prepare('UPDATE users SET totp_enabled = 1 WHERE id = ?').run(created.user.id);
    writeAudit(db, { userId: auth.user.id, action: 'user.created', entity: 'user', entityId: created.user.id, detail: { role: 'operator' }, ip: requestIp(req) });
    return json(res, 201, created);
  }
  const resetTotpMatch = /^\/api\/admin\/users\/([a-f0-9-]+)\/reset-totp$/.exec(path);
  if (resetTotpMatch && method === 'POST') {
    requireRole(auth?.user, ['owner']); assertSameOrigin(req); assertCsrf(req, auth);
    const result = resetTotp(db, { userId: resetTotpMatch[1], key });
    db.prepare('UPDATE users SET totp_enabled = 1 WHERE id = ?').run(resetTotpMatch[1]);
    writeAudit(db, { userId: auth.user.id, action: 'user.totp_reset', entity: 'user', entityId: resetTotpMatch[1], ip: requestIp(req) });
    return json(res, 200, result);
  }

  if (path === '/api/admin/settings' && method === 'GET') {
    requireRole(auth?.user, ['owner']);
    return json(res, 200, { settings: db.prepare('SELECT * FROM settings ORDER BY key').all().map((row) => ({ key: row.key, value: parseJson(row.value_json, null), updatedAt: row.updated_at })) });
  }
  if (path === '/api/admin/settings' && method === 'PATCH') {
    requireRole(auth?.user, ['owner']); assertSameOrigin(req); assertCsrf(req, auth);
    const body = await readJson(req);
    if (body.settings && typeof body.settings === 'object') {
      for (const [key, value] of Object.entries(body.settings)) {
        if (['retention_days', 'backup_hour', 'alert_cooldown_minutes', 'provider_retry_delays_seconds', 'provider_probe_minutes'].includes(key)) setSetting(db, key, value);
      }
    }
    writeAudit(db, { userId: auth.user.id, action: 'settings.updated', entity: 'settings', ip: requestIp(req) });
    return json(res, 200, { ok: true });
  }

  throw new HttpError(404, 'not_found', '接口不存在');
}

export function createApp(options = {}) {
  const production = options.production ?? process.env.NODE_ENV === 'production';
  const configuredDemoToken = options.demoAccessToken ?? process.env.SHOTONE_DEMO_ACCESS_TOKEN ?? '';
  const config = {
    dataDir: options.dataDir || process.env.SHOTONE_DATA_DIR || join(shotoneRoot, 'data'),
    port: Number(options.port || process.env.PORT || 4180),
    secureCookie: options.secureCookie ?? production,
    production,
    demoAccessToken: production ? '' : configuredDemoToken
  };
  if (production && configuredDemoToken) console.warn('[shotone] demo access is disabled in production');
  mkdirSync(config.dataDir, { recursive: true });
  const db = options.db || createDatabase(options.dbPath || join(config.dataDir, 'shotone.sqlite'));
  const key = options.key || loadMasterKey(config.dataDir);
  seedOperations(db);
  const ctx = { db, key, config };
  let workerBusy = false;
  let lastCleanup = 0;
  let lastBackupCheck = 0;

  const server = http.createServer(async (req, res) => {
    try {
      securityHeaders(res);
      if (!req.url || req.method === 'OPTIONS') {
        res.writeHead(204, { allow: 'GET, POST, PATCH, PUT, DELETE' });
        return res.end();
      }
      const url = new URL(req.url, 'http://local');
      const path = url.pathname;
      if (path.startsWith('/api/')) return await handleApi(req, res, ctx, path);
      if ((path === '/demo/admin' || path === '/demo/app') && req.method === 'GET') {
        if (!config.demoAccessToken || !loopback(req) || !constantTimeEqual(url.searchParams.get('token') || '', config.demoAccessToken)) {
          throw new HttpError(403, 'demo_disabled', '演示入口不可用');
        }
        const owner = db.prepare("SELECT id FROM users WHERE role = 'owner' AND disabled = 0 ORDER BY created_at LIMIT 1").get();
        if (!owner) throw new HttpError(409, 'demo_uninitialized', '演示数据尚未初始化');
        const session = createSessionForUser(db, owner.id, { ip: requestIp(req), userAgent: 'local-demo-link' });
        res.setHeader('set-cookie', sessionCookie(session.token, config.secureCookie));
        res.writeHead(302, { location: path === '/demo/admin' ? '/admin' : '/', 'cache-control': 'no-store' });
        return res.end();
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'method_not_allowed', '不支持的方法');
      const demoHtmlFile = path === '/' || path === '/index.html'
        ? join(shotoneRoot, 'index.html')
        : path === '/admin' || path === '/admin/'
          ? join(shotoneRoot, 'admin', 'index.html')
          : null;
      if (demoHtmlFile && config.demoAccessToken && loopback(req)) {
        const html = readFileSync(demoHtmlFile, 'utf8')
          .replace('<meta charset="UTF-8">', '<meta charset="UTF-8">\n  <meta name="shotone-demo" content="1">');
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        return res.end(html);
      }
      const file = allowedStatic(path);
      if (!file) throw new HttpError(404, 'not_found', '页面不存在');
      const type = file.endsWith('.js') ? 'text/javascript; charset=utf-8'
        : file.endsWith('.css') ? 'text/css; charset=utf-8'
          : file.endsWith('.svg') ? 'image/svg+xml'
            : 'text/html; charset=utf-8';
      await serveFile(res, file, { contentType: type });
    } catch (error) {
      if (res.headersSent) return res.end();
      const status = error.status || (error instanceof AuthError ? error.status : 500);
      const code = error.code || 'internal_error';
      if (status >= 500) console.error('[shotone]', code, error.message);
      securityHeaders(res);
      sendJson(res, status, { error: code, message: status >= 500 ? '服务器暂时无法处理请求' : error.message });
    }
  });

  const worker = async () => {
    if (workerBusy) return;
    workerBusy = true;
    try {
      await processDueJobs(db, { dataDir: config.dataDir, key, limit: 4 });
      advanceRenders(db, { dataDir: config.dataDir });
    } catch (error) {
      console.error('[shotone-worker]', error.message);
    } finally {
      workerBusy = false;
    }
  };
  const interval = setInterval(worker, 500);
  interval.unref?.();

  const maintenance = async () => {
    const now = Date.now();
    if (now - lastCleanup > 60 * 60 * 1000) {
      lastCleanup = now;
      cleanupExpiredAssets(db, config.dataDir);
      db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
    }
    if (now - lastBackupCheck > 15 * 60 * 1000) {
      lastBackupCheck = now;
      const latest = db.prepare("SELECT created_at FROM backups WHERE status = 'completed' ORDER BY created_at DESC LIMIT 1").get();
      const lastDay = latest ? new Date(latest.created_at).toISOString().slice(0, 10) : null;
      const today = new Date(now).toISOString().slice(0, 10);
      const hour = Number(getSetting(db, 'backup_hour', 3));
      if (lastDay !== today && new Date(now).getHours() >= hour) {
        try {
          await createBackup(db, { dataDir: config.dataDir });
        } catch (error) {
          const alert = raiseAlert(db, { type: 'backup_failed', severity: 'critical', title: '每日备份失败', detail: error.message });
          if (alert.created) await sendFeishu(db, key, `SHOTONE 告警：每日备份失败\n${error.message}`);
        }
      }
    }
    const degraded = db.prepare("SELECT * FROM provider_routes WHERE enabled = 1 AND status = 'degraded'").all();
    for (const route of degraded) {
      const alert = raiseAlert(db, { type: 'provider_degraded', severity: 'warning', title: `线路降级：${route.name}`, detail: route.last_error || '线路连续失败，已降级', fingerprint: `provider:${route.id}` });
      if (alert.created) await sendFeishu(db, key, `SHOTONE 告警：线路 ${route.name} 已降级\n${route.last_error || ''}`);
    }
  };
  const maintenanceInterval = setInterval(() => maintenance().catch((error) => console.error('[shotone-maintenance]', error.message)), 15 * 60 * 1000);
  maintenanceInterval.unref?.();

  return {
    server,
    db,
    key,
    config,
    async listen(port = config.port, host = '127.0.0.1') {
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => resolve());
      });
      return server.address();
    },
    async close() {
      clearInterval(interval);
      clearInterval(maintenanceInterval);
      await new Promise((resolve) => server.close(resolve));
      db.close();
    }
  };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const app = createApp();
  const address = await app.listen(app.config.port, process.env.HOST || '127.0.0.1');
  console.log(`SHOTONE backend running at http://127.0.0.1:${address.port}`);
  console.log(`Admin: http://127.0.0.1:${address.port}/admin`);
  const shutdown = async () => {
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

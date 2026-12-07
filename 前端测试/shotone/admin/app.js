const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (value) => value ? new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value)) : '—';
const fmtBytes = (bytes) => bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(0, Math.round(bytes / 1024))} KB`;

const state = { csrf: null, user: null, tab: 'overview', cache: {} };
const TABS = {
  overview: { title: '运行概览', kicker: 'OVERVIEW', roles: ['owner', 'operator'] },
  tasks: { title: '任务记录', kicker: 'TASKS', roles: ['owner', 'operator'] },
  providers: { title: '线路与密钥', kicker: 'PROVIDERS', roles: ['owner'] },
  prompts: { title: '系统提示词', kicker: 'PROMPTS', roles: ['owner'] },
  workflows: { title: '工作流版本', kicker: 'WORKFLOWS', roles: ['owner'] },
  alerts: { title: '告警与通知', kicker: 'ALERTS', roles: ['owner', 'operator'] },
  backups: { title: '备份与恢复', kicker: 'BACKUPS', roles: ['owner'] },
  users: { title: '账户与权限', kicker: 'USERS', roles: ['owner'] },
  audit: { title: '审计日志', kicker: 'AUDIT', roles: ['owner'] },
  settings: { title: '系统设置', kicker: 'SETTINGS', roles: ['owner'] }
};

let toastTimer;
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3000);
}

async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (options.method && options.method !== 'GET' && options.method !== 'HEAD' && state.csrf) headers['x-csrf-token'] = state.csrf;
  const response = await fetch(path, { credentials: 'same-origin', ...options, headers, body: options.body !== undefined ? JSON.stringify(options.body) : undefined });
  let payload = null;
  try { payload = await response.json(); } catch {}
  if (response.status === 401 && !path.endsWith('/login')) {
    state.user = null;
    showAuth('login');
  }
  if (!response.ok) {
    const error = new Error(payload?.message || `请求失败（${response.status}）`);
    error.code = payload?.error;
    throw error;
  }
  return payload;
}

function showAuth(mode) {
  $('#admin-view').hidden = true;
  $('#auth-view').hidden = false;
  for (const id of ['auth-loading', 'auth-login', 'auth-setup', 'auth-confirm']) $(`#${id}`).hidden = id !== `auth-${mode}`;
  requestAnimationFrame(() => {
    const target = mode === 'setup' ? $('#setup-email') : mode === 'confirm' ? $('#confirm-code') : $('#login-email');
    target?.focus();
  });
}

function showAdmin(user) {
  state.user = user;
  $('#auth-view').hidden = true;
  $('#admin-view').hidden = false;
  $('#user-label').textContent = `${user.email} · ${user.role === 'owner' ? '所有者' : '运营者'}`;
  buildTabs();
  showTab(state.tab);
}

function buildTabs() {
  const allowed = Object.entries(TABS).filter(([, tab]) => tab.roles.includes(state.user.role));
  $('#admin-tabs').innerHTML = allowed.map(([key, tab]) => `<button class="tab-button" type="button" data-tab="${key}" aria-current="${key === state.tab ? 'page' : 'false'}">${esc(tab.title)}</button>`).join('');
}

function showTab(tab) {
  if (!TABS[tab]?.roles.includes(state.user.role)) tab = 'overview';
  state.tab = tab;
  $('#page-kicker').textContent = TABS[tab].kicker;
  $('#page-title').textContent = TABS[tab].title;
  $$('.tab-button').forEach((button) => button.setAttribute('aria-current', button.dataset.tab === tab ? 'page' : 'false'));
  renderTab(tab).catch((error) => { $('#admin-content').innerHTML = `<div class="card"><h2>加载失败</h2><p class="muted">${esc(error.message)}</p></div>`; });
}

function loading() {
  $('#admin-content').innerHTML = '<div class="card"><div class="skeleton line"></div><div class="skeleton line short"></div><div class="skeleton line"></div></div>';
}

async function renderTab(tab) {
  loading();
  if (tab === 'overview') return renderOverview();
  if (tab === 'tasks') return renderTasks();
  if (tab === 'providers') return renderProviders();
  if (tab === 'prompts') return renderPrompts();
  if (tab === 'workflows') return renderWorkflows();
  if (tab === 'alerts') return renderAlerts();
  if (tab === 'backups') return renderBackups();
  if (tab === 'users') return renderUsers();
  if (tab === 'audit') return renderAudit();
  if (tab === 'settings') return renderSettings();
}

function metric(value, label, note = '') {
  return `<div class="card"><div class="metric-value">${esc(value)}</div><div class="metric-label">${esc(label)}</div>${note ? `<div class="metric-note">${esc(note)}</div>` : ''}</div>`;
}

async function renderOverview() {
  const data = await api('/api/admin/dashboard');
  state.cache.dashboard = data;
  const providers = data.providers.length
    ? data.providers.map((p) => `<div class="row"><div class="row-main"><strong>${esc(p.name)} · ${esc(p.model)}</strong><small>${p.enabled ? '启用' : '停用'} · ${esc(p.status)} · Key ••••${esc(p.keyLast4 || '')}</small></div><span class="badge ${p.status === 'healthy' ? 'ok' : p.status === 'degraded' ? 'danger' : ''}">${esc(p.status)}</span></div>`).join('')
    : '<p class="muted">尚未配置真实线路，当前使用模拟生成。</p>';
  const alerts = data.alerts.length
    ? data.alerts.slice(0, 4).map((a) => `<div class="alert ${esc(a.severity)}"><strong>${esc(a.title)}</strong><small>${esc(a.detail || '')} · ${fmtDate(a.created_at)}</small></div>`).join('')
    : '<p class="muted">没有未处理告警。</p>';
  $('#admin-content').innerHTML = `
    <div class="grid-4">
      ${metric(data.tasks.total, '累计任务')}
      ${metric(data.tasks.successRate + '%', '完成率', `${data.tasks.completed} 个已完成`)}
      ${metric(data.tasks.running, '正在生成', `${data.tasks.failed} 个异常`)}
      ${metric(fmtBytes(data.storage.bytes), '素材占用', `${data.storage.count} 个文件`)}
    </div>
    <div class="grid-2">
      <section class="card"><div class="section-title"><h2>线路健康</h2><a class="button ghost small" href="#providers" data-tab-link="providers">管理</a></div>${providers}</section>
      <section class="card"><div class="section-title"><h2>最新告警</h2><a class="button ghost small" href="#alerts" data-tab-link="alerts">查看全部</a></div>${alerts}</section>
    </div>
    <div class="grid-3">
      ${metric(data.promptDrafts, '待审提示词', '草稿版本')}
      ${metric(data.backupCount, '可用备份', '最近 7 份自动保留')}
      ${metric(data.auditCount, '审计记录', '后台操作累计')}
    </div>`;
}

async function renderTasks() {
  const data = await api('/api/admin/tasks?limit=100');
  const rows = data.tasks.map((task) => `<tr><td>${esc(task.id.slice(0, 8))}</td><td>${esc(task.title)}</td><td><span class="badge">${esc(task.status)}</span></td><td>${task.step}/9</td><td>${task.generationMode === 'live' ? '真实' : '模拟'}</td><td>${fmtDate(task.createdAt)}</td><td><button class="button ghost small" type="button" data-task="${esc(task.id)}">详情</button></td></tr>`).join('');
  $('#admin-content').innerHTML = `<div class="card"><div class="section-title"><h2>最近任务</h2><span class="badge">${data.tasks.length} 条</span></div><div class="table-wrap"><table><thead><tr><th>ID</th><th>产品</th><th>状态</th><th>步骤</th><th>模式</th><th>创建时间</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="7">暂无任务</td></tr>'}</tbody></table></div></div>`;
}

async function renderProviders() {
  const data = await api('/api/admin/providers');
  const list = data.providers.map((p) => `<div class="row"><div class="row-main"><strong>${esc(p.name)} · ${esc(p.model)}</strong><small>${esc(p.baseUrl)} · Key ••••${esc(p.keyLast4 || '')} · 优先级 ${p.priority} · ${esc(p.status)}</small>${p.lastError ? `<small style="color:var(--danger)">${esc(p.lastError)}</small>` : ''}</div><div class="actions"><button class="button secondary small" data-action="test-provider" data-id="${p.id}">测试</button><button class="button ghost small" data-action="toggle-provider" data-id="${p.id}" data-enabled="${p.enabled}">${p.enabled ? '停用' : '启用'}</button><button class="button danger small" data-action="delete-provider" data-id="${p.id}">删除</button></div></div>`).join('');
  $('#admin-content').innerHTML = `
    <div class="card"><h2>新增文本线路</h2><p class="muted">兼容 OpenAI Chat Completions 的服务；Key 加密后入库，仅展示尾号。</p>
      <form id="provider-form" class="form-grid" autocomplete="off" style="margin-top:14px">
        <div class="field"><label class="field-label" for="p-name">线路名称</label><input class="input" id="p-name" required placeholder="主线路"></div>
        <div class="field"><label class="field-label" for="p-base">Base URL</label><input class="input" id="p-base" type="url" required placeholder="https://api.example.com/v1"></div>
        <div class="field"><label class="field-label" for="p-model">模型</label><input class="input" id="p-model" required placeholder="gpt-4.1-mini"></div>
        <div class="field"><label class="field-label" for="p-key">API Key</label><input class="input" id="p-key" type="password" required autocomplete="new-password" placeholder="只在提交时发送"></div>
        <div class="field"><label class="field-label" for="p-priority">优先级</label><input class="input" id="p-priority" type="text" inputmode="numeric" value="10"></div>
        <div class="field span-2"><button class="button primary" type="submit">保存线路</button></div>
      </form>
    </div>
    <div class="card"><div class="section-title"><h2>线路列表</h2><span class="badge">${data.providers.length} 条</span></div>${list || '<p class="muted">尚未配置真实线路，生成会降级为模拟。</p>'}</div>`;
}

async function renderPrompts() {
  const data = await api('/api/admin/prompts');
  const cards = data.prompts.map((prompt) => {
    const content = prompt.currentDraft?.content || prompt.currentPublished?.content || '';
    const versions = prompt.versions.map((v) => `<div class="row"><div class="row-main"><strong>v${v.version} · ${esc(v.status)}</strong><small>${esc(v.note || '')} · ${fmtDate(v.created_at)}</small></div><div class="actions"><button class="button ghost small" data-action="preview-version" data-id="${v.id}">预览</button>${v.status !== 'published' ? `<button class="button secondary small" data-action="publish-version" data-id="${v.id}">发布</button>` : ''}<button class="button ghost small" data-action="rollback-version" data-id="${v.id}">回滚</button></div></div>`).join('');
    return `<section class="card" data-prompt="${esc(prompt.key)}"><div class="section-title"><h2>${esc(prompt.name)}</h2><span class="badge ${prompt.currentPublished ? 'ok' : 'warn'}">${prompt.currentPublished ? `线上 v${prompt.currentPublished.version}` : '尚无线上版本'}</span></div><p class="muted">${esc(prompt.description)}</p><div class="field" style="margin-top:12px"><label class="field-label" for="prompt-${esc(prompt.key)}">草稿内容</label><textarea class="input" id="prompt-${esc(prompt.key)}" rows="12">${esc(content)}</textarea></div><div class="inline-form"><button class="button primary" type="button" data-action="save-prompt" data-key="${esc(prompt.key)}">保存为新草稿</button><span class="tiny">发布需再次确认，运行中任务不受影响。</span></div><div class="list" style="margin-top:12px">${versions}</div></section>`;
  }).join('');
  $('#admin-content').innerHTML = cards;
}

async function renderWorkflows() {
  const data = await api('/api/admin/workflows');
  const current = data.current;
  const versions = data.versions.map((v) => `<div class="row"><div class="row-main"><strong>v${v.version} · ${esc(v.status)}</strong><small>${esc(v.note || '')} · ${v.nodes.length} 个节点 · ${fmtDate(v.created_at)}</small></div><div class="actions">${v.status !== 'published' ? `<button class="button secondary small" data-action="publish-workflow" data-id="${v.id}">发布</button>` : ''}</div></div>`).join('');
  $('#admin-content').innerHTML = `
    <div class="card"><div class="section-title"><h2>当前线上工作流</h2><span class="badge ok">v${current?.version || '—'}</span></div><pre>${esc(JSON.stringify(current?.nodes || [], null, 2))}</pre></div>
    <div class="card"><h2>保存新版本</h2><p class="muted">节点引用提示词 Key。保存后再发布；发布只影响新任务。</p><div class="field" style="margin-top:12px"><textarea class="input mono" id="workflow-nodes" rows="14">${esc(JSON.stringify(current?.nodes || [], null, 2))}</textarea></div><div class="inline-form"><button class="button primary" type="button" data-action="save-workflow">保存草稿</button></div><div class="list" style="margin-top:12px">${versions || '<p class="muted">暂无版本</p>'}</div></div>`;
}

async function renderAlerts() {
  const [data, notification] = await Promise.all([api('/api/admin/alerts'), state.user.role === 'owner' ? api('/api/admin/notifications') : Promise.resolve({ channel: {} })]);
  const alerts = data.alerts.length ? data.alerts.map((a) => `<div class="alert ${esc(a.severity)}"><div class="row"><div class="row-main"><strong>${esc(a.title)}</strong><small>${esc(a.detail || '')} · ${fmtDate(a.created_at)} · ${esc(a.status)}</small></div>${a.status === 'open' && state.user.role === 'owner' ? `<button class="button secondary small" data-action="resolve-alert" data-id="${a.id}">处理</button>` : ''}</div></div>`).join('') : '<p class="muted">当前没有告警。</p>';
  const notify = state.user.role === 'owner' ? `<div class="card"><h2>飞书机器人</h2><p class="muted">告警会同时写入站内；配置 Webhook 后可推送到飞书群。</p><form id="feishu-form" class="auth-form"><div class="field"><label class="field-label" for="feishu-webhook">Webhook URL</label><input class="input" id="feishu-webhook" type="url" placeholder="${notification.channel.configured ? '已配置，留空不修改' : 'https://open.feishu.cn/open-apis/bot/v2/hook/...'}"></div><div class="actions"><button class="button primary" type="submit">保存</button><button class="button secondary" type="button" data-action="test-feishu">发送测试</button></div></form></div>` : '';
  $('#admin-content').innerHTML = `<div class="grid-2"><section class="card"><h2>告警记录</h2><div class="list">${alerts}</div></section>${notify}</div>`;
}

async function renderBackups() {
  const data = await api('/api/admin/backups');
  const rows = data.backups.map((b) => `<div class="row"><div class="row-main"><strong>${esc(b.filename)}</strong><small>${fmtBytes(b.bytes)} · ${fmtDate(b.created_at)} · ${esc(b.status)}</small></div><div class="actions"><a class="button secondary small" href="/api/admin/backups/${b.id}/download">下载</a></div></div>`).join('');
  $('#admin-content').innerHTML = `<div class="card"><div class="section-title"><h2>备份</h2><button class="button primary small" data-action="create-backup">立即备份</button></div><p class="muted">每日自动备份，保留最近 7 份。数据库和素材会打包；主密钥不包含在备份中。</p><div class="list">${rows || '<p class="muted">尚无备份。</p>'}</div></div>`;
}

async function renderUsers() {
  const data = await api('/api/admin/users');
  const rows = data.users.map((u) => `<div class="row"><div class="row-main"><strong>${esc(u.email)}</strong><small>${u.role} · ${u.totp_enabled ? '已启用 2FA' : '待绑定 2FA'} · 最近登录 ${fmtDate(u.last_login_at)}</small></div><div class="actions"><button class="button ghost small" data-action="reset-totp" data-id="${u.id}">重置 2FA</button></div></div>`).join('');
  $('#admin-content').innerHTML = `<div class="grid-2"><section class="card"><h2>新增运营者</h2><p class="muted">创建后会把动态验证码密钥展示一次，请通过安全方式转交。</p><form id="operator-form" class="auth-form"><div class="field"><label class="field-label" for="op-email">邮箱</label><input class="input" id="op-email" type="email" required></div><div class="field"><label class="field-label" for="op-password">临时密码</label><input class="input" id="op-password" type="password" minlength="8" required></div><button class="button primary" type="submit">创建运营者</button></form></section><section class="card"><h2>账号列表</h2><div class="list">${rows}</div></section></div>`;
}

async function renderAudit() {
  const data = await api('/api/admin/audit');
  const rows = data.logs.map((l) => `<tr><td>${fmtDate(l.created_at)}</td><td>${esc(l.action)}</td><td>${esc(l.entity || '')}</td><td>${esc(l.entity_id || '')}</td><td>${esc(l.ip || '')}</td></tr>`).join('');
  $('#admin-content').innerHTML = `<div class="card"><h2>审计日志</h2><div class="table-wrap"><table><thead><tr><th>时间</th><th>动作</th><th>对象</th><th>ID</th><th>IP</th></tr></thead><tbody>${rows || '<tr><td colspan="5">暂无日志</td></tr>'}</tbody></table></div></div>`;
}

async function renderSettings() {
  const data = await api('/api/admin/settings');
  const settings = Object.fromEntries(data.settings.map((s) => [s.key, s.value]));
  $('#admin-content').innerHTML = `<div class="card"><h2>数据保留与备份</h2><form id="settings-form" class="form-grid"><div class="field"><label class="field-label" for="retention-days">素材保留天数</label><input class="input" id="retention-days" inputmode="numeric" value="${esc(settings.retention_days ?? 30)}"></div><div class="field"><label class="field-label" for="backup-hour">每日备份小时（0–23）</label><input class="input" id="backup-hour" inputmode="numeric" value="${esc(settings.backup_hour ?? 3)}"></div><div class="field span-2"><button class="button primary" type="submit">保存设置</button></div></form><div class="notice" style="margin-top:14px">素材到期只删除文件，任务记录保留。备份不包含主密钥，恢复时需要原主密钥或重新录入密钥。</div></div>`;
}

function openModal(title, html) {
  $('#modal-title').textContent = title;
  $('#modal-body').innerHTML = html;
  $('#modal-backdrop').hidden = false;
  $('#modal').focus();
}

function closeModal() { $('#modal-backdrop').hidden = true; }

async function login(event) {
  event.preventDefault();
  $('#login-error').textContent = '';
  $('#login-submit').disabled = true;
  try {
    const result = await api('/api/auth/login', {
      method: 'POST',
      body: {
        email: $('#login-email').value.trim(),
        password: $('#login-password').value,
        code: $('#login-code').value.trim()
      }
    });
    state.csrf = result.csrf;
    showAdmin(result.user);
    toast('登录成功');
  } catch (error) {
    $('#login-error').textContent = error.message;
  } finally {
    $('#login-submit').disabled = false;
  }
}

async function setup(event) {
  event.preventDefault();
  $('#setup-error').textContent = '';
  $('#setup-submit').disabled = true;
  try {
    const result = await api('/api/setup/owner', { method: 'POST', body: { email: $('#setup-email').value.trim(), password: $('#setup-password').value } });
    state.setupUserId = result.user.id;
    $('#setup-secret').textContent = result.secret;
    $('#setup-uri').textContent = result.otpauth;
    $('#setup-recovery').textContent = result.recoveryCodes.join('  ');
    showAuth('confirm');
  } catch (error) {
    $('#setup-error').textContent = error.message;
  } finally {
    $('#setup-submit').disabled = false;
  }
}

async function confirmSetup(event) {
  event.preventDefault();
  $('#confirm-error').textContent = '';
  try {
    await api('/api/setup/confirm', { method: 'POST', body: { userId: state.setupUserId, code: $('#confirm-code').value.trim() } });
    toast('绑定完成，请登录');
    showAuth('login');
    $('#login-email').value = $('#setup-email').value;
    $('#login-password').focus();
  } catch (error) {
    $('#confirm-error').textContent = error.message;
  }
}

async function boot() {
  const demoEnabled = document.querySelector('meta[name="shotone-demo"]')?.content === '1';
  $('#demo-access').hidden = !demoEnabled;
  let settled = false;
  const guard = setTimeout(() => {
    if (settled) return;
    showAuth('login');
    $('#login-error').textContent = '后台响应较慢。本机演示模式可直接使用下方按钮进入。';
  }, 4000);
  try {
    const session = await api('/api/auth/session').catch((error) => { if (error.code === 'unauthorized') return null; throw error; });
    if (session) {
      settled = true;
      state.csrf = session.csrf;
      showAdmin(session.user);
      return;
    }
    const status = await api('/api/setup/status');
    if (status.demoAvailable) $('#demo-access').hidden = false;
    showAuth(status.needsOwner ? 'setup' : 'login');
  } catch (error) {
    showAuth('login');
    $('#login-error').textContent = error.message;
  } finally {
    settled = true;
    clearTimeout(guard);
  }
}

function bind() {
  document.addEventListener('submit', (event) => {
    if (event.target.id === 'login-form') login(event);
    if (event.target.id === 'setup-form') setup(event);
    if (event.target.id === 'confirm-form') confirmSetup(event);
    if (event.target.id === 'provider-form') saveProvider(event);
    if (event.target.id === 'feishu-form') saveFeishu(event);
    if (event.target.id === 'operator-form') createOperator(event);
    if (event.target.id === 'settings-form') saveSettings(event);
  });
  document.addEventListener('click', async (event) => {
    const tabLink = event.target.closest('[data-tab-link]');
    if (tabLink) { event.preventDefault(); showTab(tabLink.dataset.tabLink); return; }
    const tab = event.target.closest('[data-tab]');
    if (tab) { showTab(tab.dataset.tab); return; }
    const action = event.target.closest('[data-action]');
    if (!action) return;
    const id = action.dataset.id;
    try {
      if (action.dataset.action === 'save-prompt') return savePrompt(action.dataset.key);
      if (action.dataset.action === 'publish-version') { if (confirm('确认发布这个提示词版本？')) { await api(`/api/admin/prompt-versions/${id}/publish`, { method: 'POST', body: { confirm: true } }); toast('已发布'); showTab('prompts'); } return; }
      if (action.dataset.action === 'rollback-version') { if (confirm('基于该版本新建回滚草稿？')) { await api(`/api/admin/prompt-versions/${id}/rollback`, { method: 'POST', body: { confirm: true } }); toast('已生成回滚草稿'); showTab('prompts'); } return; }
      if (action.dataset.action === 'preview-version') return previewPrompt(id);
      if (action.dataset.action === 'save-workflow') return saveWorkflow();
      if (action.dataset.action === 'publish-workflow') { if (confirm('确认发布这个工作流版本？')) { await api(`/api/admin/workflows/${id}/publish`, { method: 'POST', body: { confirm: true } }); toast('工作流已发布'); showTab('workflows'); } return; }
      if (action.dataset.action === 'test-provider') { toast('测试中…'); const result = await api(`/api/admin/providers/${id}/test`, { method: 'POST', body: {} }); toast(`连通，${result.latencyMs}ms`); showTab('providers'); return; }
      if (action.dataset.action === 'toggle-provider') { await api(`/api/admin/providers/${id}`, { method: 'PATCH', body: { enabled: action.dataset.enabled !== 'true' } }); toast('已更新'); showTab('providers'); return; }
      if (action.dataset.action === 'delete-provider') { if (confirm('确认删除这条线路？')) { await api(`/api/admin/providers/${id}`, { method: 'DELETE', body: {} }); toast('已删除'); showTab('providers'); } return; }
      if (action.dataset.action === 'resolve-alert') { await api(`/api/admin/alerts/${id}/resolve`, { method: 'POST', body: {} }); toast('已处理'); showTab('alerts'); return; }
      if (action.dataset.action === 'test-feishu') { const result = await api('/api/admin/notifications/test', { method: 'POST', body: {} }); toast(result.sent ? '测试消息已发送' : '未发送，请检查配置'); return; }
      if (action.dataset.action === 'create-backup') { toast('正在备份…'); await api('/api/admin/backups', { method: 'POST', body: {} }); toast('备份完成'); showTab('backups'); return; }
      if (action.dataset.action === 'reset-totp') { if (confirm('重置后旧动态码将失效，确认？')) { const result = await api(`/api/admin/users/${id}/reset-totp`, { method: 'POST', body: {} }); openModal('新的动态验证码密钥', `<div class="notice">请让用户立即更新验证器。</div><p class="mono break" style="margin-top:12px">${esc(result.secret)}</p><p class="tiny break">${esc(result.otpauth)}</p>`); } return; }
      const taskId = action.closest('[data-task]')?.dataset.task || action.dataset.task;
      if (taskId) return showTask(taskId);
    } catch (error) {
      toast(error.message);
    }
  });
  $('#demo-admin-login').addEventListener('click', async () => {
    const button = $('#demo-admin-login');
    button.disabled = true;
    try {
      const result = await api('/api/auth/demo', { method: 'POST', body: {} });
      state.csrf = result.csrf;
      showAdmin(result.user);
      toast('已进入本机演示后台');
    } catch (error) {
      $('#login-error').textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
  $('#logout-button').addEventListener('click', async () => {
    try { await api('/api/auth/logout', { method: 'POST', body: {} }); } catch {}
    state.user = null; state.csrf = null; showAuth('login');
    $('#demo-access').hidden = document.querySelector('meta[name="shotone-demo"]')?.content !== '1';
  });
  $('#refresh-button').addEventListener('click', () => showTab(state.tab));
  $('#modal-close').addEventListener('click', closeModal);
  $('#modal-backdrop').addEventListener('click', (event) => { if (event.target === $('#modal-backdrop')) closeModal(); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !$('#modal-backdrop').hidden) closeModal(); });
}

async function saveProvider(event) {
  event.preventDefault();
  try {
    await api('/api/admin/providers', { method: 'POST', body: { name: $('#p-name').value.trim(), baseUrl: $('#p-base').value.trim(), model: $('#p-model').value.trim(), apiKey: $('#p-key').value, priority: Number($('#p-priority').value) || 10 } });
    toast('线路已保存');
    showTab('providers');
  } catch (error) { toast(error.message); }
}

async function savePrompt(key) {
  const content = $(`#prompt-${key}`)?.value || '';
  if (!content.trim()) return toast('提示词内容不能为空');
  try {
    await api(`/api/admin/prompts/${key}/draft`, { method: 'POST', body: { content, note: '后台编辑草稿' } });
    toast('草稿已保存');
    showTab('prompts');
  } catch (error) { toast(error.message); }
}

async function previewPrompt(id) {
  try {
    const result = await api(`/api/admin/prompt-versions/${id}/preview`, { method: 'POST', body: { variables: {} } });
    openModal('提示词预览', `<pre>${esc(result.preview)}</pre>`);
  } catch (error) { toast(error.message); }
}

async function saveWorkflow() {
  let nodes;
  try { nodes = JSON.parse($('#workflow-nodes').value); } catch { return toast('工作流 JSON 格式错误'); }
  try {
    await api('/api/admin/workflows', { method: 'POST', body: { nodes, note: '后台编辑草稿' } });
    toast('工作流草稿已保存');
    showTab('workflows');
  } catch (error) { toast(error.message); }
}

async function saveFeishu(event) {
  event.preventDefault();
  try {
    const webhook = $('#feishu-webhook').value.trim();
    await api('/api/admin/notifications', { method: 'PUT', body: { webhook, enabled: true } });
    toast(webhook ? '飞书告警已配置' : '已保留原配置');
  } catch (error) { toast(error.message); }
}

async function createOperator(event) {
  event.preventDefault();
  try {
    const result = await api('/api/admin/users', { method: 'POST', body: { email: $('#op-email').value.trim(), password: $('#op-password').value } });
    openModal('运营者已创建', `<div class="notice">以下动态验证码密钥只显示一次，请通过安全方式转交。</div><p class="mono break" style="margin-top:12px">${esc(result.secret)}</p><p class="tiny break">${esc(result.otpauth)}</p><div class="notice" style="margin-top:12px">恢复码：<br>${esc(result.recoveryCodes.join('  '))}</div>`);
    showTab('users');
  } catch (error) { toast(error.message); }
}

async function saveSettings(event) {
  event.preventDefault();
  try {
    await api('/api/admin/settings', { method: 'PATCH', body: { settings: { retention_days: Number($('#retention-days').value), backup_hour: Number($('#backup-hour').value) } } });
    toast('设置已保存');
  } catch (error) { toast(error.message); }
}

async function showTask(id) {
  try {
    const { task } = await api(`/api/admin/tasks/${id}`);
    openModal(`任务 ${task.id.slice(0, 8)}`, `<div class="notice">${esc(task.title)} · ${esc(task.status)} · ${task.step}/9 · ${esc(task.generationMode)}</div><pre>${esc(JSON.stringify({ quality: task.quality, views: task.views, info: task.info, style: task.style, storyboard: task.storyboard, render: task.render, error: task.error }, null, 2))}</pre>`);
  } catch (error) { toast(error.message); }
}

bind();
boot();

import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';

export class HttpError extends Error {
  constructor(status, code, message, details = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function parseCookies(header = '') {
  const cookies = {};
  for (const part of String(header).split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) cookies[key] = decodeURIComponent(value);
  }
  return cookies;
}

export function securityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
}

export function sendJson(res, status, payload, extraHeaders = {}) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': body.length,
    'cache-control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

export function sendText(res, status, text, contentType = 'text/plain; charset=utf-8') {
  const body = Buffer.from(String(text), 'utf8');
  res.writeHead(status, { 'content-type': contentType, 'content-length': body.length, 'cache-control': 'no-store' });
  res.end(body);
}

export function redirect(res, location, status = 302) {
  res.writeHead(status, { location, 'cache-control': 'no-store' });
  res.end();
}

export async function readBody(req, maxBytes = 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw new HttpError(413, 'body_too_large', '请求内容超过大小限制');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function readJson(req, maxBytes = 512 * 1024) {
  const buffer = await readBody(req, maxBytes);
  if (!buffer.length) return {};
  const contentType = String(req.headers['content-type'] || '');
  if (!contentType.includes('application/json')) throw new HttpError(415, 'unsupported_media_type', '请求必须使用 application/json');
  try { return JSON.parse(buffer.toString('utf8')); } catch { throw new HttpError(400, 'invalid_json', 'JSON 格式不正确'); }
}

export function parseMultipart(buffer, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '');
  if (!match) throw new HttpError(400, 'missing_boundary', '缺少 multipart boundary');
  const boundary = Buffer.from(`--${match[1] || match[2]}`);
  const parts = [];
  let cursor = 0;
  while (cursor < buffer.length) {
    const start = buffer.indexOf(boundary, cursor);
    if (start < 0) break;
    const after = start + boundary.length;
    if (buffer.subarray(after, after + 2).toString() === '--') break;
    const headersStart = after + 2;
    const headersEnd = buffer.indexOf(Buffer.from('\r\n\r\n'), headersStart);
    if (headersEnd < 0) break;
    const next = buffer.indexOf(boundary, headersEnd + 4);
    if (next < 0) break;
    const headerText = buffer.subarray(headersStart, headersEnd).toString('utf8');
    let data = buffer.subarray(headersEnd + 4, next);
    if (data.subarray(-2).toString() === '\r\n') data = data.subarray(0, -2);
    const disposition = /content-disposition:\s*form-data;([^\r\n]+)/i.exec(headerText)?.[1] || '';
    const name = /name="([^"]*)"/i.exec(disposition)?.[1];
    const filename = /filename="([^"]*)"/i.exec(disposition)?.[1];
    const partType = /content-type:\s*([^\r\n]+)/i.exec(headerText)?.[1];
    parts.push({ name, filename, contentType: partType, data });
    cursor = next;
  }
  return parts;
}

export function assertSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return;
  const host = req.headers.host;
  try {
    if (new URL(origin).host !== host) throw new HttpError(403, 'origin_mismatch', '请求来源不匹配');
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(403, 'origin_mismatch', '请求来源不匹配');
  }
}

export async function serveFile(res, path, { contentType = 'application/octet-stream', downloadName = null, cache = 'no-store', inline = true } = {}) {
  const info = await stat(path);
  if (!info.isFile()) throw new HttpError(404, 'not_found', '文件不存在');
  const headers = {
    'content-type': contentType,
    'content-length': info.size,
    'cache-control': cache,
    'x-content-type-options': 'nosniff'
  };
  if (downloadName) headers['content-disposition'] = `${inline ? 'inline' : 'attachment'}; filename="${String(downloadName).replace(/"/g, '')}"`;
  res.writeHead(200, headers);
  await new Promise((resolve, reject) => {
    const stream = createReadStream(path);
    stream.on('error', reject);
    res.on('close', resolve);
    stream.pipe(res);
  });
}

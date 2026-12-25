// API client AF100: GET /gift/, DELETE /gift/{id}/, GET /gift/category/ (+ helper tạo/xóa dữ liệu test của chính suite).
// Trả raw response, KHÔNG expect (Rule 05 - Giai đoạn 3). Đăng nhập tái sử dụng cơ chế AA000 (createApiContext + AA000API).
import { AA000API, createApiContext } from './AA000API.js';
import { env } from '../config/env.js';
import { DbHelper } from '../utils/db.helper.js';
import { findTokenValue, safeJson } from '../utils/helpers.js';
import { tokenKeyPatterns, buildLoginPayload } from './../test-data/apiAa000Data.js';
import { isLifecycleOwned, lifecyclePrefix } from '../test-data/af100Data.js';
import { paths, bearer, buildGiftPayload, payloadFields } from '../test-data/apiAf100Data.js';

export { createApiContext };

/** Đăng nhập Admin (dùng AA000API có giãn cách chống 429) và trả access token (hoặc undefined). */
export const acquireAdminToken = async (context) => {
  const response = await new AA000API(context).login(buildLoginPayload());
  return findTokenValue(await safeJson(response), tokenKeyPatterns.access);
};

/** Đăng nhập tài khoản bất kỳ (Agency / role khác) tại loginPath chỉ định. */
export const acquireTokenFor = async (context, loginPath, identifier, password) => {
  const response = await context.post(loginPath, {
    data: { [payloadFields.identifier]: identifier, [payloadFields.password]: password },
  });
  return findTokenValue(await safeJson(response), tokenKeyPatterns.access);
};

/** Token JWT đã quá hạn: sửa claim `exp` về quá khứ (chữ ký không còn hợp lệ nên BE phải từ chối). */
export const makeExpiredToken = (token) => {
  const [header, payload, signature] = token.split('.');
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  claims.exp = Math.floor(Date.now() / 1000) - 3600;
  return [header, Buffer.from(JSON.stringify(claims)).toString('base64url'), signature].join('.');
};

/** Token bị sửa 1 ký tự cuối của chữ ký. */
export const makeTamperedToken = (token) => {
  const last = token.slice(-1);
  return `${token.slice(0, -1)}${last === 'A' ? 'B' : 'A'}`;
};

export class AF100API {
  constructor(context, token) {
    this.context = context;
    this.token = token;
  }

  authHeaders(token = this.token) {
    return { Authorization: bearer(token), Accept: 'application/json' };
  }

  /** Gọi tuỳ ý: opts.headers thay thế hoàn toàn header mặc định khi opts.rawHeaders = true. */
  request(method, path, { query = '', headers, rawHeaders = false, data, token, ...rest } = {}) {
    const url = query ? `${path}?${query}` : path;
    const merged = rawHeaders ? { ...headers } : { ...this.authHeaders(token), ...headers };
    return this.context.fetch(url, { method, headers: merged, data, failOnStatusCode: false, ...rest });
  }

  list(query = '', opts = {}) {
    return this.request('GET', paths.gifts, { query, ...opts });
  }

  categories(query = '', opts = {}) {
    return this.request('GET', paths.categories, { query, ...opts });
  }

  remove(id, opts = {}) {
    return this.request('DELETE', paths.item(id), opts);
  }

  /** Số bản ghi hiện có (total_count) với query cho trước. */
  async total(query = '') {
    const body = await safeJson(await this.list(query));
    return body?.total_count;
  }

  // ---- Dữ liệu do chính suite tạo (luôn tên duy nhất, luôn dọn dẹp) ----
  createGift(overrides = {}) {
    return this.request('POST', paths.gifts, { data: buildGiftPayload(overrides) });
  }

  patchGift(id, data) {
    return this.request('PATCH', paths.item(id), { data });
  }

  createCategory(name) {
    return this.request('POST', paths.categories, { data: { name } });
  }

  removeCategory(id) {
    return this.request('DELETE', paths.categoryItem(id));
  }

  /** Tìm gift theo tên CHÍNH XÁC (chỉ đọc). */
  async findGiftByName(name) {
    const body = await safeJson(await this.list(`keyword=${encodeURIComponent(name)}&items_per_page=100`));
    return body?.data?.find((g) => g.name === name);
  }

  /** Xóa gift theo id (idempotent: 404/đã xóa -> bỏ qua); không rõ id thì tra theo tên chính xác. Chỉ xóa tên do suite sinh. */
  async deleteOwnedGift(id, name) {
    if (name && !isLifecycleOwned(name)) return;
    let target = id;
    if (target === undefined && name) target = (await this.findGiftByName(name))?.id;
    if (target !== undefined) await this.remove(target).catch(() => {});
  }

  async deleteOwnedCategory(id, name) {
    let target = id;
    if (target === undefined && name) {
      const cats = (await safeJson(await this.categories()))?.data ?? [];
      target = cats.find((c) => c.name === name)?.id;
    }
    if (target !== undefined) await this.removeCategory(target).catch(() => {});
  }

  /** Orphan sweeper: xóa gift/category còn sót do lần chạy bị ngắt trước (tên bắt đầu `QA_` VÀ đúng schema đặt tên của suite). */
  async sweepOrphans() {
    for (let page = 1; page <= 20; page += 1) {
      const body = await safeJson(await this.list(`keyword=${lifecyclePrefix}&items_per_page=100&page=${page}`));
      for (const g of body?.data ?? []) if (isLifecycleOwned(g.name)) await this.remove(g.id).catch(() => {});
      if (!body?.has_more) break;
    }
    const cats = (await safeJson(await this.categories()))?.data ?? [];
    for (const c of cats) if (isLifecycleOwned(c.name)) await this.removeCategory(c.id).catch(() => {});
  }

  logout(token = this.token) {
    return this.request('POST', paths.logout, { token });
  }
}

export const hasCredentials = () => Boolean(env.adminEmail && env.adminPassword);

// ---------------------------------------------------------------------------
// DB read-only (Guardrail 8 / Rule 07): CHỈ cho phép câu lệnh SELECT, transaction read-only do DbHelper bật.
// ---------------------------------------------------------------------------
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
export const quoteIdent = (name) => {
  if (!IDENT.test(name)) throw new Error(`Invalid SQL identifier from env: ${name}`);
  return `"${name}"`;
};

export const dbSelect = async (sql, params = []) => {
  if (!/^\s*select\s/i.test(sql)) throw new Error('Chỉ cho phép SELECT (Guardrail 8)');
  const db = new DbHelper();
  await db.connect();
  try {
    const { rows } = await db.client.query(sql, params);
    return rows;
  } finally {
    await db.close();
  }
};

/** Tracker vòng đời khép kín: ghi nhận (id, name) mọi gift/category test tạo, dọn ngay ở afterEach (idempotent) + afterAll. */
export class LifecycleTracker {
  constructor() {
    this.gifts = new Map(); // id -> name
    this.categories = new Map();
  }

  trackGift(id, name) { this.gifts.set(id, name); }

  trackCategory(id, name) { this.categories.set(id, name); }

  untrackCategory(id) { this.categories.delete(id); }

  async cleanup(api) {
    if (!api) return;
    const gifts = [...this.gifts];
    const categories = [...this.categories];
    this.gifts.clear();
    this.categories.clear();
    for (const [id, name] of gifts) await api.deleteOwnedGift(id, name);
    for (const [id, name] of categories) await api.deleteOwnedCategory(id, name);
  }
}

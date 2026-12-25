// API client AF400 (Gift Category Manager). Chỉ đóng gói request, trả về raw response, KHÔNG expect (Rule 05 - Giai đoạn 3).
// Đăng nhập tái sử dụng cơ chế của AA000 (AA000API + createApiContext). DB chỉ SELECT (Guardrail 8).
import { AA000API, createApiContext } from './AA000API.js';
import { DbHelper } from '../utils/db.helper.js';
import { env } from '../config/env.js';
import { HTTP_METHODS } from '../utils/constants.js';
import { findTokenValue, safeJson } from '../utils/helpers.js';
import { buildLoginPayload, tokenKeyPatterns } from '../test-data/apiAa000Data.js';
import { af400Env, isLifecycleName, LIFECYCLE_PREFIX } from '../test-data/af400Data.js';
import { apiConfig, apiEndpoints } from '../test-data/apiAf400Data.js';

/** Context request KHÔNG gửi HTTP Basic (tránh đè header Authorization: Bearer). */
export const createCategoryApiContext = () => createApiContext({ httpCredentials: undefined });

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

/** Đăng nhập (cùng endpoint AA000) và trả về access token; undefined nếu thất bại. */
export const loginForToken = async (identifier, password, loginPath = env.apiLoginPath) => {
  const context = await createApiContext();
  try {
    const login = new AA000API(context);
    login.path = loginPath;
    const response = await login.login(buildLoginPayload({ email_user_id: identifier, password }));
    if (!response.ok()) return undefined;
    return findTokenValue(await safeJson(response), tokenKeyPatterns.access);
  } finally {
    await context.dispose();
  }
};

export class AF400API {
  /** @param context APIRequestContext  @param token access token admin (mặc định cho mọi request) */
  constructor(context, token) {
    this.context = context;
    this.token = token;
  }

  authHeaders(token = this.token) {
    return token ? bearer(token) : {};
  }

  /** Gửi request tới một path bất kỳ (dùng cho ca 405 / path lạ). */
  send(method, path, { headers, token, ...options } = {}) {
    return this.context.fetch(path, { method, headers: { ...this.authHeaders(token), ...headers }, ...options });
  }

  list(query, options = {}) {
    return this.send(HTTP_METHODS.GET, apiEndpoints.collection(), { params: query, ...options });
  }

  create(body, options = {}) {
    return this.send(HTTP_METHODS.POST, apiEndpoints.collection(), { data: body, ...options });
  }

  detail(id, options = {}) {
    return this.send(HTTP_METHODS.GET, apiEndpoints.item(id), options);
  }

  update(id, body, options = {}) {
    return this.send(HTTP_METHODS.PATCH, apiEndpoints.item(id), { data: body, ...options });
  }

  remove(id, options = {}) {
    return this.send(HTTP_METHODS.DELETE, apiEndpoints.item(id), options);
  }

  sort(id, body, options = {}) {
    return this.send(HTTP_METHODS.PUT, apiEndpoints.sort(id), { data: body, ...options });
  }

  // ---- Helper dữ liệu (không assert) ----

  /** Lấy toàn bộ category (duyệt hết các trang nếu BE phân trang). */
  async fetchAll() {
    const all = [];
    let total;
    for (let page = 1; page <= apiConfig.maxPages; page += 1) {
      const response = await this.list({ items_per_page: apiConfig.maxItemsPerPage, page });
      const body = await safeJson(response);
      if (!response.ok() || !body) break;
      all.push(...body.data);
      total = body.total_count;
      if (!body.has_more) break;
    }
    return { data: all, total };
  }

  async findByName(name) {
    const { data } = await this.fetchAll();
    return data.find((item) => item.name === name);
  }

  /** Tạo category và trả về bản ghi đọc lại từ danh sách (POST chỉ trả MessageResponse). */
  async createAndFind(name) {
    const response = await this.create({ name });
    if (!response.ok()) return undefined;
    return this.findByName(name);
  }

  /**
   * Xóa các category theo tên (chỉ dữ liệu do test tự tạo); trả về số bản ghi đã xóa. Idempotent (đã xóa -> 0).
   * `protectedIds`: id đã tồn tại TRƯỚC khi suite chạy (dữ liệu gốc) - tuyệt đối không xóa dù trùng tên.
   */
  async removeByNames(names, { protectedIds = new Set() } = {}) {
    const wanted = new Set(names);
    if (wanted.size === 0) return 0;
    const { data } = await this.fetchAll();
    const targets = data.filter((item) => wanted.has(item.name) && !protectedIds.has(item.id));
    for (const item of targets) await this.remove(item.id);
    return targets.length;
  }

  /** Xóa theo id (bỏ qua lỗi 404 / đã xóa). */
  async removeByIds(ids, { protectedIds = new Set() } = {}) {
    for (const id of ids) {
      if (protectedIds.has(id)) continue;
      await this.remove(id).catch(() => undefined);
    }
  }

  /**
   * Orphan sweeper: xóa category còn sót của lần chạy trước bị ngắt - CHỈ tên bắt đầu đúng tiền tố `QA_`
   * và chưa có gift nào (gift_count = 0). Trả về id dữ liệu gốc (mọi bản ghi còn lại) để làm `protectedIds`.
   */
  async sweepOrphans(prefix = LIFECYCLE_PREFIX) {
    if (prefix !== LIFECYCLE_PREFIX) throw new Error('sweepOrphans chỉ chấp nhận tiền tố QA_');
    const { data } = await this.fetchAll();
    const orphans = data.filter((item) => isLifecycleName(item.name) && item.name.startsWith(prefix) && item.gift_count === 0);
    await this.removeByIds(orphans.map((item) => item.id));
    const swept = new Set(orphans.map((item) => item.id));
    return new Set(data.map((item) => item.id).filter((id) => !swept.has(id)));
  }
}

/** Đối soát DB read-only cho AF400 (chỉ SELECT; DbHelper.connect đã bật default_transaction_read_only). */
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
const quote = (name) => {
  if (!IDENT.test(name)) throw new Error(`Invalid SQL identifier from env: ${name}`);
  return `"${name}"`;
};

export class AF400Db extends DbHelper {
  async listCategories() {
    const sql = `SELECT id, name, sort_order FROM ${quote(af400Env.dbCategoryTable)} ORDER BY sort_order`;
    return (await this.client.query(sql)).rows;
  }

  async getCategory(id) {
    const sql = `SELECT id, name, sort_order FROM ${quote(af400Env.dbCategoryTable)} WHERE id = $1`;
    return (await this.client.query(sql, [id])).rows[0];
  }

  async getCategoryByName(name) {
    const sql = `SELECT id, name, sort_order FROM ${quote(af400Env.dbCategoryTable)} WHERE name = $1`;
    return (await this.client.query(sql, [name])).rows;
  }

  async countCategoryById(id) {
    const sql = `SELECT count(*)::int AS total FROM ${quote(af400Env.dbCategoryTable)} WHERE id = $1`;
    return (await this.client.query(sql, [id])).rows[0].total;
  }

  async countActiveGifts(categoryId) {
    const sql = `SELECT count(*)::int AS total FROM ${quote(af400Env.dbGiftTable)} WHERE category_id = $1 AND deleted_at IS NULL`;
    return (await this.client.query(sql, [categoryId])).rows[0].total;
  }

  async countGiftsOfCategory(categoryId) {
    const sql = `SELECT count(*)::int AS total FROM ${quote(af400Env.dbGiftTable)} WHERE category_id = $1`;
    return (await this.client.query(sql, [categoryId])).rows[0].total;
  }
}

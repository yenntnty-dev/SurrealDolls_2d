// API client AF500: Gift Manager (animation_type). Trả raw response, KHÔNG expect (Rule 05 - Giai đoạn 3).
// Đăng nhập tái sử dụng cơ chế AA000 (createApiContext + AA000API.login). DB: chỉ SELECT (Guardrail 8).
import { AA000API, createApiContext } from './AA000API.js';
import { buildLoginPayload, apiFields, tokenKeyPatterns } from '../test-data/apiAa000Data.js';
import { apiPaths, dbConfig, lifecyclePrefix } from '../test-data/af500Data.js';
import { buildQuery, filterKeys } from '../test-data/apiAf500Data.js';
import { HTTP_METHODS, CONTENT_TYPES } from '../utils/constants.js';
import { findTokenValue, safeJson } from '../utils/helpers.js';
import { DbHelper } from '../utils/db.helper.js';

export { createApiContext };

/** Đăng nhập (mặc định tài khoản Admin từ .env) và trả access token; undefined nếu không lấy được. */
export const loginForToken = async (context, identifier, password) => {
  const overrides = identifier === undefined ? {} : { [apiFields.identifier]: identifier, [apiFields.password]: password };
  const response = await new AA000API(context).login(buildLoginPayload(overrides));
  return findTokenValue(await safeJson(response), tokenKeyPatterns.access);
};

/** Lấy id từ response tạo gift (hỗ trợ cả `{id}` và `{data:{id}}`). */
export const extractId = (body) => body?.id ?? body?.data?.id;

export class AF500API {
  constructor(context, token) {
    this.context = context;
    this.token = token;
  }

  headers(token = this.token, extra = {}) {
    return { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extra };
  }

  // ---- POST /gift/ ----
  createGift(payload, { token = this.token, headers = {} } = {}) {
    return this.context.post(apiPaths.gift, { data: payload, headers: this.headers(token, headers) });
  }

  /** POST không có body (hoặc body thô tự chọn Content-Type). */
  createGiftRaw({ body, contentType = CONTENT_TYPES.json, token = this.token } = {}) {
    return this.context.fetch(apiPaths.gift, {
      method: HTTP_METHODS.POST,
      data: body,
      headers: this.headers(token, contentType ? { 'Content-Type': contentType } : {}),
    });
  }

  // ---- GET /gift/ ----
  listGifts(params = {}, { token = this.token } = {}) {
    return this.context.get(`${apiPaths.gift}${buildQuery(params)}`, { headers: this.headers(token) });
  }

  getGift(id, { token = this.token } = {}) {
    return this.context.get(apiPaths.giftById(id), { headers: this.headers(token) });
  }

  // ---- PATCH / DELETE ----
  patchGift(id, payload, { token = this.token } = {}) {
    return this.context.patch(apiPaths.giftById(id), { data: payload, headers: this.headers(token) });
  }

  deleteGift(id, { token = this.token } = {}) {
    return this.context.delete(apiPaths.giftById(id), { headers: this.headers(token) });
  }

  getCategories() {
    return this.context.get(apiPaths.category, { headers: this.headers() });
  }

  // ---- Tiện ích dữ liệu test (chỉ thao tác trên gift do chính test tạo, nhận diện theo tên duy nhất) ----
  async findByName(name) {
    const response = await this.listGifts([[filterKeys.keyword, name]]);
    if (!response.ok()) return [];
    const body = await safeJson(response);
    return (body?.data ?? []).filter((item) => item.name === name);
  }

  async firstCategoryId() {
    const response = await this.getCategories();
    if (!response.ok()) return undefined;
    return (await safeJson(response))?.data?.[0]?.id;
  }

  /** Xóa các gift theo tên (dùng cho afterAll). Trả về số gift đã xóa. */
  async deleteByNames(names) {
    let removed = 0;
    for (const name of new Set(names)) {
      for (const item of await this.findByName(name)) {
        const response = await this.deleteGift(item.id);
        if (response.ok()) removed += 1;
      }
    }
    return removed;
  }

  async deleteByIds(ids) {
    for (const id of new Set(ids)) await this.deleteGift(id).catch(() => undefined);
  }

  /** Dọn khép kín (idempotent): xóa theo id (bỏ qua 404/đã xóa), sau đó theo tên chính xác. Trả về số gift đã xóa theo tên. */
  async cleanup({ ids = [], names = [] } = {}) {
    await this.deleteByIds(ids.filter(Boolean));
    return this.deleteByNames(names.filter(Boolean));
  }

  /** Quét rác của lần chạy bị ngắt: chỉ xóa gift có tên BẮT ĐẦU bằng đúng tiền tố `QA_`. */
  async sweepOrphans(prefix = lifecyclePrefix) {
    if (!prefix) return 0;
    const response = await this.listGifts([[filterKeys.keyword, prefix]]);
    if (!response.ok()) return 0;
    const items = ((await safeJson(response))?.data ?? []).filter((item) => typeof item.name === 'string' && item.name.startsWith(prefix));
    let removed = 0;
    for (const item of items) {
      const del = await this.deleteGift(item.id).catch(() => undefined);
      if (del?.ok()) removed += 1;
    }
    return removed;
  }
}

// ---------------------------------------------------------------------------
// DB read-only (SELECT). Tên bảng/cột lấy từ cấu hình, kiểm tra identifier trước khi nối chuỗi.
// ---------------------------------------------------------------------------
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
const ident = (name) => {
  if (!IDENT.test(name)) throw new Error(`Invalid SQL identifier from env: ${name}`);
  return `"${name}"`;
};

export class AF500Db {
  constructor() {
    this.helper = new DbHelper();
  }

  connect() { return this.helper.connect(); }

  close() { return this.helper.close(); }

  #notDeleted() {
    return dbConfig.deletedColumn ? ` AND ${ident(dbConfig.deletedColumn)} IS NULL` : '';
  }

  async #select(sql, params) {
    if (!/^\s*SELECT\b/i.test(sql)) throw new Error('AF500Db chỉ cho phép SELECT (Guardrail 8)');
    return (await this.helper.client.query(sql, params)).rows;
  }

  async getGiftById(id) {
    const { columns: c, table } = dbConfig;
    const rows = await this.#select(
      `SELECT ${ident(c.id)} AS id, ${ident(c.animationType)} AS animation_type, ${ident(c.price)} AS price, `
      + `${ident(c.categoryId)} AS category_id, ${ident(c.image)} AS image FROM ${ident(table)} WHERE ${ident(c.id)} = $1`,
      [id],
    );
    return rows[0];
  }

  async countByAnimationType(type) {
    const { columns: c, table } = dbConfig;
    const rows = await this.#select(
      `SELECT COUNT(*)::int AS total FROM ${ident(table)} WHERE ${ident(c.animationType)} = $1${this.#notDeleted()}`,
      [type],
    );
    return rows[0].total;
  }

  async getAnimationTypesByIds(ids) {
    const { columns: c, table } = dbConfig;
    return this.#select(
      `SELECT ${ident(c.id)} AS id, ${ident(c.animationType)} AS animation_type FROM ${ident(table)} WHERE ${ident(c.id)} = ANY($1::int[])`,
      [ids],
    );
  }
}

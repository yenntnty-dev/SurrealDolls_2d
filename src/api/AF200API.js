// API client AF200 (Gift Create): POST /gift/, GET|POST /gift/category/, POST /common/generate_presigned_url_for_upload/.
// Chỉ đóng gói request, trả raw response, KHÔNG expect (Rule 05 - Giai đoạn 3). Cleanup chỉ xóa dữ liệu do test tự tạo.
import { request as playwrightRequest } from '@playwright/test';
import { env } from '../config/env.js';
import { AA000API, createApiContext } from './AA000API.js';
import { DbHelper } from '../utils/db.helper.js';
import { HTTP_METHODS, STATUS } from '../utils/constants.js';
import { timeouts } from '../test-data/commonData.js';
import { findTokenValue, safeJson } from '../utils/helpers.js';
import { af200Env, QA_PREFIX } from '../test-data/af200Data.js';
import { buildLoginPayload, tokenKeyPatterns } from '../test-data/apiAa000Data.js';

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Tiền tố API (vd /api/v1): AF200_API_PREFIX hoặc suy ra từ API_LOGIN_PATH (bỏ đoạn /auth/login/). */
export const apiPrefix = () => af200Env.apiPrefix || env.apiLoginPath.replace(/\/auth\/login\/?$/, '');

export const apiPaths = {
  gift: () => `${apiPrefix()}/gift/`,
  giftNoSlash: () => `${apiPrefix()}/gift`,
  giftWrongEndpoint: () => `${apiPrefix()}/gifts/`,
  giftDetail: (id) => `${apiPrefix()}/gift/${id}/`,
  category: () => `${apiPrefix()}/gift/category/`,
  categoryDetail: (id) => `${apiPrefix()}/gift/category/${id}`,
  presign: () => `${apiPrefix()}/common/generate_presigned_url_for_upload/`,
};

/** Query builder: loại bỏ giá trị undefined/null. */
export const buildQuery = (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null) query.set(k, String(v)); });
  const text = query.toString();
  return text ? `?${text}` : '';
};

/** Lấy access token Admin bằng cơ chế đăng nhập của AA000 (basic auth nếu có). */
export const fetchAdminToken = async () => {
  const context = await createApiContext();
  try {
    const response = await new AA000API(context).login(buildLoginPayload());
    const json = await safeJson(response);
    return findTokenValue(json, tokenKeyPatterns.access);
  } finally {
    await context.dispose();
  }
};

/** Đăng nhập Agency qua endpoint cấu hình (AF200_AGENCY_API_LOGIN_PATH) và trả token. */
export const fetchAgencyToken = async (payloadFactory) => {
  const context = await createApiContext();
  try {
    const response = await context.post(af200Env.agencyApiLoginPath, { data: payloadFactory() });
    return findTokenValue(await safeJson(response), tokenKeyPatterns.access);
  } finally {
    await context.dispose();
  }
};

export class AF200API {
  /** context: APIRequestContext (không kèm basic auth để header Authorization do test điều khiển). */
  constructor(context, token) {
    this.context = context;
    this.token = token;
  }

  static async create(token) {
    const context = await createApiContext({ httpCredentials: undefined });
    return new AF200API(context, token);
  }

  dispose() {
    return this.context.dispose();
  }

  authHeaders(token = this.token) {
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  /** Gộp header mặc định (Bearer) với header ghi đè; `noAuth` bỏ hẳn header Authorization. */
  headersFor({ headers = {}, noAuth = false, token } = {}) {
    return { ...(noAuth ? {} : this.authHeaders(token)), ...headers };
  }

  /** Gửi request bất kỳ (method/path tự chọn). `options` chuyển thẳng cho APIRequestContext.fetch. */
  send(method, path, { headers, noAuth, token, ...options } = {}) {
    return this.context.fetch(path, { method, headers: this.headersFor({ headers, noAuth, token }), timeout: timeouts.request, ...options });
  }

  createGift(payload, options = {}) {
    return this.send(HTTP_METHODS.POST, `${apiPaths.gift()}${options.query ?? ''}`, { ...options, data: payload, query: undefined });
  }

  /** Gửi body thô với Content-Type tùy chọn (dùng cho ca body sai cấu trúc / sai Content-Type). */
  createGiftRaw(body, contentType, options = {}) {
    const headers = { ...(options.headers ?? {}) };
    if (contentType !== undefined) headers['Content-Type'] = contentType;
    return this.send(HTTP_METHODS.POST, options.path ?? apiPaths.gift(), { ...options, headers, data: body });
  }

  createCategory(payload, options = {}) {
    return this.send(HTTP_METHODS.POST, apiPaths.category(), { ...options, data: payload });
  }

  listCategories(options = {}) {
    return this.send(HTTP_METHODS.GET, `${apiPaths.category()}${options.query ?? ''}`, { ...options, query: undefined });
  }

  presign(payload, options = {}) {
    return this.send(HTTP_METHODS.POST, apiPaths.presign(), { ...options, data: payload });
  }

  searchGifts(keyword, extra = {}) {
    return this.send(HTTP_METHODS.GET, `${apiPaths.gift()}${buildQuery({ keyword, ...extra })}`);
  }

  getGift(id) {
    return this.send(HTTP_METHODS.GET, apiPaths.giftDetail(id));
  }

  async listGiftItems(keyword, extra = {}) {
    const json = await safeJson(await this.searchGifts(keyword, extra));
    return json?.data ?? json?.items ?? (Array.isArray(json) ? json : []);
  }

  /** Tìm gift theo tên chính xác (mới nhất trước). */
  async findGiftByName(name) {
    const items = await this.listGiftItems(name, { sort_field: 'id', sort_order: 'desc' });
    return items.find((item) => item.name === name);
  }

  async countGifts() {
    const json = await safeJson(await this.searchGifts(undefined, { items_per_page: 1, page: 1 }));
    return json?.total_count;
  }

  async getCategories() {
    const json = await safeJson(await this.listCategories());
    return json?.data ?? [];
  }

  async findCategoryByName(name) {
    return (await this.getCategories()).find((item) => item.name === name);
  }

  /** Tạo category duy nhất và trả về bản ghi (id tra qua GET list vì API chỉ trả MessageResponse). */
  async ensureCategory(name) {
    const response = await this.createCategory({ name });
    return { response, category: response.ok() ? await this.findCategoryByName(name.trim()) : undefined };
  }

  /** Upload file lên S3 qua presigned URL; trả về { path, response, putResponse }. */
  async uploadAsset({ name, mimeType, buffer }) {
    const presignResponse = await this.presign({ path: [{ path: name, content_type: mimeType }], is_generate_file_name: true });
    const json = await safeJson(presignResponse);
    const entry = (Array.isArray(json) ? json : json?.data)?.[0];
    if (!entry?.presigned_link) return { path: undefined, response: presignResponse };
    const storage = await playwrightRequest.newContext();
    try {
      const putResponse = await storage.put(entry.presigned_link, { data: buffer, headers: { 'Content-Type': mimeType }, timeout: timeouts.request });
      return { path: entry.path, response: presignResponse, putResponse };
    } finally {
      await storage.dispose();
    }
  }

  // ---- Cleanup (closed-loop): chỉ xóa dữ liệu do chính test tạo. Idempotent: 404 / đã xóa = thành công, không ném lỗi. ----
  /** Ghi nhớ id lớn nhất hiện có của gift/category TRƯỚC khi test chạy: bản ghi id <= mốc là data gốc, không bao giờ bị xóa theo tên. */
  async markBaseline() {
    const gifts = await this.listGiftItems(undefined, { sort_field: 'id', sort_order: 'desc', items_per_page: 1, page: 1 }).catch(() => undefined);
    const categories = await this.getCategories().catch(() => undefined);
    this.baseline = {
      gift: gifts ? Math.max(0, ...gifts.map((g) => Number(g.id) || 0)) : undefined,
      category: categories ? Math.max(0, ...categories.map((c) => Number(c.id) || 0)) : undefined,
    };
    return this.baseline;
  }

  /** Bản ghi được phép xóa: tên bắt đầu bằng QA_, hoặc (tên cố định theo ca test) có id > mốc baseline = do lần chạy này tạo. */
  isOwned(kind, item) {
    if (!item?.id) return false;
    if (typeof item.name === 'string' && item.name.startsWith(QA_PREFIX)) return true;
    const mark = this.baseline?.[kind];
    return mark !== undefined && Number(item.id) > mark;
  }

  async deleteGiftById(id) {
    const response = await this.send(HTTP_METHODS.DELETE, apiPaths.giftDetail(id));
    return response.status() < STATUS.BAD_REQUEST || response.status() === 404;
  }

  async deleteCategoryById(id) {
    const response = await this.send(HTTP_METHODS.DELETE, apiPaths.categoryDetail(id));
    return response.status() < STATUS.BAD_REQUEST || response.status() === 404;
  }

  /** Xóa mọi gift trùng tên chính xác nhưng PHẢI là bản ghi do test tạo (xem isOwned). */
  async deleteGiftByName(name) {
    const items = await this.listGiftItems(name, { sort_field: 'id', sort_order: 'desc' });
    let removed = false;
    for (const item of items.filter((g) => g.name === name && this.isOwned('gift', g))) removed = (await this.deleteGiftById(item.id)) || removed;
    return removed;
  }

  async deleteCategoryByName(name) {
    const items = (await this.getCategories()).filter((c) => c.name === name && this.isOwned('category', c));
    let removed = false;
    for (const item of items) removed = (await this.deleteCategoryById(item.id)) || removed;
    return removed;
  }

  /** Orphan sweeper: dọn gift/category còn sót tiền tố QA_ từ lần chạy bị ngắt (tuyệt đối không xóa tên không có tiền tố). */
  async sweepOrphans() {
    for (const item of await this.listGiftItems(QA_PREFIX).catch(() => [])) {
      if (item.name?.startsWith(QA_PREFIX)) await this.deleteGiftById(item.id).catch(() => false);
    }
    for (const item of await this.getCategories().catch(() => [])) {
      if (item.name?.startsWith(QA_PREFIX)) await this.deleteCategoryById(item.id).catch(() => false);
    }
  }

  /** Dọn các tên đã theo dõi (gift trước, category sau để tránh ràng buộc FK), rồi làm rỗng tracker. */
  async cleanupTracked(gifts, categories) {
    for (const name of [...gifts]) await this.deleteGiftByName(name).catch(() => false);
    for (const name of [...categories]) await this.deleteCategoryByName(name).catch(() => false);
    gifts.clear();
    categories.clear();
  }
}

/** DB read-only cho AF200 (Guardrail #8): chỉ SELECT, tên bảng lấy từ env, kiểm tra định danh an toàn. */
export class AF200Db extends DbHelper {
  #table(name) {
    if (!IDENT.test(name)) throw new Error(`Invalid SQL identifier from env: ${name}`);
    return `"${name}"`;
  }

  async count(tableName) {
    const { rows } = await this.client.query(`SELECT count(*)::int AS total FROM ${this.#table(tableName)}`);
    return rows[0].total;
  }

  async findGiftByName(name) {
    const { rows } = await this.client.query(`SELECT * FROM ${this.#table(af200Env.dbGiftTable)} WHERE name = $1 ORDER BY id DESC LIMIT 1`, [name]);
    return rows[0];
  }

  async findCategoryByName(name) {
    const { rows } = await this.client.query(`SELECT id, name, sort_order FROM ${this.#table(af200Env.dbCategoryTable)} WHERE name = $1 LIMIT 1`, [name]);
    return rows[0];
  }
}

/** DB cấu hình đủ để kết nối (các biến DB_LOGIN_LOG_* của AA000 không cần cho AF200). */
export const hasAf200Db = () => Boolean(env.db.host && env.db.port && env.db.database && env.db.user);

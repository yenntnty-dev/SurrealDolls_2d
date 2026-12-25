// API client AF300: đóng gói request tới /gift/{id}/ và /gift/category/. Trả raw response, KHÔNG expect (Rule 05 - Giai đoạn 3).
import { createApiContext, AA000API } from './AA000API.js';
import { env } from '../config/env.js';
import { HTTP_METHODS } from '../utils/constants.js';
import { findTokenValue, safeJson } from '../utils/helpers.js';
import { buildLoginPayload, tokenKeyPatterns } from '../test-data/apiAa000Data.js';
import {
  apiPaths, buildGiftBody, fixtureSpecs, listMaxPages, listKeys, messageKey, newCategoryName, uniqueGiftName, isLifecycleName,
} from '../test-data/apiAf300Data.js';
import { categoryNames } from '../test-data/af300Data.js';

let cachedToken;

/** Đăng nhập Admin một lần cho cả worker (tránh 429 ở endpoint đăng nhập), dùng lại AA000API. */
export const loginAdminToken = async () => {
  if (cachedToken) return cachedToken;
  const context = await createApiContext();
  try {
    const response = await new AA000API(context).login(buildLoginPayload());
    cachedToken = findTokenValue(await safeJson(response), tokenKeyPatterns.access);
  } finally {
    await context.dispose();
  }
  return cachedToken;
};

export class AF300API {
  /** context: APIRequestContext đã đăng nhập (Bearer thêm ở send); anonContext: context không gửi Basic Auth. */
  constructor(context, anonContext, token) {
    this.context = context;
    this.anonContext = anonContext;
    this.token = token;
    this.createdGiftIds = new Set();
    this.createdGiftNames = new Set(); // tên gift đã tạo nhưng chưa tra được id (dọn theo tên)
    this.createdCategoryNames = new Set(); // category do ca kiểm thử hiện tại tạo (dọn sau mỗi ca)
    this.runCategoryNames = new Set(); // category QA_ dùng chung cả lượt chạy (dọn ở afterAll)
  }

  static async create() {
    const context = await createApiContext();
    const anonContext = await createApiContext({ httpCredentials: undefined });
    return new AF300API(context, anonContext, await loginAdminToken());
  }

  async dispose() {
    await this.context.dispose();
    await this.anonContext.dispose();
  }

  bearer(token = this.token) {
    return `Bearer ${token}`;
  }

  /** auth: undefined = Bearer mặc định | null = không gửi header | string = giá trị header Authorization. */
  send(method, path, { auth, data, contentType, headers = {}, params } = {}) {
    const merged = { Accept: 'application/json', ...headers };
    if (contentType) merged['Content-Type'] = contentType;
    const value = auth === undefined ? this.bearer() : auth;
    if (value !== null) merged.Authorization = value;
    const context = auth === null ? this.anonContext : this.context;
    return context.fetch(path, { method, headers: merged, data, params });
  }

  getGift(segment, options) { return this.send(HTTP_METHODS.GET, apiPaths.gift(segment), options); }
  patchGift(segment, data, options = {}) { return this.send(HTTP_METHODS.PATCH, apiPaths.gift(segment), { data, ...options }); }
  deleteGift(segment, options) { return this.send(HTTP_METHODS.DELETE, apiPaths.gift(segment), options); }
  listGifts(params, options = {}) { return this.send(HTTP_METHODS.GET, apiPaths.giftCollection(), { params, ...options }); }
  createGift(data, options = {}) { return this.send(HTTP_METHODS.POST, apiPaths.giftCollection(), { data, ...options }); }
  listCategories(params, options = {}) { return this.send(HTTP_METHODS.GET, apiPaths.category(), { params, ...options }); }
  /** Tạo category; nếu thành công thì ghi nhận tên (đã trim) để dọn ngay sau ca. */
  async createCategory(data, options = {}) {
    const response = await this.send(HTTP_METHODS.POST, apiPaths.category(), { data, ...options });
    if (response.ok() && typeof data?.name === 'string') this.createdCategoryNames.add(data.name.trim());
    return response;
  }

  /** [Pending Live Verification] endpoint xóa category lấy theo AF200API (DELETE /gift/category/{id}); AF300 spec chưa xác nhận. */
  deleteCategory(id, options) { return this.send(HTTP_METHODS.DELETE, `${apiPaths.category()}${id}`, options); }

  /** Ghi nhận category tạo qua UI (popover) để dọn sau ca. */
  trackCategory(name) { if (name) this.createdCategoryNames.add(String(name).trim()); }

  // ---- Seed / cleanup: chỉ động tới dữ liệu do chính test tạo ----
  /** [Pending Live Verification] BE trả MessageResponse nên phải tra id theo tên trong danh sách. */
  async findGiftId(name) {
    for (let page = 1; page <= listMaxPages; page += 1) {
      const body = await safeJson(await this.listGifts({ [listKeys.page]: page, [listKeys.perPage]: 100 }));
      const rows = body?.[listKeys.data] ?? [];
      const hit = rows.find((row) => row.name === name);
      if (hit) return hit.id;
      if (!body?.[listKeys.hasMore]) break;
    }
    throw new Error(`Không tìm thấy gift vừa tạo: ${name}`);
  }

  async seedGift(key, categories, overrides = {}) {
    const spec = { ...fixtureSpecs[key], ...overrides };
    const name = overrides.name ?? uniqueGiftName();
    const categoryId = spec.category ? categories[spec.category].id : null;
    const body = buildGiftBody(spec, name, categoryId);
    const response = await this.createGift(body);
    if (!response.ok()) throw new Error(`Seed gift ${key} thất bại: HTTP ${response.status()}`);
    this.createdGiftNames.add(name);
    const id = await this.findGiftId(name);
    this.createdGiftIds.add(id);
    this.createdGiftNames.delete(name); // đã có id -> không cần tra theo tên
    return { key, id, name, body, spec, sort: spec.sort, price: spec.price };
  }

  /** Tạo rồi xóa một gift để có ID "đã soft-delete" (Gdel). */
  async seedDeletedGift(categories) {
    const gift = await this.seedGift('G4', categories);
    await this.deleteGift(gift.id);
    return gift;
  }

  async findCategoryId(name) {
    const body = await safeJson(await this.listCategories());
    return (body?.[listKeys.data] ?? []).find((row) => row.name === name)?.id;
  }

  async createCategoryByName(name) {
    const response = await this.createCategory({ name });
    if (!response.ok()) throw new Error(`Tạo category thất bại: HTTP ${response.status()}`);
    return { id: await this.findCategoryId(name), name };
  }

  /** Xóa category theo tên (idempotent; trả false nếu không có hoặc BE từ chối). */
  async deleteCategoryByName(name) {
    const id = await this.findCategoryId(name);
    if (!id) return false;
    const response = await this.deleteCategory(id).catch(() => undefined);
    return Boolean(response?.ok());
  }

  /**
   * catA/catB: CHỈ ĐỌC category có sẵn (theo tên env, nếu trống thì lấy 2 category đầu tiên không phải QA_).
   * Chỉ khi môi trường có < 2 category mới tạo category `QA_` dùng chung cả lượt chạy (xóa ở finalCleanup).
   */
  async ensureCategories() {
    const body = await safeJson(await this.listCategories());
    const existing = (body?.[listKeys.data] ?? []).filter((row) => !isLifecycleName(row.name));
    const result = {};
    const used = new Set();
    for (const key of ['A', 'B']) {
      const configured = categoryNames[key];
      if (configured) {
        const hit = (body?.[listKeys.data] ?? []).find((row) => row.name === configured);
        if (!hit) throw new Error(`Không tìm thấy category cấu hình sẵn: ${configured}`);
        result[key] = { id: hit.id, name: hit.name };
      } else {
        const hit = existing.find((row) => !used.has(row.id));
        if (hit) {
          result[key] = { id: hit.id, name: hit.name };
        } else {
          const name = newCategoryName();
          this.runCategoryNames.add(name);
          result[key] = await this.createCategoryByName(name);
          this.createdCategoryNames.delete(name); // thuộc nhóm dùng chung, không xóa sau từng ca
        }
      }
      used.add(result[key].id);
    }
    return result;
  }

  /** Dọn ngay sau từng ca: gift (theo id, rồi theo tên nếu chưa có id) + category do ca tạo. Idempotent, nuốt 404/đã xóa. */
  async cleanup() {
    for (const id of this.createdGiftIds) {
      await this.deleteGift(id).catch(() => undefined);
    }
    this.createdGiftIds.clear();
    for (const name of this.createdGiftNames) {
      const id = await this.findGiftId(name).catch(() => undefined);
      if (id) await this.deleteGift(id).catch(() => undefined);
    }
    this.createdGiftNames.clear();
    for (const name of this.createdCategoryNames) {
      await this.deleteCategoryByName(name).catch(() => false);
    }
    this.createdCategoryNames.clear();
  }

  /** Lưới an toàn cuối lượt: dọn ca còn sót + category QA_ dùng chung. */
  async finalCleanup() {
    await this.cleanup();
    for (const name of this.runCategoryNames) {
      await this.deleteCategoryByName(name).catch(() => false);
    }
    this.runCategoryNames.clear();
  }

  /** Quét rác lần chạy trước bị ngắt: chỉ xóa gift/category có tên đúng mẫu `QA_<hex>` do bộ test này sinh. */
  async sweepOrphans() {
    for (let page = 1; page <= listMaxPages; page += 1) {
      const body = await safeJson(await this.listGifts({ [listKeys.page]: page, [listKeys.perPage]: 100, keyword: 'QA_' }));
      for (const row of body?.[listKeys.data] ?? []) {
        if (isLifecycleName(row.name)) await this.deleteGift(row.id).catch(() => undefined);
      }
      if (!body?.[listKeys.hasMore]) break;
    }
    const categories = (await safeJson(await this.listCategories()))?.[listKeys.data] ?? [];
    for (const row of categories) {
      if (isLifecycleName(row.name)) await this.deleteCategory(row.id).catch(() => undefined);
    }
  }

  async getGiftJson(id) {
    return safeJson(await this.getGift(id));
  }

  async messageOf(response) {
    return (await safeJson(response))?.[messageKey];
  }
}

export const adminConfigured = () => Boolean(env.adminEmail && env.adminPassword);

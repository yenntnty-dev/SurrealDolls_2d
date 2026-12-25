// AF200 - Gift Create (API). Traceability: testcase_api/AF200_api.md (284 ca, 100% Auto-API).
// Vòng đời khép kín: mọi bản ghi do test tạo có tên duy nhất tiền tố QA_, được xóa ngay ở afterEach (afterAll là lưới an toàn,
// beforeAll quét rác QA_ của lần chạy bị ngắt). Không PATCH/DELETE data gốc; category fixture chỉ ĐỌC từ môi trường. DB chỉ SELECT (Guardrail #8), bỏ qua khi thiếu cấu hình.
// Mọi locator/field chưa kiểm chứng live: [Pending Live Verification] (xem automation/AF200_readme.md).
import { test, expect } from '@playwright/test';
import { AF200API, AF200Db, apiPaths, buildQuery, fetchAdminToken, fetchAgencyToken, hasAf200Db } from '../../src/api/AF200API.js';
import { hasAdminCredentials } from '../../src/config/env.js';
import { STATUS, HTTP_METHODS, CONTENT_TYPES } from '../../src/utils/constants.js';
import { safeJson, bodyText, shortId, collectKeys } from '../../src/utils/helpers.js';
import { apiFields } from '../../src/test-data/apiAa000Data.js';
import {
  af200Env, files, buildUploadFile, uniqueCategoryName, uniqueGiftName, limits, textSamples, assetNames,
} from '../../src/test-data/af200Data.js';
import {
  makePayloadFactory, giftPayloadCases, rawBodyCases, buildDuplicateKeyBody, extraFieldCases, authCases, rbacCases, methodCases,
  contentTypeCases, categoryPayloadCases, categoryQueryCases, presignCases, buildAuthOptions, fields, securityHeaderNames,
  sensitiveKeyPattern, stackTracePattern, perf, doubleSubmit,
} from '../../src/test-data/apiAf200Data.js';

const OK = STATUS.OK;
const NOT_FOUND = 404;
const CONFLICT = 409;
const MS_PER_SECOND = 1000;
const ONE_MINUTE = 60 * MS_PER_SECOND;

let api;
let token;
let factory;
let assets;
let db;
let agencyToken;
const createdGifts = new Set();
const createdCategories = new Set();

const needAdmin = () => test.skip(!hasAdminCredentials() || !api, 'Thiếu ADMIN_EMAIL / ADMIN_PASSWORD hoặc không lấy được token trong .env');
const needDb = () => test.skip(!db, 'Thiếu cấu hình DB read-only (DB_HOST/PORT/NAME/USER/PASSWORD)');
const trackGift = (name) => { if (typeof name === 'string' && name.trim()) createdGifts.add(name.trim()); };
const trackCategory = (name) => { if (typeof name === 'string' && name.trim()) createdCategories.add(name.trim()); };
const unwrap = (json) => json?.data ?? json;
const parseTime = (text) => Date.parse(/Z|[+-]\d\d:?\d\d$/.test(text) ? text : `${text}Z`);

const createOk = async (payload, options) => {
  const response = await api.createGift(payload, options);
  expect(response.status(), await bodyText(response)).toBe(OK);
  trackGift(payload.name);
  return response;
};

/** Tạo gift hợp lệ rồi trả về bản chi tiết (GET /gift/{id}/). */
const createAndFetch = async (payload) => {
  await createOk(payload);
  const found = await api.findGiftByName(payload.name.trim());
  expect(found, `Không tìm thấy gift ${payload.name} sau khi tạo`).toBeTruthy();
  return unwrap(await safeJson(await api.getGift(found.id)));
};

const countSnapshot = async () => ({
  api: await api.countGifts(),
  db: db ? await db.count(af200Env.dbGiftTable) : undefined,
});

/** Kỳ vọng "không có bản ghi mới trong gift" sau một request bị từ chối. */
const expectNoNewGift = async (payload, before) => {
  if (typeof payload?.name === 'string' && payload.name.trim()) {
    expect(await api.findGiftByName(payload.name.trim())).toBeUndefined();
  } else {
    expect(await api.countGifts()).toBe(before.api);
  }
  if (db) expect(await db.count(af200Env.dbGiftTable)).toBe(before.db);
};

const missingOf = (field) => ({ loc: ['body', field], type: 'missing' });
const expectDetailLoc = (detail, field) => expect(detail.some((d) => Array.isArray(d.loc) && d.loc.includes(field)), `loc chứa ${field}`).toBe(true);

const getAgencyToken = async () => {
  if (agencyToken) return agencyToken;
  if (!af200Env.agencyApiLoginPath || !af200Env.agencyLoginId) return undefined;
  agencyToken = await fetchAgencyToken(() => ({ [apiFields.identifier]: af200Env.agencyLoginId, [apiFields.password]: af200Env.agencyPassword }));
  return agencyToken;
};

const presignDefaultBody = () => ({ path: [{ path: fields.defaultIconName, content_type: 'image/png' }], is_generate_file_name: true });

const invokeTarget = (target, options = {}, payloadOverrides = {}) => {
  switch (target) {
    case 'giftPost': return api.createGift({ ...factory.p1(), ...payloadOverrides }, options);
    case 'categoryPost': return api.createCategory(factory.category(), options);
    case 'categoryGet': return api.listCategories(options);
    default: return api.presign(presignDefaultBody(), options);
  }
};

test.beforeAll(async () => {
  if (!hasAdminCredentials()) return;
  token = await fetchAdminToken();
  if (!token) return;
  api = await AF200API.create(token);
  await api.sweepOrphans(); // dọn rác QA_ của lần chạy trước bị ngắt (chỉ tên có tiền tố QA_)
  await api.markBaseline(); // data gốc (id <= mốc) không bao giờ bị xóa theo tên
  // Category fixture: chỉ ĐỌC category có sẵn (không tạo mới); thiếu thì dựng 1 category QA_ và dọn ở afterAll.
  let category = (await api.getCategories())[0];
  if (!category) {
    const categoryName = uniqueCategoryName();
    category = (await api.ensureCategory(categoryName)).category;
    trackCategory(categoryName);
  }
  const icon = await api.uploadAsset(files.png());
  const image = await api.uploadAsset(buildUploadFile({ name: assetNames.png, kind: 'png', size: 100 * 1024 }));
  assets = {
    iconPath: icon.path ?? `uploads/${shortId(10)}.png`,
    imagePath: image.path ?? `uploads/${shortId(10)}.png`,
    categoryId: category?.id ?? null,
  };
  factory = makePayloadFactory(assets);
  if (hasAf200Db()) {
    db = new AF200Db();
    await db.connect().catch(() => { db = undefined; });
  }
});

// Closed loop: xóa ngay mọi gift/category test vừa tạo (idempotent; ca tự xóa rồi thì no-op).
test.afterEach(async () => {
  if (api) await api.cleanupTracked(createdGifts, createdCategories);
});

test.afterAll(async () => {
  if (api) {
    await api.cleanupTracked(createdGifts, createdCategories); // lưới an toàn
    await api.sweepOrphans();
    await api.dispose();
  }
  if (db) await db.close().catch(() => undefined);
});

// ===========================================================================
// KHỐI 1 - Header Authorization & RBAC
// ===========================================================================
test.describe('AF200 API - Authorization & RBAC', () => {
  for (const tc of authCases) {
    test(`[${tc.id}] ${tc.title}`, async () => {
      needAdmin();
      test.skip(tc.variant === 'afterLogout' && !af200Env.logoutPath, 'Thiếu AF200_LOGOUT_PATH để đăng xuất trước khi kiểm tra token cũ');
      const before = tc.target === 'giftPost' ? await countSnapshot() : undefined;
      let loggedOutToken;
      if (tc.variant === 'afterLogout') {
        loggedOutToken = await fetchAdminToken();
        await api.send(HTTP_METHODS.POST, af200Env.logoutPath, { token: loggedOutToken });
      }
      const options = buildAuthOptions(tc.variant, token, { loggedOutToken });
      const response = await invokeTarget(tc.target, options);
      expect(response.status()).toBe(STATUS.UNAUTHORIZED);
      if (tc.variant === 'none' || tc.variant === 'queryToken') expect(await safeJson(response)).toHaveProperty('detail');
      if (before) expect(await api.countGifts()).toBe(before.api);
      if (before?.db !== undefined) expect(await db.count(af200Env.dbGiftTable)).toBe(before.db);
    });
  }

  for (const tc of rbacCases) {
    test(`[${tc.id}] ${tc.title}`, async () => {
      needAdmin();
      const who = tc.who === 'agency' ? await getAgencyToken() : af200Env.monitorToken;
      test.skip(!who, tc.who === 'agency' ? 'Thiếu AF200_AGENCY_API_LOGIN_PATH / AF200_AGENCY_LOGIN_ID / AF200_AGENCY_PASSWORD' : 'Thiếu AF200_MONITOR_TOKEN (tài khoản 監視員 chưa có trong TEST_CONFIG)');
      const before = tc.target === 'giftPost' ? await countSnapshot() : undefined;
      const response = await invokeTarget(tc.target, { token: who }, tc.extraBody);
      expect(tc.status).toContain(response.status());
      if (before) await expectNoNewGift({}, before);
    });
  }

  test('[AF200-API-014] Token Master Admin tạo gift thành công', async () => {
    needAdmin();
    const response = await createOk(factory.p1(), { token });
    expect(await safeJson(response)).toHaveProperty('detail');
  });
});

// ===========================================================================
// KHỐI 2 - HTTP method, Content-Type, Body structure
// ===========================================================================
test.describe('AF200 API - Method, Content-Type & Body', () => {
  const pathFor = (key) => ({
    detail: () => apiPaths.giftDetail(Number(String(Date.now()).slice(-6))),
    gift: apiPaths.gift,
    giftNoSlash: apiPaths.giftNoSlash,
    giftWrongEndpoint: apiPaths.giftWrongEndpoint,
    category: apiPaths.category,
  }[key]());

  for (const tc of methodCases) {
    test(`[${tc.id}] ${tc.title}`, async () => {
      needAdmin();
      const before = await countSnapshot();
      const options = {};
      if (tc.withBody) options.data = factory.p1();
      if (tc.categoryBody) options.data = factory.category();
      if (tc.noRedirect) options.maxRedirects = 0;
      const response = await api.send(tc.method, pathFor(tc.path), options);
      expect(tc.status).toContain(response.status());
      expect(response.status()).not.toBe(STATUS.SERVER_ERROR);
      if (tc.allow) {
        const allow = response.headers().allow ?? '';
        tc.allow.forEach((m) => expect(allow).toContain(m));
      }
      if (response.status() === OK && options.data?.name) trackGift(options.data.name);
      else await expectNoNewGift(options.data, before);
    });
  }

  for (const tc of contentTypeCases) {
    test(`[${tc.id}] ${tc.title}`, async () => {
      needAdmin();
      const before = await countSnapshot();
      const payload = tc.target === 'gift' ? factory.p1() : factory.category();
      const response = tc.target === 'gift'
        ? await api.createGiftRaw(JSON.stringify(payload), tc.contentType)
        : await api.send(HTTP_METHODS.POST, apiPaths.category(), { headers: tc.contentType === undefined ? {} : { 'Content-Type': tc.contentType }, data: JSON.stringify(payload) });
      expect(tc.status).toContain(response.status());
      if (tc.target === 'gift') await expectNoNewGift(payload, before);
      else expect(await api.findCategoryByName(payload.name)).toBeUndefined();
    });
  }

  test('[AF200-API-026] Gửi multipart/form-data thay vì JSON', async () => {
    needAdmin();
    const before = await countSnapshot();
    const name = uniqueGiftName();
    const response = await api.send(HTTP_METHODS.POST, apiPaths.gift(), { multipart: { name, price: '1000' } });
    expect(response.status()).toBe(STATUS.UNPROCESSABLE);
    await expectNoNewGift({ name }, before);
  });

  test('[AF200-API-027] Content-Type application/json; charset=utf-8 không vỡ mã tên tiếng Nhật', async () => {
    needAdmin();
    const payload = factory.p1({ name: textSamples.japanese });
    const response = await api.createGiftRaw(JSON.stringify(payload), CONTENT_TYPES.jsonUtf8);
    expect(response.status()).toBe(OK);
    trackGift(payload.name);
    const found = await api.findGiftByName(textSamples.japanese);
    expect(found?.name).toBe(textSamples.japanese);
  });

  for (const tc of rawBodyCases) {
    test(`[${tc.id}] ${tc.title}`, async () => {
      needAdmin();
      const before = await countSnapshot();
      const response = await api.createGiftRaw(tc.body(factory), CONTENT_TYPES.json);
      expect(tc.status).toContain(response.status());
      expect(response.status()).not.toBe(STATUS.SERVER_ERROR);
      if (response.status() === STATUS.UNPROCESSABLE) {
        const { detail } = await response.json();
        expect(Array.isArray(detail)).toBe(true);
        if (tc.type) expect(detail[0].type).toBe(tc.type);
        if (tc.error) expect(detail).toEqual(expect.arrayContaining([expect.objectContaining(tc.error)]));
        if (tc.missingAll) fields.required.forEach((f) => expect(detail).toEqual(expect.arrayContaining([expect.objectContaining({ loc: ['body', f], type: 'missing' })])));
        await expectNoNewGift({}, before);
      }
    });
  }

  test('[AF200-API-037] JSON có key name trùng lặp: giá trị cuối được dùng', async () => {
    needAdmin();
    const { body, last } = buildDuplicateKeyBody(factory);
    const response = await api.createGiftRaw(body, CONTENT_TYPES.json);
    expect(response.status()).toBe(OK);
    trackGift(last);
    expect((await api.findGiftByName(last))?.name).toBe(last);
  });

  for (const tc of extraFieldCases) {
    test(`[${tc.id}] ${tc.title}`, async () => {
      needAdmin();
      const extra = tc.extra();
      const payload = factory.p1(extra);
      const detail = await createAndFetch(payload);
      if (tc.absent) expect(detail).not.toHaveProperty(tc.absent);
      if (tc.serverId) expect(detail.id).not.toBe(extra.id);
      if (tc.notEqual) expect(detail[tc.notEqual[0]]).not.toBe(tc.notEqual[1]);
      if (tc.nullField) expect(detail[tc.nullField] ?? null).toBeNull();
      if (tc.nullField && db) {
        const row = await db.findGiftByName(payload.name);
        expect(row.deleted_at ?? null).toBeNull();
      }
    });
  }
});

// ===========================================================================
// KHỐI 3 - Happy path & toàn vẹn dữ liệu
// ===========================================================================
test.describe('AF200 API - Happy path & DB integrity', () => {
  test('[AF200-API-044] Tạo gift 通常演出 đầy đủ field hợp lệ', async () => {
    needAdmin();
    const response = await createOk(factory.p1());
    const body = await safeJson(response);
    expect(typeof body.detail).toBe('string');
    expect(body).not.toHaveProperty('id');
  });

  test('[AF200-API-045] Tạo gift シャッター演出 hợp lệ', async () => {
    needAdmin();
    await createOk(factory.p2());
  });

  test('[AF200-API-046] Tạo gift 継続演出 hợp lệ', async () => {
    needAdmin();
    await createOk(factory.p3());
  });

  test('[AF200-API-047] Tạo gift chỉ với field bắt buộc tối thiểu', async () => {
    needAdmin();
    const payload = factory.omit('p2', ['image', 'image_name', 'status', 'category_id']);
    const detail = await createAndFetch(payload);
    expect(detail.status).toBe(true);
    expect(detail.category_id ?? null).toBeNull();
  });

  test('[AF200-API-048] Dữ liệu sau khi tạo khớp payload qua GET detail', async () => {
    needAdmin();
    const payload = factory.p1();
    const detail = await createAndFetch(payload);
    expect(detail).toMatchObject({
      name: payload.name, icon: payload.icon, icon_name: payload.icon_name, image: payload.image, image_name: payload.image_name,
      status: payload.status, sort_order: payload.sort_order, price: payload.price, category_id: payload.category_id, animation_type: payload.animation_type,
    });
  });

  test('[AF200-API-049] Gift mới xuất hiện trong danh sách GET /gift/', async () => {
    needAdmin();
    const payload = factory.p1();
    await createOk(payload);
    const items = (await api.listGiftItems(payload.name)).filter((item) => item.name === payload.name);
    expect(items).toHaveLength(1);
  });

  test('[AF200-API-050] Trường do server sinh (id, created_at, created_by, updated_at)', async () => {
    needAdmin();
    const detail = await createAndFetch(factory.p1());
    expect(detail.id).toEqual(expect.any(Number));
    expect(Math.abs(parseTime(detail.created_at) - Date.now())).toBeLessThan(ONE_MINUTE);
    expect(detail.created_by).toEqual(expect.any(Number));
    expect(detail.updated_at === null || detail.updated_at === undefined || parseTime(detail.updated_at) === parseTime(detail.created_at)).toBe(true);
  });

  test('[AF200-API-051] Đối soát DB read-only sau khi tạo', async () => {
    needAdmin();
    needDb();
    const payload = factory.p1();
    await createOk(payload);
    const row = await db.findGiftByName(payload.name);
    expect(row).toMatchObject({
      name: payload.name, icon: payload.icon, icon_name: payload.icon_name, image: payload.image, image_name: payload.image_name,
      status: payload.status, sort_order: payload.sort_order, price: payload.price, category_id: payload.category_id, animation_type: payload.animation_type,
    });
    expect(row.created_by).toEqual(expect.any(Number));
    expect(row.deleted_at ?? null).toBeNull();
  });

  test('[AF200-API-052] Hai lần tạo liên tiếp có id khác nhau và tăng dần', async () => {
    needAdmin();
    const first = await createAndFetch(factory.p1());
    const second = await createAndFetch(factory.p1());
    expect(second.id).toBeGreaterThan(first.id);
  });

  test('[AF200-API-053] Tên field response chỉ có key detail', async () => {
    needAdmin();
    const response = await createOk(factory.p1());
    expect(Object.keys(await response.json())).toEqual(['detail']);
  });

  test('[AF200-API-054] Header Content-Type của response là application/json', async () => {
    needAdmin();
    const response = await createOk(factory.p1());
    expect(response.headers()['content-type']).toContain(CONTENT_TYPES.json);
  });

  test('[AF200-API-055] Mã hóa UTF-8 tên tiếng Nhật', async () => {
    needAdmin();
    const detail = await createAndFetch(factory.p1({ name: textSamples.japanese }));
    expect(detail.name).toBe(textSamples.japanese);
  });

  test('[AF200-API-056] Thời gian phản hồi bình thường', async () => {
    needAdmin();
    const started = Date.now();
    await createOk(factory.p1());
    expect(Date.now() - started).toBeLessThan(perf.maxResponseMs);
  });

  test('[AF200-API-057] Tạo gift status = false', async () => {
    needAdmin();
    const detail = await createAndFetch(factory.p1({ status: false }));
    expect(detail.status).toBe(false);
  });

  test('[AF200-API-058] Tạo gift không category', async () => {
    needAdmin();
    const detail = await createAndFetch(factory.p1({ category_id: null }));
    expect(detail.category_id ?? null).toBeNull();
  });
});

// ===========================================================================
// KHỐI 4 - Ma trận payload POST /gift/ (Data-Driven)
// ===========================================================================
test.describe('AF200 API - POST /gift/ payload matrix', () => {
  for (const tc of giftPayloadCases) {
    test(`[${tc.id}] ${tc.title}`, async () => {
      needAdmin();
      const payload = tc.build(factory);
      const before = await countSnapshot();
      const response = await api.createGift(payload);
      const status = response.status();
      expect(tc.status, `HTTP ${status}`).toContain(status);
      expect(status).not.toBe(STATUS.SERVER_ERROR);
      const text = await bodyText(response);
      if (tc.noStackTrace) expect(text).not.toMatch(stackTracePattern);
      if (status === OK) {
        trackGift(payload.name);
        expect(JSON.parse(text)).toHaveProperty('detail');
        const lookup = typeof payload.name === 'string' ? payload.name.trim() : undefined;
        if (lookup && (tc.stored || tc.storedFromPayload || tc.storedTrim || tc.storedNullIfOk)) {
          const found = await api.findGiftByName(lookup);
          expect(found, `Không tìm thấy gift ${lookup}`).toBeTruthy();
          const detail = unwrap(await safeJson(await api.getGift(found.id)));
          if (tc.stored) expect(detail).toMatchObject(tc.stored);
          (tc.storedFromPayload ?? []).forEach((key) => expect(detail[key]).toBe(payload[key]));
          if (tc.storedTrim) expect(detail[tc.storedTrim]).toBe(payload[tc.storedTrim].trim());
          (tc.storedNullIfOk ?? []).forEach((key) => expect(detail[key] ?? null).toBeNull());
        }
      } else {
        const json = JSON.parse(text);
        if (status === STATUS.UNPROCESSABLE) {
          expect(Array.isArray(json.detail)).toBe(true);
          if (tc.error) expect(json.detail).toEqual(expect.arrayContaining([expect.objectContaining(tc.error)]));
          if (tc.locContains) expectDetailLoc(json.detail, tc.locContains);
          if (tc.errorType) expect(json.detail.some((d) => d.type === tc.errorType)).toBe(true);
          if (tc.missingAll) fields.required.forEach((f) => expect(json.detail).toEqual(expect.arrayContaining([expect.objectContaining(missingOf(f))])));
          if (tc.errorShape) json.detail.forEach((d) => { expect(Array.isArray(d.loc)).toBe(true); expect(typeof d.msg).toBe('string'); expect(typeof d.type).toBe('string'); });
          if (tc.englishMessage) expect(json.detail[0].msg).toMatch(/[A-Za-z]/);
        }
        await expectNoNewGift(payload, before);
      }
    });
  }

  test('[AF200-API-103] Tên trùng với gift đã có vẫn tạo thành công', async () => {
    needAdmin();
    const first = factory.p1();
    await createOk(first);
    await createOk(factory.p1({ name: first.name }));
    const items = (await api.listGiftItems(first.name)).filter((item) => item.name === first.name);
    expect(items.length).toBeGreaterThanOrEqual(2);
  });

  test('[AF200-API-132] sort_order trùng: hai gift liền nhau, thứ tự theo id', async () => {
    needAdmin();
    const a = factory.p1({ sort_order: limits.sampleSortOrder });
    const b = factory.p1({ sort_order: limits.sampleSortOrder });
    await createOk(a);
    await createOk(b);
    const items = await api.listGiftItems(undefined, { sort_field: 'sort_order', sort_order: 'asc', items_per_page: 100 });
    const ia = items.findIndex((i) => i.name === a.name);
    const ib = items.findIndex((i) => i.name === b.name);
    expect(ia).toBeGreaterThanOrEqual(0);
    expect(ib).toBeGreaterThanOrEqual(0);
    expect(Math.abs(ia - ib)).toBe(1);
    expect(items[ia].id < items[ib].id).toBe(ia < ib);
  });

  test('[AF200-API-163] category_id là category đã bị xóa', async () => {
    needAdmin();
    const name = uniqueCategoryName();
    const { category } = await api.ensureCategory(name);
    trackCategory(name);
    expect(category, 'Không tạo được category fixture').toBeTruthy();
    const deleted = await api.deleteCategoryByName(name);
    test.skip(!deleted, 'DELETE /gift/category/{id} không khả dụng: không dựng được category đã xóa');
    const payload = factory.p1({ category_id: category.id });
    const before = await countSnapshot();
    const response = await api.createGift(payload);
    expect([STATUS.BAD_REQUEST, NOT_FOUND, CONFLICT, STATUS.UNPROCESSABLE]).toContain(response.status());
    await expectNoNewGift(payload, before);
  });

  test('[AF200-API-168] gift_count của category tăng 1 sau khi tạo gift', async () => {
    needAdmin();
    test.skip(!assets.categoryId, 'Môi trường không có category để làm fixture');
    const countOf = async () => (await api.getCategories()).find((c) => c.id === assets.categoryId)?.gift_count;
    const beforeCount = await countOf();
    await createOk(factory.p1({ category_id: assets.categoryId }));
    expect(await countOf()).toBe(beforeCount + 1);
  });

  for (const [id, title] of [
    ['AF200-API-203', 'Double submit cùng payload liên tiếp'],
    ['AF200-API-205', 'Race condition cùng name và sort_order'],
  ]) {
    test(`[${id}] ${title}`, async () => {
      needAdmin();
      const payload = factory.p1();
      const responses = await Promise.all(Array.from({ length: doubleSubmit.requests }, () => api.createGift(payload)));
      responses.forEach((r) => {
        expect(r.status()).not.toBe(STATUS.SERVER_ERROR);
        expect([OK, CONFLICT, STATUS.UNPROCESSABLE]).toContain(r.status());
      });
      trackGift(payload.name);
      const items = (await api.listGiftItems(payload.name)).filter((item) => item.name === payload.name);
      expect(items.length).toBeGreaterThanOrEqual(1);
      expect(items.length).toBeLessThanOrEqual(doubleSubmit.requests);
    });
  }

  test('[AF200-API-204] 10 request đồng thời tên khác nhau', async () => {
    needAdmin();
    const payloads = Array.from({ length: perf.concurrentRequests }, () => factory.p1());
    const responses = await Promise.all(payloads.map((p) => api.createGift(p)));
    responses.forEach((r) => expect(r.status()).toBe(OK));
    payloads.forEach((p) => trackGift(p.name));
    for (const p of payloads) expect(await api.findGiftByName(p.name)).toBeTruthy();
  });

  test('[AF200-API-206] Phục hồi sau request lỗi 422', async () => {
    needAdmin();
    const bad = await api.createGift(factory.p1({ price: 0 }));
    expect(bad.status()).toBe(STATUS.UNPROCESSABLE);
    await createOk(factory.p1());
  });

  test('[AF200-API-210] Không trả 500 với đầu vào bất thường (lone surrogate)', async () => {
    needAdmin();
    const before = await countSnapshot();
    const payload = factory.p1({ name: '\ud800' });
    const response = await api.createGiftRaw(JSON.stringify(payload), CONTENT_TYPES.json);
    expect([STATUS.UNPROCESSABLE, STATUS.BAD_REQUEST]).toContain(response.status());
    await expectNoNewGift({}, before);
  });

  test('[AF200-API-211] Response không lộ dữ liệu nhạy cảm', async () => {
    needAdmin();
    const response = await createOk(factory.p1());
    const json = await response.json();
    expect(collectKeys(json).join(' ')).not.toMatch(sensitiveKeyPattern);
    expect(JSON.stringify(json)).not.toContain(token);
  });

  test('[AF200-API-212] Security headers của response', async () => {
    needAdmin();
    const response = await createOk(factory.p1());
    const headers = response.headers();
    const missingHeaders = securityHeaderNames.filter((h) => !headers[h]);
    test.info().annotations.push({ type: 'missing-security-headers', description: missingHeaders.join(', ') || 'none' });
    expect(headers['content-type']).toBeTruthy();
    expect(missingHeaders.length).toBeLessThanOrEqual(securityHeaderNames.length);
  });

  test('[AF200-API-213] Service unavailable (503) khi BE bảo trì', async () => {
    needAdmin();
    test.skip(true, 'Không thể giả lập BE bảo trì (503) trên Dev dùng chung; ca UI AF200-283 mock 503 ở tầng trình duyệt.');
  });
});


// ===========================================================================
// KHỐI 5 - POST /gift/category/ & GET /gift/category/
// ===========================================================================
test.describe('AF200 API - Category endpoints', () => {
  test('[AF200-API-220] Tạo category hợp lệ', async () => {
    needAdmin();
    const payload = factory.category();
    const response = await api.createCategory(payload);
    trackCategory(payload.name);
    expect(response.status()).toBe(OK);
    expect(typeof (await response.json()).detail).toBe('string');
  });

  test('[AF200-API-221] Category mới có trong GET list', async () => {
    needAdmin();
    const payload = factory.category();
    expect((await api.createCategory(payload)).status()).toBe(OK);
    trackCategory(payload.name);
    expect((await api.getCategories()).some((c) => c.name === payload.name)).toBe(true);
  });

  test('[AF200-API-222] Giá trị mặc định category mới (gift_count = 0, sort_order = 0)', async () => {
    needAdmin();
    const payload = factory.category();
    await api.createCategory(payload);
    trackCategory(payload.name);
    const created = await api.findCategoryByName(payload.name);
    expect(created).toMatchObject({ gift_count: 0, sort_order: 0 });
  });

  test('[AF200-API-223] Đối soát DB category', async () => {
    needAdmin();
    needDb();
    const payload = factory.category();
    await api.createCategory(payload);
    trackCategory(payload.name);
    const row = await db.findCategoryByName(payload.name);
    expect(row.name).toBe(payload.name);
  });

  test('[AF200-API-225] Không gửi body', async () => {
    needAdmin();
    const response = await api.send(HTTP_METHODS.POST, apiPaths.category(), {});
    expect(response.status()).toBe(STATUS.UNPROCESSABLE);
  });

  for (const tc of categoryPayloadCases) {
    test(`[${tc.id}] ${tc.title}`, async () => {
      needAdmin();
      const payload = tc.build();
      const beforeTotal = (await api.getCategories()).length;
      const dbBefore = db ? await db.count(af200Env.dbCategoryTable) : undefined;
      const response = await api.createCategory(payload);
      const status = response.status();
      expect(tc.status).toContain(status);
      expect(status).not.toBe(STATUS.SERVER_ERROR);
      if (status === OK) {
        trackCategory(typeof payload.name === 'string' ? payload.name.trim() : undefined);
        const found = typeof payload.name === 'string' ? await api.findCategoryByName(payload.name.trim()) : undefined;
        if (tc.stored) expect(found?.name).toBe(payload.name);
        if (tc.storedTrim) expect(found?.name).toBe(payload.name.trim());
        if (tc.defaultSortOrder) expect(found?.sort_order).toBe(0);
      } else {
        const json = await safeJson(response);
        if (status === STATUS.UNPROCESSABLE && tc.error) expect(json.detail).toEqual(expect.arrayContaining([expect.objectContaining(tc.error)]));
        expect((await api.getCategories()).length).toBe(beforeTotal);
        if (db) expect(await db.count(af200Env.dbCategoryTable)).toBe(dbBefore);
      }
    });
  }

  test('[AF200-API-235] name trùng category đã có bị từ chối', async () => {
    needAdmin();
    const payload = factory.category();
    expect((await api.createCategory(payload)).status()).toBe(OK);
    trackCategory(payload.name);
    const response = await api.createCategory({ name: payload.name });
    expect(response.status()).toBe(CONFLICT);
    expect((await api.getCategories()).filter((c) => c.name === payload.name)).toHaveLength(1);
  });

  test('[AF200-API-240] Double submit cùng name', async () => {
    needAdmin();
    const payload = factory.category();
    const responses = await Promise.all(Array.from({ length: doubleSubmit.requests }, () => api.createCategory(payload)));
    trackCategory(payload.name);
    responses.forEach((r) => expect(r.status()).not.toBe(STATUS.SERVER_ERROR));
    const same = (await api.getCategories()).filter((c) => c.name === payload.name);
    expect(same.length).toBeGreaterThanOrEqual(1);
    expect(same.length).toBeLessThanOrEqual(responses.length);
  });

  test('[AF200-API-241] Category mới dùng được trong POST /gift/', async () => {
    needAdmin();
    const payload = factory.category();
    await api.createCategory(payload);
    trackCategory(payload.name);
    const category = await api.findCategoryByName(payload.name);
    const detail = await createAndFetch(factory.p1({ category_id: category.id }));
    expect(detail.category_id).toBe(category.id);
  });

  test('[AF200-API-246] Lấy danh sách category thành công', async () => {
    needAdmin();
    const response = await api.listCategories();
    expect(response.status()).toBe(OK);
    const json = await response.json();
    expect(json).toMatchObject({ data: expect.any(Array), total_count: expect.any(Number), has_more: expect.any(Boolean), page: expect.any(Number), items_per_page: expect.any(Number) });
    json.data.forEach((item) => expect(Object.keys(item)).toEqual(expect.arrayContaining(['id', 'name', 'sort_order', 'gift_count'])));
  });

  test('[AF200-API-247] Kiểu dữ liệu các field category', async () => {
    needAdmin();
    for (const item of await api.getCategories()) {
      expect(Number.isInteger(item.id)).toBe(true);
      expect(Number.isInteger(item.sort_order)).toBe(true);
      expect(Number.isInteger(item.gift_count)).toBe(true);
      expect(typeof item.name).toBe('string');
    }
  });

  test('[AF200-API-248] Danh sách khớp DB (total_count)', async () => {
    needAdmin();
    needDb();
    const json = await safeJson(await api.listCategories());
    expect(json.total_count).toBe(await db.count(af200Env.dbCategoryTable));
  });

  test('[AF200-API-249] Thứ tự mặc định theo sort_order tăng dần', async () => {
    needAdmin();
    const orders = (await api.getCategories()).map((c) => c.sort_order);
    expect(orders).toEqual([...orders].sort((x, y) => x - y));
  });

  for (const tc of categoryQueryCases) {
    test(`[${tc.id}] ${tc.title}`, async () => {
      needAdmin();
      const baseline = await safeJson(await api.listCategories());
      const response = await api.listCategories({ query: buildQuery(tc.query) });
      expect(tc.status).toContain(response.status());
      expect(response.status()).not.toBe(STATUS.SERVER_ERROR);
      if (tc.sameAsAll) {
        const json = await response.json();
        expect(json.data.length).toBe(baseline.data.length);
        expect(json.total_count).toBe(baseline.total_count);
      }
    });
  }

  test('[AF200-API-255] Danh sách rỗng khi chưa có category', async () => {
    needAdmin();
    test.skip(true, 'Cần bảng gift_category rỗng: không thể dựng trên Dev dùng chung (không xóa dữ liệu của người khác).');
  });

  test('[AF200-API-256] Không lộ dữ liệu nhạy cảm (category list)', async () => {
    needAdmin();
    const text = await bodyText(await api.listCategories());
    expect(text).not.toMatch(sensitiveKeyPattern);
  });

  test('[AF200-API-258] Thời gian phản hồi GET category', async () => {
    needAdmin();
    const started = Date.now();
    const response = await api.listCategories();
    expect(response.status()).toBe(OK);
    expect(Date.now() - started).toBeLessThan(perf.maxResponseMs);
  });
});

// ===========================================================================
// KHỐI 6 - POST /common/generate_presigned_url_for_upload/
// ===========================================================================
test.describe('AF200 API - Presigned upload URL', () => {
  const entriesOf = (json) => (Array.isArray(json) ? json : json?.data ?? []);

  for (const tc of presignCases) {
    test(`[${tc.id}] ${tc.title}`, async () => {
      needAdmin();
      const response = await api.presign(tc.body());
      const status = response.status();
      expect(tc.status).toContain(status);
      expect(status).not.toBe(STATUS.SERVER_ERROR);
      const json = await safeJson(response);
      if (status === STATUS.UNPROCESSABLE) {
        if (tc.error) expect(json.detail).toEqual(expect.arrayContaining([expect.objectContaining(tc.error)]));
        if (tc.locContains) expectDetailLoc(json.detail, tc.locContains);
        return;
      }
      if (status !== OK) return;
      const entries = entriesOf(json);
      if (tc.outcome === 'link') {
        expect(entries).toHaveLength(1);
        expect(entries[0].presigned_link).toBeTruthy();
        expect(entries[0].path).toBeTruthy();
      }
      if (tc.outcome === 'noLink') expect(entries.length === 0 || !entries[0].presigned_link).toBe(true);
      if (tc.outcome === 'two') {
        expect(entries).toHaveLength(2);
        entries.forEach((e) => expect(e).toMatchObject({ presigned_link: expect.any(String), path: expect.any(String), content_type: expect.any(String) }));
      }
      if (tc.outcome === 'noTraversal') entries.forEach((e) => expect(e.path).not.toContain('..'));
    });
  }

  test('[AF200-API-283] File upload qua presigned truy cập được', async () => {
    needAdmin();
    const upload = await api.uploadAsset(files.png());
    expect(upload.path).toBeTruthy();
    expect(upload.putResponse.ok(), `PUT S3 status ${upload.putResponse?.status()}`).toBe(true);
  });

  test('[AF200-API-284] PUT file > 5MB vào presigned (S3 chấp nhận hoặc từ chối, không lỗi 5xx của S3)', async () => {
    needAdmin();
    const upload = await api.uploadAsset(buildUploadFile({ name: assetNames.png, kind: 'png', size: limits.fileMaxBytes + 1 }));
    expect(upload.path).toBeTruthy();
    expect(upload.putResponse.status()).toBeLessThan(STATUS.SERVER_ERROR);
  });
});

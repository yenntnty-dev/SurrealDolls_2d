// AF500 - GIFT Animation Type (animation_type) - Backend API. Traceability: testcase_api/AF500_api.md (104 ca Auto-API).
// SAFETY (shared Dev): test tự tạo gift tên duy nhất tiền tố QA_ rồi xóa ngay ở afterEach (+ afterAll, quét rác QA_ ở beforeAll) (chỉ gift do chính test tạo). Thiếu credentials -> skip.
// DB chỉ SELECT (Guardrail 8), bật khi có DB_* + AF500_DB_GIFT_TABLE. Hành vi chưa chắc (201 hoặc 400/422) được ghi nhận theo cột Expected.
import { test, expect } from '@playwright/test';
import { AF500API, AF500Db, createApiContext, loginForToken, extractId } from '../../src/api/AF500API.js';
import { env, hasAdminCredentials } from '../../src/config/env.js';
import {
  animationTypes, seedPrefix, credentials, hasAgencyCredentials, hasAf500Db, normalPriceSample,
} from '../../src/test-data/af500Data.js';
import {
  HTTP, REJECT, CREATED_OR_REJECT, fields, filterKeys, nonexistentId, paging, randomKeyword,
  typedBody, normalExtras, expiredToken, garbageToken,
  shutterLow, shutterHigh, contMid,
  createPositiveCases, createRejectCases, missingCategoryCase, emptyBodyCases, createFlexibleCases,
  typeFilterCases, invalidFilterCases, patchCases, patchPathCases,
} from '../../src/test-data/apiAf500Data.js';
import { safeJson, bodyText } from '../../src/utils/helpers.js';
import { CONTENT_TYPES } from '../../src/utils/constants.js';

test.describe.configure({ mode: 'serial' });

let apiContext;
let anon; // client không có token
let api; // client Admin
let db;
let adminToken;
const ctx = { categoryId: undefined };
const seeds = {};
const track = { ids: [], names: [] }; // gift do từng test tạo (dọn ở afterEach)
const seedTrack = { ids: [], names: [] }; // seed dùng chung (dọn ở afterAll)
const seedNames = { prefix: undefined };
let inBeforeAll = false;

const needApi = () => test.skip(!env.apiBaseUrl, 'Thiếu API_BASE_URL / BASE_URL trong .env');
const needAdmin = () => test.skip(!adminToken, 'Thiếu ADMIN_EMAIL / ADMIN_PASSWORD hoặc đăng nhập Admin thất bại');
const needDb = () => test.skip(!db, 'Thiếu cấu hình DB read-only (DB_* và AF500_DB_GIFT_TABLE)');

const giftOf = (body) => body?.data && !Array.isArray(body.data) ? body.data : body;
const totalOf = (body) => body.total_count ?? body.total;
const isNull = (value) => value === null || value === undefined;

/** Tạo gift qua API, ghi nhận để dọn dẹp; trả về { response, body, id }. */
const createTracked = async (payload, options) => {
  if (payload?.name) track.names.push(payload.name);
  const response = await api.createGift(payload, options);
  const body = await safeJson(response);
  const id = extractId(body);
  if (id) track.ids.push(id);
  return { response, body, id };
};

/** Tạo gift và bắt buộc thành công (dùng làm precondition). */
const seedGift = async (payload) => {
  const created = await createTracked(payload);
  expect(created.response.status(), `Precondition: tạo gift ${payload.name}`).toBe(HTTP.CREATED);
  const id = created.id ?? (await api.findByName(payload.name))[0]?.id;
  expect(id).toBeTruthy();
  if (inBeforeAll) { // seed dùng chung: chuyển sang seedTrack để afterEach không xóa
    seedTrack.ids.push(id);
    seedTrack.names.push(payload.name);
    track.ids = track.ids.filter((x) => x !== id);
    track.names = track.names.filter((x) => x !== payload.name);
  }
  return { id, name: payload.name, payload };
};

/** Đối chiếu trạng thái gift qua GET /gift/{id}/ theo `want` (type, price, category, image). */
const expectGiftState = async (id, want) => {
  const response = await api.getGift(id);
  expect(response.status()).toBe(HTTP.OK);
  const gift = giftOf(await response.json());
  if (want.type !== undefined) expect(gift.animation_type).toBe(want.type);
  if (want.price !== undefined) expect(gift.price).toBe(want.price);
  if (want.category === 'null') expect(isNull(gift.category_id)).toBe(true);
  if (want.category === 'ctx' && ctx.categoryId) expect(gift.category_id).toBe(ctx.categoryId);
  if (want.image === 'null') expect(isNull(gift.image)).toBe(true);
  if (want.image === 'set') expect(gift.image || gift.image_path).toBeTruthy();
  return gift;
};

const expectNotCreated = async (name) => {
  expect(await api.findByName(name)).toHaveLength(0);
};

test.beforeAll(async () => {
  apiContext = await createApiContext();
  anon = new AF500API(apiContext);
  if (!hasAdminCredentials()) return;
  adminToken = await loginForToken(apiContext);
  if (!adminToken) return;
  api = new AF500API(apiContext, adminToken);
  if (hasAf500Db()) {
    db = new AF500Db();
    await db.connect().catch(() => { db = undefined; });
  }
  ctx.categoryId = await api.firstCategoryId();
  await api.sweepOrphans(); // rác QA_ của lần chạy bị ngắt trước đó
  inBeforeAll = true;
  // Seed 3 loại gift cho nhóm GET/filter (tên duy nhất theo run)
  seedNames.prefix = seedPrefix();
  seeds.normal = await seedGift(typedBody(animationTypes.normal, normalPriceSample, { name: `${seedNames.prefix}n`, ...normalExtras(ctx) }));
  seeds.shutter = await seedGift(typedBody(animationTypes.shutter, shutterLow, { name: `${seedNames.prefix}s` }));
  seeds.continuous = await seedGift(typedBody(animationTypes.continuous, contMid, { name: `${seedNames.prefix}c` }));
  inBeforeAll = false;
});

test.afterEach(async () => {
  if (!api) return;
  const batch = { ids: track.ids.splice(0), names: track.names.splice(0) };
  await api.cleanup(batch).catch(() => undefined); // idempotent: bỏ qua gift đã xóa
});

test.afterAll(async () => {
  try {
    if (api) {
      await api.cleanup({ ids: [...track.ids, ...seedTrack.ids], names: [...track.names, ...seedTrack.names] });
    }
  } finally {
    if (db) await db.close().catch(() => {});
    await apiContext.dispose();
  }
});

// ===========================================================================
// NHÓM 1 - Authorization / RBAC
// ===========================================================================
test.describe('AF500 API - Authorization & RBAC', () => {
  test('[AF500-API-01] POST /gift/ thiếu Authorization -> 401, không tạo gift', async () => {
    needApi();
    const body = typedBody(animationTypes.shutter, shutterLow);
    track.names.push(body.name);
    const response = await anon.createGift(body);
    expect(response.status()).toBe(HTTP.UNAUTHORIZED);
    if (api) await expectNotCreated(body.name);
  });

  test('[AF500-API-02] POST /gift/ token sai -> 401, không tạo gift', async () => {
    needApi();
    const body = typedBody(animationTypes.shutter, shutterLow);
    track.names.push(body.name);
    const response = await anon.createGift(body, { token: garbageToken() });
    expect(response.status()).toBe(HTTP.UNAUTHORIZED);
    if (api) await expectNotCreated(body.name);
  });

  test('[AF500-API-03] POST /gift/ token hết hạn -> 401, không tạo gift', async () => {
    needApi();
    const body = typedBody(animationTypes.shutter, shutterLow);
    track.names.push(body.name);
    const response = await anon.createGift(body, { token: expiredToken() });
    expect(response.status()).toBe(HTTP.UNAUTHORIZED);
    if (api) await expectNotCreated(body.name);
  });

  test('[AF500-API-04] POST /gift/ role Agency -> 403, không tạo gift', async () => {
    needAdmin();
    test.skip(!hasAgencyCredentials(), 'Thiếu AF500_AGENCY_EMAIL / AF500_AGENCY_PASSWORD');
    const agencyToken = await loginForToken(apiContext, credentials.agencyEmail, credentials.agencyPassword);
    test.skip(!agencyToken, 'Đăng nhập tài khoản Agency thất bại');
    const body = typedBody(animationTypes.shutter, shutterLow);
    track.names.push(body.name);
    const response = await api.createGift(body, { token: agencyToken });
    expect(response.status()).toBe(HTTP.FORBIDDEN);
    await expectNotCreated(body.name);
  });

  test('[AF500-API-05] GET /gift/?animation_type=2 thiếu Authorization -> 401', async () => {
    needApi();
    const response = await anon.listGifts([[filterKeys.type, animationTypes.shutter]], { token: null });
    expect(response.status()).toBe(HTTP.UNAUTHORIZED);
  });

  test('[AF500-API-06] PATCH /gift/{id}/ thiếu Authorization -> 401, gift không đổi', async () => {
    needAdmin();
    const response = await anon.patchGift(seeds.shutter.id, { ...seeds.shutter.payload, price: shutterHigh }, { token: null });
    expect(response.status()).toBe(HTTP.UNAUTHORIZED);
    await expectGiftState(seeds.shutter.id, { type: 2, price: shutterLow });
  });

  test('[AF500-API-07] PATCH /gift/{id}/ role Agency -> 403, gift không đổi', async () => {
    needAdmin();
    test.skip(!hasAgencyCredentials(), 'Thiếu AF500_AGENCY_EMAIL / AF500_AGENCY_PASSWORD');
    const agencyToken = await loginForToken(apiContext, credentials.agencyEmail, credentials.agencyPassword);
    test.skip(!agencyToken, 'Đăng nhập tài khoản Agency thất bại');
    const response = await api.patchGift(seeds.shutter.id, { ...seeds.shutter.payload, price: shutterHigh }, { token: agencyToken });
    expect(response.status()).toBe(HTTP.FORBIDDEN);
    await expectGiftState(seeds.shutter.id, { type: 2, price: shutterLow });
  });
});

// ===========================================================================
// NHÓM 2 - POST /gift/ tạo thành công
// ===========================================================================
test.describe('AF500 API - POST /gift/ tạo thành công', () => {
  for (const row of createPositiveCases) {
    test(`[${row.id}] ${row.title}`, async () => {
      needAdmin();
      const payload = row.build(ctx);
      const { response, id } = await createTracked(payload);
      expect(response.status()).toBe(HTTP.CREATED);
      const giftId = id ?? (await api.findByName(payload.name))[0]?.id;
      expect(giftId).toBeTruthy();
      await expectGiftState(giftId, row.want);
    });
  }
});

// ===========================================================================
// NHÓM 3 - POST /gift/ bị từ chối (Data-Driven)
// ===========================================================================
test.describe('AF500 API - POST /gift/ bị từ chối', () => {
  for (const row of createRejectCases) {
    test(`[${row.id}] ${row.title} -> 400/422, không tạo gift`, async () => {
      needAdmin();
      const payload = row.build(ctx);
      if (payload.name) track.names.push(payload.name);
      const response = await api.createGift(payload);
      expect(row.expected).toContain(response.status());
      if (row.field) expect(await bodyText(response)).toContain(row.field);
      if (payload.name) await expectNotCreated(payload.name);
    });
  }

  test(`[${missingCategoryCase.id}] ${missingCategoryCase.title} -> 400/404/422, không tạo gift`, async () => {
    needAdmin();
    const payload = missingCategoryCase.build(ctx);
    track.names.push(payload.name);
    const response = await api.createGift(payload);
    expect(missingCategoryCase.expected).toContain(response.status());
    await expectNotCreated(payload.name);
  });

  for (const row of emptyBodyCases) {
    test(`[${row.id}] ${row.title} -> 400/422, lỗi required liệt kê field`, async () => {
      needAdmin();
      const response = row.raw
        ? await api.createGiftRaw({ body: undefined, contentType: CONTENT_TYPES.json })
        : await api.createGift({});
      expect(REJECT).toContain(response.status());
      const text = await bodyText(response);
      for (const field of row.requiredFields) expect(text).toContain(field);
    });
  }
});

// ===========================================================================
// NHÓM 4 - POST /gift/ ghi nhận hành vi (201 hoặc 400/422)
// ===========================================================================
test.describe('AF500 API - POST /gift/ ghi nhận hành vi BE', () => {
  for (const row of createFlexibleCases) {
    test(`[${row.id}] ${row.title}`, async () => {
      needAdmin();
      test.skip(row.needsCategory && !ctx.categoryId, 'Không có category nào để kiểm tra (GET /gift/category/ rỗng)');
      const payload = row.build(ctx);
      const { response, id } = await createTracked(payload);
      expect(CREATED_OR_REJECT).toContain(response.status());
      test.info().annotations.push({ type: 'behavior', description: `HTTP ${response.status()}` });
      if (response.status() !== HTTP.CREATED) return;
      expect(response.headers()['content-type']).toContain(CONTENT_TYPES.json); // dữ liệu trả về dạng JSON, không render HTML
      const giftId = id ?? (await api.findByName(payload.name))[0]?.id;
      expect(giftId).toBeTruthy();
      await expectGiftState(giftId, row.created);
    });
  }
});

// ===========================================================================
// NHÓM 5 - GET /gift/ lọc animation_type
// ===========================================================================
test.describe('AF500 API - GET /gift/ filter animation_type', () => {
  for (const row of typeFilterCases) {
    test(`[${row.id}] Lọc animation_type=${row.type} -> chỉ gift cùng loại`, async () => {
      needAdmin();
      const response = await api.listGifts([[filterKeys.type, row.type]]);
      expect(response.status()).toBe(HTTP.OK);
      const { data } = await response.json();
      expect(data.length).toBeGreaterThan(0);
      for (const item of data) expect(item.animation_type).toBe(row.type);
    });
  }

  test('[AF500-API-68] Không truyền animation_type -> trả cả 3 loại, mỗi item có animation_type', async () => {
    needAdmin();
    const response = await api.listGifts({ [filterKeys.keyword]: seedNames.prefix });
    expect(response.status()).toBe(HTTP.OK);
    const { data } = await response.json();
    const types = new Set(data.map((item) => item.animation_type));
    expect([...types].sort()).toEqual(Object.values(animationTypes));
    for (const item of data) expect(item).toHaveProperty(fields.type);
  });

  test('[AF500-API-69] animation_type rỗng -> 200 (không lọc) hoặc 400/422', async () => {
    needAdmin();
    const response = await api.listGifts([[filterKeys.type, '']]);
    expect([HTTP.OK, ...REJECT]).toContain(response.status());
    test.info().annotations.push({ type: 'behavior', description: `HTTP ${response.status()}` });
  });

  for (const row of invalidFilterCases) {
    test(`[${row.id}] animation_type=${row.value} -> 422 lỗi enum`, async () => {
      needAdmin();
      const response = await api.listGifts([[filterKeys.type, row.value]]);
      expect(response.status()).toBe(HTTP.UNPROCESSABLE);
      expect(await bodyText(response)).toContain(fields.type);
    });
  }

  test('[AF500-API-75] Truyền nhiều animation_type -> 200 hoặc 422 (ghi nhận)', async () => {
    needAdmin();
    const response = await api.listGifts([[filterKeys.type, animationTypes.normal], [filterKeys.type, animationTypes.shutter]]);
    expect([HTTP.OK, HTTP.UNPROCESSABLE]).toContain(response.status());
    test.info().annotations.push({ type: 'behavior', description: `HTTP ${response.status()}` });
    if (response.status() === HTTP.OK) {
      const { data } = await response.json();
      for (const item of data) expect([animationTypes.normal, animationTypes.shutter]).toContain(item.animation_type);
    }
  });

  test('[AF500-API-76] animation_type=2 + keyword -> AND, chỉ Shutter có tên khớp', async () => {
    needAdmin();
    const response = await api.listGifts([[filterKeys.type, animationTypes.shutter], [filterKeys.keyword, seeds.shutter.name]]);
    expect(response.status()).toBe(HTTP.OK);
    const { data } = await response.json();
    expect(data.map((item) => item.id)).toContain(seeds.shutter.id);
    for (const item of data) {
      expect(item.animation_type).toBe(animationTypes.shutter);
      expect(item.name).toContain(seeds.shutter.name);
    }
  });

  test('[AF500-API-77] animation_type=3 + status=true -> AND, chỉ Continuous đang công khai', async () => {
    needAdmin();
    const response = await api.listGifts([[filterKeys.type, animationTypes.continuous], [filterKeys.status, true]]);
    expect(response.status()).toBe(HTTP.OK);
    const { data } = await response.json();
    expect(data.length).toBeGreaterThan(0);
    for (const item of data) {
      expect(item.animation_type).toBe(animationTypes.continuous);
      expect(item.status).toBe(true);
    }
  });

  test('[AF500-API-78] animation_type=2 + category -> data rỗng, total=0', async () => {
    needAdmin();
    const response = await api.listGifts([[filterKeys.type, animationTypes.shutter], [filterKeys.category, ctx.categoryId ?? nonexistentId]]);
    expect(response.status()).toBe(HTTP.OK);
    const body = await response.json();
    expect(body.data).toEqual([]);
    expect(totalOf(body)).toBe(0);
  });

  test('[AF500-API-79] animation_type=1 + page=2&items_per_page=10 -> trang 2 chỉ chứa type 1', async () => {
    needAdmin();
    const first = await api.listGifts([[filterKeys.type, animationTypes.normal], [filterKeys.perPage, paging.perPage]]);
    test.skip(totalOf(await first.json()) <= paging.perPage, 'Không đủ > 10 gift type 1 để có trang 2');
    const response = await api.listGifts([[filterKeys.type, animationTypes.normal], [filterKeys.page, paging.page], [filterKeys.perPage, paging.perPage]]);
    expect(response.status()).toBe(HTTP.OK);
    const body = await response.json();
    expect(body.data.length).toBeGreaterThan(0);
    for (const item of body.data) expect(item.animation_type).toBe(animationTypes.normal);
    expect(totalOf(body)).toBeGreaterThan(paging.perPage);
  });

  test('[AF500-API-80] animation_type của item thuộc {1,2,3} và khớp DB', async () => {
    needAdmin();
    const response = await api.listGifts({ [filterKeys.keyword]: seedNames.prefix });
    expect(response.status()).toBe(HTTP.OK);
    const { data } = await response.json();
    expect(data.length).toBeGreaterThan(0);
    for (const item of data) expect(Object.values(animationTypes)).toContain(item.animation_type);
    if (db) {
      const rows = await db.getAnimationTypesByIds(data.map((item) => item.id));
      const byId = new Map(rows.map((row) => [row.id, row.animation_type]));
      for (const item of data) expect(byId.get(item.id)).toBe(item.animation_type);
    }
  });

  test('[AF500-API-81] Gift Shutter có category_id null', async () => {
    needAdmin();
    const response = await api.listGifts([[filterKeys.type, animationTypes.shutter], [filterKeys.keyword, seeds.shutter.name]]);
    expect(response.status()).toBe(HTTP.OK);
    const { data } = await response.json();
    expect(data.length).toBeGreaterThan(0);
    for (const item of data) {
      expect(isNull(item.category_id)).toBe(true);
      expect(isNull(item.category)).toBe(true);
    }
  });

  test('[AF500-API-82] Lọc type không có dữ liệu -> data=[], total=0', async () => {
    needAdmin();
    const response = await api.listGifts([[filterKeys.type, animationTypes.continuous], [filterKeys.keyword, randomKeyword()]]);
    expect(response.status()).toBe(HTTP.OK);
    const body = await response.json();
    expect(body.data).toEqual([]);
    expect(totalOf(body)).toBe(0);
  });

  test('[AF500-API-83] GET /gift/{id}/ trả animation_type, price, category_id null, image null', async () => {
    needAdmin();
    const response = await api.getGift(seeds.shutter.id);
    expect(response.status()).toBe(HTTP.OK);
    const gift = giftOf(await response.json());
    expect(gift.animation_type).toBe(animationTypes.shutter);
    expect(gift.price).toBe(shutterLow);
    expect(isNull(gift.category_id)).toBe(true);
    expect(isNull(gift.image)).toBe(true);
  });
});

// ===========================================================================
// NHÓM 6 - PATCH /gift/{id}/
// ===========================================================================
test.describe('AF500 API - PATCH /gift/{id}/', () => {
  for (const row of patchCases) {
    test(`[${row.id}] ${row.title} -> ${row.expected.join('/')}`, async () => {
      needAdmin();
      const sourceBody = typedBody(row.source.type, row.source.price, row.source.extras ? normalExtras(ctx) : {});
      const { id } = await seedGift(sourceBody);
      const response = await api.patchGift(id, row.patch(sourceBody, ctx));
      expect(row.expected).toContain(response.status());
      await expectGiftState(id, row.after); // thành công -> trạng thái mới; bị từ chối -> DB giữ nguyên
    });
  }

  for (const row of patchPathCases) {
    test(`[${row.id}] ${row.title} -> ${row.expected.join('/')}`, async () => {
      needAdmin();
      const response = await api.patchGift(row.pathId(), typedBody(animationTypes.shutter, shutterLow));
      expect(row.expected).toContain(response.status());
    });
  }

  test('[AF500-API-102] PATCH 2 lần cùng payload Shutter giá 5000 -> cả 2 lần 200, dữ liệu không đổi', async () => {
    needAdmin();
    const sourceBody = typedBody(animationTypes.shutter, shutterLow);
    const { id } = await seedGift(sourceBody);
    const first = await api.patchGift(id, sourceBody);
    const second = await api.patchGift(id, sourceBody);
    expect(first.status()).toBe(HTTP.OK);
    expect(second.status()).toBe(HTTP.OK);
    await expectGiftState(id, { type: 2, price: shutterLow, category: 'null' });
  });
});

// ===========================================================================
// NHÓM 7 - Đối soát DB (read-only SELECT)
// ===========================================================================
test.describe('AF500 API - DB read-only', () => {
  test('[AF500-API-103] Gift Shutter lưu category_id/image null trong DB', async () => {
    needAdmin();
    needDb();
    const payload = typedBody(animationTypes.shutter, shutterLow);
    const { response, id } = await createTracked(payload);
    expect(response.status()).toBe(HTTP.CREATED);
    const giftId = id ?? (await api.findByName(payload.name))[0]?.id;
    const row = await db.getGiftById(giftId);
    expect(row.animation_type).toBe(animationTypes.shutter);
    expect(isNull(row.category_id)).toBe(true);
    expect(isNull(row.image)).toBe(true);
  });

  test('[AF500-API-104] total của GET /gift/?animation_type=2 khớp COUNT trong DB', async () => {
    needAdmin();
    needDb();
    const response = await api.listGifts([[filterKeys.type, animationTypes.shutter]]);
    expect(response.status()).toBe(HTTP.OK);
    expect(totalOf(await response.json())).toBe(await db.countByAnimationType(animationTypes.shutter));
  });
});

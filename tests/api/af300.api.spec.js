// AF300 - Gift Update / Delete (API). Traceability: testcase_api/AF300_api.md (180 ca Auto-API).
// Vòng đời khép kín: mọi ca ghi dữ liệu tự tạo gift/category tên `QA_<token>`, thao tác (tìm/sửa/xóa) đúng bản ghi đó rồi dọn ngay trong afterEach
// (afterAll là lưới an toàn; beforeAll quét rác `QA_` của lần chạy bị ngắt). Không PATCH/DELETE dữ liệu gốc; category chỉ đọc.
// Ca cần token Agency / token hết hạn / DB read-only / category đã xóa / gift có lịch sử mua: skip khi thiếu cấu hình.
import { test, expect } from '@playwright/test';
import { AF300API } from '../../src/api/AF300API.js';
import { DbHelper } from '../../src/utils/db.helper.js';
import { env, hasAdminCredentials } from '../../src/config/env.js';
import { HTTP_METHODS } from '../../src/utils/constants.js';
import { safeJson, bodyText, shortId } from '../../src/utils/helpers.js';
import { fileDefaults, animation } from '../../src/test-data/af300Data.js';
import {
  HTTP, tokens, dbNames, hasAf300DbConfig, apiPaths, fields, giftResponseKeys, comparableFields, patterns, sensitiveCreatorKeys,
  p95LimitMs, performance, concurrency, applyBody, resolveValue, getPathCases, getAuthCases, methodCases, patchCases, patchPathCases,
  patchAuthCases, patchRawCases, deletePathCases, deleteAuthCases, categoryCreateCases, listKeys, categoryItemKeys, messageKey,
  newCategoryName, categoryListPageSize,
} from '../../src/test-data/apiAf300Data.js';

test.describe.configure({ mode: 'serial' });

const needAdmin = () => test.skip(!hasAdminCredentials(), 'Thiếu ADMIN_EMAIL / ADMIN_PASSWORD trong .env');
const needDb = () => test.skip(!hasAf300DbConfig(), 'Thiếu cấu hình DB read-only (DB_HOST/PORT/NAME/USER)');

let api;
let cat; // { A:{id,name}, B:{id,name} }
const fx = {}; // fixture đã seed: G1..G6
let deleted; // { giftId, categoryId }

const getPath = (object, path) => path.split('.').reduce((acc, key) => (acc == null ? acc : acc[key]), object);
const pick = (object, keys) => Object.fromEntries(keys.map((key) => [key, object?.[key]]));
const ctxOf = () => ({ cat, fx, deleted, fresh: { name: newCategoryName() } });

const ensure = async (key) => {
  if (!fx[key]) fx[key] = await api.seedGift(key, cat);
  return fx[key];
};

const snapshot = async (id) => pick(await api.getGiftJson(id), comparableFields);

const ident = (name) => {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new Error(`Invalid SQL identifier: ${name}`);
  return `"${name}"`;
};

/** Truy vấn DB read-only (SELECT) - Guardrail 8; kết nối SSL + timeout trong DbHelper. */
const queryDb = async (sql, params = []) => {
  const db = new DbHelper();
  await db.connect();
  try {
    const { rows } = await db.client.query(sql, params);
    return rows;
  } finally {
    await db.close();
  }
};

const detailOf = async (response) => {
  const body = await safeJson(response);
  return Array.isArray(body?.detail) ? body.detail : [];
};

const expectDetailMatches = (detail, { loc, type }) => {
  const hit = detail.some((item) => (!loc || JSON.stringify(item.loc) === JSON.stringify(loc)) && (!type || item.type === type));
  expect(hit, `detail ${JSON.stringify(detail)} phải chứa loc=${JSON.stringify(loc)} type=${type}`).toBe(true);
};

const expectNoServerError = (response) => expect(response.status()).toBeLessThan(HTTP.SERVER_ERROR);

const countGiftsByName = async (name) => {
  let total = 0;
  for (let page = 1; page <= 50; page += 1) {
    const body = await safeJson(await api.listGifts({ [listKeys.page]: page, [listKeys.perPage]: 100 }));
    total += (body?.[listKeys.data] ?? []).filter((row) => row.name === name).length;
    if (!body?.[listKeys.hasMore]) break;
  }
  return total;
};

const p95 = (values) => [...values].sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1];

test.beforeAll(async () => {
  if (!hasAdminCredentials()) return;
  api = await AF300API.create();
  await api.sweepOrphans();
  cat = await api.ensureCategories();
  deleted = { giftId: (await api.seedDeletedGift(cat)).id, categoryId: tokens.deletedCategoryId };
});

// Dọn ngay sau từng ca: xóa gift/category do ca tạo; reset fixture cache để ca sau tự seed bản ghi riêng.
test.afterEach(async () => {
  if (!api) return;
  await api.cleanup();
  for (const key of Object.keys(fx)) delete fx[key];
});

test.afterAll(async () => {
  if (!api) return;
  await api.finalCleanup();
  await api.dispose();
});

// ===========================================================================
// 1. GET /gift/{gift_id}/
// ===========================================================================
test.describe('AF300 API - GET /gift/{gift_id}/', () => {
  test('[AF300-API-001] [PATH-001] GET ID hợp lệ của G1 trả về đúng dữ liệu gift', async () => {
    needAdmin();
    const g1 = await ensure('G1');
    const response = await api.getGift(g1.id);
    expect(response.status()).toBe(HTTP.OK);
    const body = await response.json();
    expect(body).toMatchObject({
      id: g1.id, name: g1.name, icon_name: fileDefaults.iconName, image_name: fileDefaults.imageName, status: g1.spec.status,
      sort_order: g1.spec.sort, price: g1.spec.price, category_id: cat.A.id, animation_type: animation.normal,
    });
  });

  test('[AF300-API-002] [RESP-010] GET dữ liệu response khớp 100% bản ghi DB (READ-ONLY)', async () => {
    needAdmin();
    needDb();
    const g1 = await ensure('G1');
    const body = await (await api.getGift(g1.id)).json();
    const columns = ['id', 'name', 'icon', 'icon_name', 'image', 'image_name', 'status', 'sort_order', 'price', 'category_id', 'animation_type'];
    const [row] = await queryDb(`SELECT ${columns.map(ident).join(', ')} FROM ${ident(dbNames.giftTable)} WHERE id = $1`, [g1.id]);
    expect(row, 'Không có bản ghi DB').toBeTruthy();
    expect(pick(body, columns)).toEqual(pick(row, columns));
  });

  test('[AF300-API-003] [RESP-001] GET response có đủ và đúng tên field theo GiftResponse', async () => {
    needAdmin();
    const body = await (await api.getGift((await ensure('G1')).id)).json();
    expect(Object.keys(body).sort()).toEqual(expect.arrayContaining([...giftResponseKeys].sort()));
    expect(Object.keys(body)).not.toContain(dbNames.deletedColumn);
  });

  test('[AF300-API-004] [RESP-002] GET kiểu dữ liệu từng field đúng schema', async () => {
    needAdmin();
    const body = await (await api.getGift((await ensure('G1')).id)).json();
    ['id', 'price', 'sort_order', 'animation_type'].forEach((key) => expect(Number.isInteger(body[key]), key).toBe(true));
    expect(typeof body.status).toBe('boolean');
    expect(Number.isInteger(body.category_id) || body.category_id === null).toBe(true);
    expect(typeof body.created_at).toBe('string');
    expect(Number.isNaN(Date.parse(body.created_at))).toBe(false);
  });

  test('[AF300-API-005] [RESP-008] GET created_at / updated_at theo ISO 8601 có timezone', async () => {
    needAdmin();
    const body = await (await api.getGift((await ensure('G1')).id)).json();
    expect(body.created_at).toMatch(patterns.iso8601);
    if (body.updated_at) expect(body.updated_at).toMatch(patterns.iso8601);
  });

  test('[AF300-API-006] [RESP-004] GET gift シャッター演出 G3 trả field rỗng dạng null (không bỏ key)', async () => {
    needAdmin();
    const body = await (await api.getGift((await ensure('G3')).id)).json();
    ['image', 'image_name', 'image_path', 'category_id', 'category'].forEach((key) => {
      expect(Object.keys(body), `thiếu key ${key}`).toContain(key);
      expect(body[key]).toBeNull();
    });
  });

  test('[AF300-API-007] [BIZ-01] GET object category nhất quán với category_id', async () => {
    needAdmin();
    const body = await (await api.getGift((await ensure('G1')).id)).json();
    expect(body.category.id).toBe(body.category_id);
    expect(body.category_id).toBe(cat.A.id);
    expect(body.category.name).toBe(cat.A.name);
  });

  test('[AF300-API-008] [BIZ-02] GET gift 非公開 G2 trả status=false', async () => {
    needAdmin();
    const body = await (await api.getGift((await ensure('G2')).id)).json();
    expect(body.status).toBe(false);
    expect(body.category_id).toBeNull();
  });

  test('[AF300-API-009] [BIZ-02] GET gift 継続演出 G5 trả animation_type=3', async () => {
    needAdmin();
    const body = await (await api.getGift((await ensure('G5')).id)).json();
    expect(body.animation_type).toBe(animation.continuous);
    expect(body.price).toBe(fx.G5.spec.price);
    expect(body.category_id).toBeNull();
  });

  test('[AF300-API-010] [BIZ-02] GET creator / created_by phản ánh admin đã tạo gift', async () => {
    needAdmin();
    const body = await (await api.getGift((await ensure('G1')).id)).json();
    expect(Number.isInteger(body.created_by)).toBe(true);
    expect(body.creator).toBeTruthy();
    expect(body.creator.email.toLowerCase()).toBe(env.adminEmail.toLowerCase());
    expect(typeof body.creator.display_name).toBe('string');
  });

  test('[AF300-API-011] [RESP-015] GET response không lộ dữ liệu nhạy cảm của admin tạo gift', async () => {
    needAdmin();
    const body = await (await api.getGift((await ensure('G1')).id)).json();
    expect(Object.keys(body.creator).sort()).toEqual(['display_name', 'email']);
    sensitiveCreatorKeys.forEach((key) => expect(Object.keys(body.creator)).not.toContain(key));
    expect(JSON.stringify(body)).not.toMatch(patterns.sensitiveKey);
  });

  test('[AF300-API-012] [BIZ-03] GET icon_path / image_path là URL xem được ảnh', async () => {
    needAdmin();
    const body = await (await api.getGift((await ensure('G1')).id)).json();
    expect(body.icon_path).toBeTruthy();
    expect(body.image_path).toBeTruthy();
    const icon = await api.anonContext.fetch(body.icon_path);
    expect(icon.status()).toBe(HTTP.OK);
    expect(icon.headers()['content-type']).toMatch(/^image\/png/);
    const image = await api.anonContext.fetch(body.image_path);
    expect(image.status()).toBe(HTTP.OK);
    expect(image.headers()['content-type']).toMatch(/^image\/gif/);
  });

  test('[AF300-API-013] [RESP-005] GET header Content-Type của response', async () => {
    needAdmin();
    const response = await api.getGift((await ensure('G1')).id);
    expect(response.status()).toBe(HTTP.OK);
    expect(response.headers()['content-type']).toMatch(/application\/json/);
  });

  for (const tc of getPathCases) {
    test(`[${tc.id}] [${tc.vp}] GET ${tc.title}`, async () => {
      needAdmin();
      await ensure('G1');
      const response = await api.getGift(tc.seg(ctxOf()));
      expect(tc.expected).toContain(response.status());
      expectNoServerError(response);
      if (tc.loc || tc.type) expectDetailMatches(await detailOf(response), tc);
      if (response.status() === HTTP.UNPROCESSABLE && tc.id.endsWith('021')) {
        expect(await bodyText(response)).not.toContain(fx.G1.name);
      }
    });
  }

  test('[AF300-API-022] [PATH-015] GET thừa segment trong path', async () => {
    needAdmin();
    const g1 = await ensure('G1');
    const response = await api.getGift(`${g1.id}/${shortId(3)}`);
    expect(response.status()).toBe(HTTP.NOT_FOUND);
    expect(await safeJson(response)).toBeTruthy();
  });

  for (const tc of getAuthCases) {
    test(`[${tc.id}] [${tc.vp}] GET ${tc.title}`, async () => {
      needAdmin();
      const g1 = await ensure('G1');
      const response = await api.getGift(g1.id, { auth: tc.auth(api.token) });
      expect(tc.expected).toContain(response.status());
      expect(await bodyText(response)).not.toContain(g1.name);
    });
  }

  test('[AF300-API-028] [AUTH-009] GET token hết hạn', async () => {
    needAdmin();
    test.skip(!tokens.expired, 'Thiếu AF300_EXPIRED_TOKEN');
    const g1 = await ensure('G1');
    const response = await api.getGift(g1.id, { auth: api.bearer(tokens.expired) });
    expect(response.status()).toBe(HTTP.UNAUTHORIZED);
    expect(await bodyText(response)).not.toContain(g1.name);
  });

  test('[AF300-API-029] [AUTH-016] GET token truyền qua URL không được chấp nhận', async () => {
    needAdmin();
    const g1 = await ensure('G1');
    const response = await api.getGift(g1.id, { auth: null, params: { access_token: api.token } });
    expect(response.status()).toBe(HTTP.UNAUTHORIZED);
  });

  test('[AF300-API-030] [PERM-002] GET token Agency gọi API admin', async () => {
    needAdmin();
    test.skip(!tokens.agency, 'Thiếu AF300_AGENCY_TOKEN');
    const g1 = await ensure('G1');
    const response = await api.getGift(g1.id, { auth: api.bearer(tokens.agency) });
    expect(response.status()).toBe(HTTP.FORBIDDEN);
    expect(await bodyText(response)).not.toContain(g1.name);
  });

  for (const tc of methodCases) {
    test(`[${tc.id}] [${tc.vp}] GET-endpoint ${tc.title}`, async () => {
      needAdmin();
      const g1 = await ensure('G1');
      const before = await snapshot(g1.id);
      const response = await api.send(tc.method, apiPaths.gift(g1.id), { data: {} });
      expect(response.status()).toBe(HTTP.METHOD_NOT_ALLOWED);
      const allow = (response.headers().allow ?? '').toUpperCase();
      expect(allow).toContain(HTTP_METHODS.GET);
      expect(await snapshot(g1.id)).toEqual(before);
    });
  }

  test('[AF300-API-033] [CT-001] GET không có Content-Type', async () => {
    needAdmin();
    const response = await api.getGift((await ensure('G1')).id, { headers: {} });
    expect(response.status()).toBe(HTTP.OK);
  });

  test('[AF300-API-034] [RESP-016] GET lỗi không lộ stack trace', async () => {
    needAdmin();
    const response = await api.getGift('abc');
    expect(response.status()).toBe(HTTP.UNPROCESSABLE);
    const body = await safeJson(response);
    expect(Object.keys(body)).toEqual([messageKey]);
    expect(JSON.stringify(body)).not.toMatch(patterns.stackTrace);
  });

  test('[AF300-API-035] [RESP-013] GET format body lỗi 422', async () => {
    needAdmin();
    const response = await api.getGift('abc');
    expect(response.status()).toBe(HTTP.UNPROCESSABLE);
    const body = await response.json();
    expect(Array.isArray(body.detail)).toBe(true);
    body.detail.forEach((item) => {
      expect(Array.isArray(item.loc)).toBe(true);
      expect(typeof item.msg).toBe('string');
      expect(typeof item.type).toBe('string');
    });
  });

  test('[AF300-API-036] [NFR-001] GET thời gian phản hồi bình thường (p95)', async () => {
    needAdmin();
    const g1 = await ensure('G1');
    const durations = [];
    for (let i = 0; i < performance.samples; i += 1) {
      const started = Date.now();
      const response = await api.getGift(g1.id);
      durations.push(Date.now() - started);
      expect(response.status()).toBe(HTTP.OK);
    }
    expect(p95(durations)).toBeLessThan(p95LimitMs);
  });

  test('[AF300-API-037] [NFR-005] GET 50 request đồng thời', async () => {
    needAdmin();
    const g1 = await ensure('G1');
    const responses = await Promise.all(Array.from({ length: performance.parallelGet }, () => api.getGift(g1.id)));
    const bodies = await Promise.all(responses.map((r) => r.json()));
    responses.forEach((r) => expect(r.status()).toBe(HTTP.OK));
    bodies.forEach((b) => expect(b.id).toBe(g1.id));
  });
});

// ===========================================================================
// 2. PATCH /gift/{gift_id}/
// ===========================================================================
test.describe('AF300 API - PATCH /gift/{gift_id}/', () => {
  const touched = new Set();

  // Không cần khôi phục baseline: afterEach gốc xóa toàn bộ gift của ca và reset fixture cache.

  const prepare = async (key = 'G1') => {
    const gift = await ensure(key);
    await ensure('G2');
    touched.add(key);
    return gift;
  };

  for (const tc of patchCases) {
    test(`[${tc.id}] [${tc.vp}] PATCH ${tc.title}`, async () => {
      needAdmin();
      if (tc.needs) test.skip(!tokens[tc.needs], `Thiếu cấu hình ${tc.needs} (AF300_DELETED_CATEGORY_ID)`);
      const gift = await prepare(tc.fixture);
      const c = ctxOf();
      const body = applyBody(gift.body, { set: resolveValue(tc.set ?? {}, c), omit: tc.omit, extra: resolveValue(tc.extra ?? {}, c) });
      const before = await snapshot(gift.id);
      const otherBefore = tc.otherUnchanged ? await snapshot(fx[tc.otherUnchanged].id) : undefined;
      const createdBefore = tc.createdUnchanged ? (await api.getGiftJson(gift.id)) : undefined;

      const response = await api.patchGift(gift.id, body);
      expect(tc.expected, `status thực tế ${response.status()}`).toContain(response.status());
      expectNoServerError(response);
      const ok = response.status() === HTTP.OK;

      if (tc.messageBody && ok) {
        const json = await response.json();
        expect(typeof json[messageKey]).toBe('string');
        expect(Object.keys(json)).toEqual([messageKey]);
      }
      if (!ok && (tc.loc || tc.type)) expectDetailMatches(await detailOf(response), tc);
      if (tc.noStack) expect(JSON.stringify(await safeJson(response))).not.toMatch(patterns.stackTrace);

      const after = await api.getGiftJson(gift.id);
      const expectedAfter = { ...(ok ? tc.after : undefined), ...(ok ? tc.afterIfOk : undefined) };
      for (const [path, value] of Object.entries(expectedAfter)) {
        expect(getPath(after, path), `field ${path}`).toEqual(resolveValue(value, c));
      }
      for (const [path, options] of Object.entries(ok ? { ...tc.afterAny, ...tc.afterAnyIfOk } : {})) {
        expect(options.map((option) => resolveValue(option, c)), `field ${path}`).toContainEqual(getPath(after, path));
      }
      if (tc.unchanged || !ok) expect(pick(after, comparableFields)).toEqual(before);
      if (tc.otherUnchanged) expect(await snapshot(fx[tc.otherUnchanged].id)).toEqual(otherBefore);
      if (tc.createdUnchanged) {
        expect(after.created_at).toBe(createdBefore.created_at);
        expect(after.created_by).toBe(createdBefore.created_by);
      }
    });
  }

  test('[AF300-API-048] [RESP-010] PATCH DB khớp payload sau khi lưu', async () => {
    needAdmin();
    needDb();
    const gift = await prepare();
    const set = { [fields.name]: `${gift.name}改`, [fields.sortOrder]: 12, [fields.price]: 15000 };
    const response = await api.patchGift(gift.id, applyBody(gift.body, { set }));
    expect(response.status()).toBe(HTTP.OK);
    const columns = [fields.name, fields.sortOrder, fields.price, fields.status, fields.categoryId];
    const [row] = await queryDb(`SELECT ${columns.map(ident).join(', ')} FROM ${ident(dbNames.giftTable)} WHERE id = $1`, [gift.id]);
    expect(row).toMatchObject({ ...pick(gift.body, columns), ...set });
    expect(Number.isInteger(row[fields.price])).toBe(true);
  });

  test('[AF300-API-049] [UPD-001] PATCH updated_at đổi, created_at/created_by không đổi', async () => {
    needAdmin();
    needDb();
    const gift = await prepare();
    const columns = [dbNames.createdColumn, dbNames.createdByColumn, dbNames.updatedColumn].map(ident).join(', ');
    const sql = `SELECT ${columns} FROM ${ident(dbNames.giftTable)} WHERE id = $1`;
    const [before] = await queryDb(sql, [gift.id]);
    const response = await api.patchGift(gift.id, applyBody(gift.body, { set: { [fields.name]: `${gift.name}改` } }));
    expect(response.status()).toBe(HTTP.OK);
    const [after] = await queryDb(sql, [gift.id]);
    expect(after[dbNames.createdColumn]).toEqual(before[dbNames.createdColumn]);
    expect(after[dbNames.createdByColumn]).toEqual(before[dbNames.createdByColumn]);
    expect(new Date(after[dbNames.updatedColumn]).getTime()).toBeGreaterThan(new Date(before[dbNames.updatedColumn] ?? 0).getTime());
  });

  test('[AF300-API-050] [UPD-007] PATCH gửi cùng body 5 lần (idempotent)', async () => {
    needAdmin();
    const gift = await prepare();
    const body = applyBody(gift.body, { set: { [fields.name]: `${gift.name}改` } });
    for (let i = 0; i < 5; i += 1) expect((await api.patchGift(gift.id, body)).status()).toBe(HTTP.OK);
    expect(pick(await api.getGiftJson(gift.id), comparableFields)).toEqual(body);
  });

  for (const tc of patchPathCases) {
    test(`[${tc.id}] [${tc.vp}] PATCH ${tc.title}`, async () => {
      needAdmin();
      const gift = await prepare();
      const before = await snapshot(gift.id);
      const response = await api.patchGift(tc.seg(ctxOf()), gift.body);
      expect(tc.expected).toContain(response.status());
      expectNoServerError(response);
      if (tc.loc || tc.type) expectDetailMatches(await detailOf(response), tc);
      expect(await snapshot(gift.id)).toEqual(before);
    });
  }

  for (const tc of patchAuthCases) {
    test(`[${tc.id}] [${tc.vp}] PATCH ${tc.title}`, async () => {
      needAdmin();
      if (tc.needs) test.skip(!tokens[tc.needs], `Thiếu token ${tc.needs} (AF300_${tc.needs.toUpperCase()}_TOKEN)`);
      const gift = await prepare();
      const before = await snapshot(gift.id);
      const body = tc.name ? applyBody(gift.body, { set: { [fields.name]: tc.name } }) : gift.body;
      const response = await api.patchGift(gift.id, body, { auth: tc.auth() });
      expect(tc.expected).toContain(response.status());
      expect(await snapshot(gift.id)).toEqual(before);
    });
  }

  for (const tc of patchRawCases) {
    test(`[${tc.id}] [${tc.vp}] PATCH ${tc.title}`, async () => {
      needAdmin();
      const gift = await prepare();
      const before = await snapshot(gift.id);
      const response = await api.send(HTTP_METHODS.PATCH, apiPaths.gift(gift.id), { data: tc.body(gift.body), contentType: tc.contentType });
      expect(tc.expected).toContain(response.status());
      expectNoServerError(response);
      if (response.status() !== HTTP.OK) {
        if (tc.type) expectDetailMatches(await detailOf(response), tc);
        expect(await snapshot(gift.id)).toEqual(before);
      }
      if (tc.missingKeys) {
        const detail = await detailOf(response);
        tc.missingKeys.forEach((key) => expect(detail.some((item) => item.loc?.includes(key)), `thiếu báo lỗi cho ${key}`).toBe(true));
      }
    });
  }

  test('[AF300-API-138] [UPD-014] PATCH 2 admin cùng PATCH G1 (last-write-wins)', async () => {
    needAdmin();
    const gift = await prepare();
    const bodyA = applyBody(gift.body, { set: { [fields.name]: concurrency.nameA } });
    const bodyB = applyBody(gift.body, { set: { [fields.price]: concurrency.priceB } });
    const [a, b] = await Promise.all([api.patchGift(gift.id, bodyA), api.patchGift(gift.id, bodyB)]);
    expect(a.status()).toBe(HTTP.OK);
    expect(b.status()).toBe(HTTP.OK);
    const final = pick(await api.getGiftJson(gift.id), comparableFields);
    expect([bodyA, bodyB]).toContainEqual(final);
  });

  test('[AF300-API-139] [NFR-005] PATCH 10 request giống nhau đồng thời (double submit)', async () => {
    needAdmin();
    const gift = await prepare();
    const renamed = `${gift.name}改`;
    const body = applyBody(gift.body, { set: { [fields.name]: renamed } });
    const responses = await Promise.all(Array.from({ length: performance.parallelPatch }, () => api.patchGift(gift.id, body)));
    responses.forEach((r) => expect(r.status()).toBe(HTTP.OK));
    expect(await countGiftsByName(renamed)).toBe(1);
  });

  test('[AF300-API-140] [UPD-003] PATCH khi gift vừa bị DELETE', async () => {
    needAdmin();
    const target = await api.seedGift('G4', cat);
    const [patch, remove] = await Promise.all([api.patchGift(target.id, target.body), api.deleteGift(target.id)]);
    expect(remove.status()).toBe(HTTP.OK);
    expect([HTTP.OK, HTTP.NOT_FOUND]).toContain(patch.status());
    expect((await api.getGift(target.id)).status()).toBe(HTTP.NOT_FOUND); // không bị tạo lại
  });
});

// ===========================================================================
// 3. DELETE /gift/{gift_id}/  (mỗi ca tự seed gift riêng)
// ===========================================================================
test.describe('AF300 API - DELETE /gift/{gift_id}/', () => {
  const seed = (key = 'G4', overrides) => api.seedGift(key, cat, overrides);

  test('[AF300-API-143] [DEL-001] DELETE xóa gift tồn tại', async () => {
    needAdmin();
    const target = await seed();
    const response = await api.deleteGift(target.id);
    expect(response.status()).toBe(HTTP.OK);
    expect(typeof (await response.json())[messageKey]).toBe('string');
  });

  test('[AF300-API-144] [DEL-002] DELETE gift đã xóa không còn truy xuất được', async () => {
    needAdmin();
    const target = await seed();
    expect((await api.deleteGift(target.id)).status()).toBe(HTTP.OK);
    const response = await api.getGift(target.id);
    expect(response.status()).toBe(HTTP.NOT_FOUND);
    expect(await bodyText(response)).not.toContain(target.name);
  });

  test('[AF300-API-145] [BIZ-29] DELETE xóa mềm: bản ghi còn trong DB', async () => {
    needAdmin();
    needDb();
    const target = await seed();
    expect((await api.deleteGift(target.id)).status()).toBe(HTTP.OK);
    const rows = await queryDb(`SELECT id, ${ident(dbNames.deletedColumn)} AS deleted_at FROM ${ident(dbNames.giftTable)} WHERE id = $1`, [target.id]);
    expect(rows).toHaveLength(1);
    expect(rows[0].deleted_at).not.toBeNull();
  });

  test('[AF300-API-146] [DEL-008] DELETE gift đã xóa không có trong danh sách', async () => {
    needAdmin();
    const target = await seed();
    const listBefore = await safeJson(await api.listGifts({ [listKeys.page]: 1, [listKeys.perPage]: 1 }));
    expect((await api.deleteGift(target.id)).status()).toBe(HTTP.OK);
    const listAfter = await safeJson(await api.listGifts({ [listKeys.page]: 1, [listKeys.perPage]: 1 }));
    expect(listAfter[listKeys.total]).toBe(listBefore[listKeys.total] - 1);
    expect(await countGiftsByName(target.name)).toBe(0);
  });

  test('[AF300-API-147] [DEL-003] DELETE xóa lần 2 cùng ID', async () => {
    needAdmin();
    const target = await seed();
    expect((await api.deleteGift(target.id)).status()).toBe(HTTP.OK);
    const second = await api.deleteGift(target.id);
    expect(second.status()).toBe(HTTP.NOT_FOUND);
  });

  for (const tc of deletePathCases) {
    test(`[${tc.id}] [${tc.vp}] DELETE ${tc.title}`, async () => {
      needAdmin();
      const total = (await safeJson(await api.listGifts({ [listKeys.page]: 1, [listKeys.perPage]: 1 })))[listKeys.total];
      const response = await api.deleteGift(tc.seg(ctxOf()));
      expect(tc.expected).toContain(response.status());
      expectNoServerError(response);
      if (tc.type) expectDetailMatches(await detailOf(response), tc);
      const after = (await safeJson(await api.listGifts({ [listKeys.page]: 1, [listKeys.perPage]: 1 })))[listKeys.total];
      expect(after).toBe(total);
    });
  }

  test('[AF300-API-153] [DEL-007] DELETE trên collection', async () => {
    needAdmin();
    const target = await seed();
    const response = await api.send(HTTP_METHODS.DELETE, apiPaths.giftCollection());
    expect(response.status()).toBe(HTTP.METHOD_NOT_ALLOWED);
    expect((await api.getGift(target.id)).status()).toBe(HTTP.OK);
  });

  for (const tc of deleteAuthCases) {
    test(`[${tc.id}] [${tc.vp}] DELETE ${tc.title}`, async () => {
      needAdmin();
      if (tc.needs) test.skip(!tokens[tc.needs], `Thiếu token ${tc.needs} (AF300_${tc.needs.toUpperCase()}_TOKEN)`);
      const target = await seed();
      const response = await api.deleteGift(target.id, { auth: tc.auth() });
      expect(tc.expected).toContain(response.status());
      expect((await api.getGift(target.id)).status()).toBe(HTTP.OK);
    });
  }

  test('[AF300-API-158] [DEL-006] DELETE xóa gift đã có lịch sử mua (G6)', async () => {
    needAdmin();
    needDb();
    const purchasedId = (process.env.AF300_PURCHASED_GIFT_ID ?? '').trim();
    test.skip(!purchasedId || !dbNames.purchaseTable, 'Blocked: cần gift G6 đã có lịch sử mua (tạo từ app viewer) - AF300_PURCHASED_GIFT_ID, AF300_DB_PURCHASE_TABLE');
    const purchaseSql = `SELECT count(*)::int AS total FROM ${ident(dbNames.purchaseTable)} WHERE ${ident(dbNames.purchaseGiftColumn)} = $1`;
    const [before] = await queryDb(purchaseSql, [purchasedId]);
    expect((await api.deleteGift(purchasedId)).status()).toBe(HTTP.OK);
    const [after] = await queryDb(purchaseSql, [purchasedId]);
    expect(after.total).toBe(before.total);
    expect(after.total).toBeGreaterThan(0);
    const rows = await queryDb(`SELECT ${ident(dbNames.deletedColumn)} AS deleted_at FROM ${ident(dbNames.giftTable)} WHERE id = $1`, [purchasedId]);
    expect(rows[0].deleted_at).not.toBeNull();
  });

  test('[AF300-API-159] [DEL-006] DELETE xóa gift không xóa category của nó', async () => {
    needAdmin();
    const target = await seed('G4', { category: 'A' });
    const countOf = async () => {
      const body = await safeJson(await api.listCategories());
      return (body[listKeys.data] ?? []).find((row) => row.id === cat.A.id);
    };
    const before = await countOf();
    expect((await api.deleteGift(target.id)).status()).toBe(HTTP.OK);
    const after = await countOf();
    expect(after, 'catA phải còn tồn tại').toBeTruthy();
    expect(after.gift_count).toBe(before.gift_count - 1);
  });

  test('[AF300-API-160] [BIZ-29] DELETE xóa gift đang nằm trong Wishlist (ghi nhận: 200 hoặc 409, không 5xx)', async () => {
    needAdmin();
    const target = await seed();
    const response = await api.deleteGift(target.id);
    expect([HTTP.OK, HTTP.CONFLICT]).toContain(response.status());
    if (response.status() === HTTP.OK) expect((await api.getGift(target.id)).status()).toBe(HTTP.NOT_FOUND);
  });

  test('[AF300-API-161] [NFR-005] DELETE 2 request đồng thời cùng ID', async () => {
    needAdmin();
    const target = await seed();
    const responses = await Promise.all(Array.from({ length: performance.parallelDelete }, () => api.deleteGift(target.id)));
    expect(responses.map((r) => r.status()).sort()).toEqual([HTTP.OK, HTTP.NOT_FOUND]);
  });

  test('[AF300-API-162] [RESP-016] DELETE lỗi không lộ stack trace', async () => {
    needAdmin();
    const response = await api.deleteGift('abc');
    expect(response.status()).toBe(HTTP.UNPROCESSABLE);
    const body = await safeJson(response);
    expect(Object.keys(body)).toEqual([messageKey]);
    expect(JSON.stringify(body)).not.toMatch(patterns.stackTrace);
  });
});

// ===========================================================================
// 4. POST /gift/category/   5. GET /gift/category/
// ===========================================================================
test.describe('AF300 API - POST/GET /gift/category/', () => {
  test('[AF300-API-163] [BODY-001] POST tạo category hợp lệ', async () => {
    needAdmin();
    const name = newCategoryName();
    const response = await api.createCategory({ name });
    expect(response.status()).toBe(HTTP.OK);
    expect(typeof (await response.json())[messageKey]).toBe('string');
    expect(await api.findCategoryId(name)).toBeTruthy();
  });

  test('[AF300-API-164] [BIZ-30] POST category lưu đúng trong DB', async () => {
    needAdmin();
    needDb();
    const name = newCategoryName();
    expect((await api.createCategory({ name })).status()).toBe(HTTP.OK);
    const rows = await queryDb(`SELECT name FROM ${ident(dbNames.categoryTable)} WHERE name = $1`, [name]);
    expect(rows).toHaveLength(1);
  });

  for (const tc of categoryCreateCases) {
    test(`[${tc.id}] [${tc.vp}] POST category ${tc.title}`, async () => {
      needAdmin();
      const c = ctxOf();
      const body = tc.body(c);
      const response = await api.createCategory(body);
      expect(tc.expected).toContain(response.status());
      expectNoServerError(response);
      if (tc.loc || tc.type) expectDetailMatches(await detailOf(response), tc);
      if (tc.trimmedName) expect(await api.findCategoryId(c.fresh.name)).toBeTruthy();
      if (tc.noDuplicate) {
        const list = await safeJson(await api.listCategories());
        expect(list[listKeys.data].filter((row) => row.name === cat.A.name)).toHaveLength(1);
      }
    });
  }

  test('[AF300-API-173] [AUTH-001] POST category thiếu Authorization', async () => {
    needAdmin();
    const name = newCategoryName();
    const response = await api.createCategory({ name }, { auth: null });
    expect(response.status()).toBe(HTTP.UNAUTHORIZED);
    expect(await api.findCategoryId(name)).toBeUndefined();
  });

  test('[AF300-API-174] [NFR-006] POST 2 request đồng thời cùng name', async () => {
    needAdmin();
    const name = newCategoryName();
    const responses = await Promise.all(Array.from({ length: performance.parallelCategory }, () => api.createCategory({ name })));
    const statuses = responses.map((r) => r.status());
    expect(statuses.filter((s) => s === HTTP.OK)).toHaveLength(1);
    expect(statuses.filter((s) => [HTTP.CONFLICT, HTTP.UNPROCESSABLE].includes(s))).toHaveLength(1);
    const list = await safeJson(await api.listCategories());
    expect(list[listKeys.data].filter((row) => row.name === name)).toHaveLength(1);
  });

  test('[AF300-API-175] [MTD-001] GET lấy danh sách category hợp lệ', async () => {
    needAdmin();
    const response = await api.listCategories();
    expect(response.status()).toBe(HTTP.OK);
    const body = await response.json();
    expect(Array.isArray(body[listKeys.data])).toBe(true);
    expect(body[listKeys.data].length).toBeGreaterThan(0);
    body[listKeys.data].forEach((item) => categoryItemKeys.forEach((key) => expect(Object.keys(item)).toContain(key)));
    [listKeys.total, listKeys.hasMore, listKeys.page, listKeys.perPage].forEach((key) => expect(Object.keys(body)).toContain(key));
  });

  test('[AF300-API-176] [RESP-010] GET danh sách khớp DB', async () => {
    needAdmin();
    needDb();
    const body = await (await api.listCategories()).json();
    const rows = await queryDb(
      `SELECT id, name FROM ${ident(dbNames.categoryTable)} WHERE ${ident(dbNames.deletedColumn)} IS NULL`,
    );
    expect(body[listKeys.total]).toBe(rows.length);
    const byId = new Map(rows.map((row) => [row.id, row.name]));
    body[listKeys.data].forEach((item) => expect(byId.get(item.id)).toBe(item.name));
  });

  test('[AF300-API-177] [BIZ-33] GET category vừa tạo xuất hiện ngay', async () => {
    needAdmin();
    const name = newCategoryName();
    expect((await api.createCategory({ name })).status()).toBe(HTTP.OK);
    const body = await (await api.listCategories()).json();
    expect(body[listKeys.data].map((item) => item.name)).toContain(name);
  });

  test('[AF300-API-178] [BIZ-32] GET trả toàn bộ, bỏ qua items_per_page', async () => {
    needAdmin();
    const response = await api.listCategories({ [listKeys.perPage]: categoryListPageSize.ignored });
    expect(response.status()).toBe(HTTP.OK);
    const body = await response.json();
    expect(body[listKeys.data]).toHaveLength(body[listKeys.total]);
    expect(body[listKeys.hasMore]).toBe(false);
  });

  test('[AF300-API-179] [LIM-005] GET items_per_page = 0', async () => {
    needAdmin();
    const response = await api.listCategories({ [listKeys.perPage]: 0 });
    expect(response.status()).toBe(HTTP.UNPROCESSABLE);
    expectDetailMatches(await detailOf(response), { type: 'greater_than_equal' });
  });

  test('[AF300-API-180] [AUTH-001] GET category thiếu Authorization', async () => {
    needAdmin();
    const response = await api.listCategories(undefined, { auth: null });
    expect(response.status()).toBe(HTTP.UNAUTHORIZED);
    expect(await bodyText(response)).not.toContain(cat.A.name);
  });
});

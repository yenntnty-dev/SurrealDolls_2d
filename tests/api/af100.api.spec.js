// AF100 - Gift List (API). Traceability: mỗi test gắn mã testcase_api/AF100_api.md.
// Kỳ vọng theo Swagger + giả định A9..A14 trong testcase (chưa kiểm chứng live: [Pending Live Verification]).
// Safety: chỉ DELETE gift do chính suite tạo (tên duy nhất QA_LC_*), dọn ngay ở afterEach + afterAll + sweeper QA_ ở beforeAll; DB chỉ SELECT.
import { test, expect } from '@playwright/test';
import {
  AF100API, LifecycleTracker, createApiContext, acquireAdminToken, acquireTokenFor, makeExpiredToken, makeTamperedToken,
  hasCredentials, dbSelect, quoteIdent,
} from '../../src/api/AF100API.js';
import {
  af100Env, hasAf100Db, hasAf100Icon, seedGifts, seedCategories, seedPrefix, roleBlockedReason, uniqueGiftName, nonexistentKeyword,
} from '../../src/test-data/af100Data.js';
import * as d from '../../src/test-data/apiAf100Data.js';
import { env } from '../../src/config/env.js';
import { STATUS, CONTENT_TYPES } from '../../src/utils/constants.js';
import { evilOrigin } from '../../src/test-data/commonData.js';
import { safeJson, bodyText } from '../../src/utils/helpers.js';

test.describe.configure({ mode: 'serial' }); // Dev dùng chung + giới hạn tốc độ: chạy tuần tự

const T = (id) => `[${id}] ${d.apiTitles[id] ?? id}`;
const ctx = { token: undefined, seeds: {}, seedIds: {}, catIds: {}, categories: [], baseTotal: undefined, seedBody: undefined };
const tracker = new LifecycleTracker(); // vòng đời khép kín: tạo -> tìm -> sửa/xóa -> dọn ngay afterEach
let apiContext;
let api;

test.beforeAll(async () => {
  apiContext = await createApiContext();
  if (!hasCredentials()) return;
  ctx.token = await acquireAdminToken(apiContext);
  if (!ctx.token) return;
  api = new AF100API(apiContext, ctx.token);
  ctx.expiredToken = makeExpiredToken(ctx.token);
  ctx.tamperedToken = makeTamperedToken(ctx.token);
  // Resolve seed (tên cố định QA_AF100_*) và category — chỉ đọc
  const seedRes = await api.list(`keyword=${seedPrefix}&items_per_page=${d.maxItemsPerPage}`);
  ctx.seedBody = await safeJson(seedRes);
  for (const [key, gift] of Object.entries(seedGifts)) {
    const found = ctx.seedBody?.data?.find((g) => g.name === gift.name);
    if (found) { ctx.seeds[key] = found; ctx.seedIds[key] = found.id; }
  }
  const cats = await safeJson(await api.categories());
  ctx.categories = cats?.data ?? [];
  for (const [key, name] of Object.entries(seedCategories)) {
    const found = ctx.categories.find((c) => c.name === name);
    if (found) ctx.catIds[key] = found.id;
  }
  await api.sweepOrphans(); // dọn rác QA_ của lần chạy bị ngắt trước (chỉ tên đúng schema của suite)
  ctx.baseTotal = await api.total();
});

test.afterEach(async () => { await tracker.cleanup(api); });

test.afterAll(async () => {
  if (api) {
    await tracker.cleanup(api); // lưới an toàn cuối (idempotent: 404 nếu đã xóa)
  }
  await apiContext.dispose();
});

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------
const needToken = () => test.skip(!ctx.token, 'Thiếu ADMIN_EMAIL / ADMIN_PASSWORD hoặc đăng nhập thất bại');
const needSeeds = (...keys) => {
  const missing = keys.filter((k) => !ctx.seeds[k]);
  test.skip(missing.length > 0, `Thiếu seed ${missing.join(', ')} (QA_AF100_*) trên môi trường — tạo qua AF200 trước khi chạy`);
};
const needCats = (...keys) => {
  const missing = keys.filter((k) => !ctx.catIds[k]);
  test.skip(missing.length > 0, `Thiếu category seed ${missing.join(', ')}`);
};
const needIcon = () => test.skip(!hasAf100Icon(), roleBlockedReason.icon);
const needDb = () => test.skip(!hasAf100Db(), 'Thiếu cấu hình DB read-only (DB_HOST/DB_PORT/DB_NAME/DB_USER/DB_PASSWORD)');

/** Tạo gift riêng cho 1 test (tên duy nhất), đăng ký dọn dẹp. */
const makeGift = async (overrides = {}) => {
  needToken();
  needIcon();
  const name = overrides.name ?? uniqueGiftName('Api');
  const response = await api.createGift({ ...overrides, name });
  test.skip(response.status() >= STATUS.BAD_REQUEST, `Không tạo được gift test (HTTP ${response.status()}) — kiểm tra payload POST /gift/`);
  const body = await safeJson(response);
  tracker.trackGift(body.id, name);
  return { id: body.id, name };
};

const namesOf = (body) => (body?.data ?? []).map((g) => g.name);
const idsOf = (body) => (body?.data ?? []).map((g) => g.id);
const isSorted = (values, order) => values.every((v, i) => i === 0 || (order === 'asc' ? values[i - 1] <= v : values[i - 1] >= v));

/** Diễn giải rule descriptor (apiAf100Data) thành expect. */
const assertRules = async (response, body, rules = []) => {
  for (const rule of rules) {
    switch (rule.t) {
      case 'has': for (const k of rule.keys) expect(namesOf(body)).toContain(seedGifts[k].name); break;
      case 'hasnt': for (const k of rule.keys) expect(namesOf(body)).not.toContain(seedGifts[k].name); break;
      case 'every': for (const g of body.data) expect(g[rule.field]).toBe(rule.value); break;
      case 'everyIn': for (const g of body.data) expect(rule.values).toContain(g[rule.field]); break;
      case 'everyNull': for (const g of body.data) expect(g[rule.field]).toBeNull(); break;
      case 'everyCategory': for (const g of body.data) expect(g.category_id).toBe(ctx.catIds[rule.cat]); break;
      case 'nestedCategory':
        for (const g of body.data) {
          expect(g.category.id).toBe(g.category_id);
          expect(g.category.name).toBe(seedCategories[rule.cat]);
        }
        break;
      case 'bothStatuses': expect(new Set(body.data.map((g) => g.status))).toEqual(new Set([true, false])); break;
      case 'allAnimationTypes': expect(new Set(body.data.map((g) => g.animation_type))).toEqual(new Set(d.allowedAnimationTypes)); break;
      case 'empty':
        expect(body.data).toEqual([]);
        expect(body.total_count).toBe(0);
        expect(body.has_more).toBe(false);
        break;
      case 'dataEmpty': expect(body.data).toEqual([]); break;
      case 'lenAtMost': expect(body.data.length).toBeLessThanOrEqual(rule.n); break;
      case 'perPage': expect(body.items_per_page).toBe(rule.n); break;
      case 'pageIs': expect(body.page).toBe(rule.n); break;
      case 'hasMore': expect(body.has_more).toBe(rule.flag); break;
      case 'ids': expect(isSorted(idsOf(body), rule.order)).toBe(true); break;
      case 'sorted': expect(isSorted(body.data.map((g) => g[rule.field]), rule.order)).toBe(true); break;
      case 'sameTotal': expect(body.total_count).toBe(ctx.baseTotal); break;
      case 'contentType': expect(response.headers()['content-type']).toContain(CONTENT_TYPES.json); break;
      case 'noStack': expect(await response.text()).not.toMatch(d.stackTracePattern); break;
      case 'noReflect': expect(await response.text()).not.toContain(rule.value); break;
      default: throw new Error(`Rule không hỗ trợ: ${rule.t}`);
    }
  }
};

const seedKeysIn = (rules = []) => rules.filter((r) => r.t === 'has').flatMap((r) => r.keys);
const catKeysIn = (rules = []) => rules.filter((r) => r.cat).map((r) => r.cat);

/** Kỳ vọng 422 HTTPValidationError, kiểm tra loc/type của lỗi đầu tiên. */
const expectValidation = async (response, { loc, type }) => {
  expect(response.status()).toBe(STATUS.UNPROCESSABLE);
  const { detail } = await response.json();
  expect(Array.isArray(detail)).toBe(true);
  expect(detail[0].loc).toEqual(loc);
  if (type) expect(detail[0].type).toBe(type);
};

// ===========================================================================
// 1. GET /gift/ — Header, Authorization, RBAC, HTTP method
// ===========================================================================
test.describe('GET /gift/ - Header / Authorization / RBAC / Method', () => {
  for (const c of d.listAuthCases) {
    test(T(c.id), async () => {
      needToken();
      const response = await api.list('', { headers: c.headers(ctx), rawHeaders: true });
      expect(c.expected).toContain(response.status());
      if (c.noData) expect(await safeJson(response)).not.toHaveProperty('data');
      if (c.noStack) expect(await response.text()).not.toMatch(d.stackTracePattern);
      if (c.authed) expect(await safeJson(response)).toHaveProperty('data');
    });
  }

  test(T('AF100-API-011'), async () => {
    needToken();
    test.skip(!af100Env.stgToken, 'Thiếu AF100_STG_TOKEN (token hợp lệ của STG)');
    const response = await api.list('', { token: af100Env.stgToken });
    expect(response.status()).toBe(STATUS.UNAUTHORIZED);
  });

  test(T('AF100-API-012'), async () => {
    needToken();
    // Đăng nhập phiên riêng rồi logout phiên đó (không ảnh hưởng token của suite)
    const ownToken = await acquireAdminToken(apiContext);
    test.skip(!ownToken, 'Không lấy được token phiên riêng');
    const logoutResponse = await api.logout(ownToken);
    test.skip(logoutResponse.status() >= STATUS.BAD_REQUEST, `Logout không khả dụng (HTTP ${logoutResponse.status()}) — đặt AF100_LOGOUT_PATH`);
    const response = await api.list('', { token: ownToken });
    expect(response.status()).toBe(STATUS.UNAUTHORIZED);
  });

  test(T('AF100-API-014'), async () => {
    needToken();
    const response = await api.list();
    expect(response.status()).toBe(STATUS.OK);
    const body = await response.json();
    for (const key of ['data', 'total_count', 'has_more']) expect(body).toHaveProperty(key);
  });

  test(T(d.listAuthMisc.tokenInQuery.id), async () => {
    needToken();
    const response = await api.list(d.listAuthMisc.tokenInQuery.query(ctx), { rawHeaders: true, headers: {} });
    expect(response.status()).toBe(STATUS.UNAUTHORIZED);
  });

  test(T('AF100-API-017'), async () => {
    needToken();
    const response = await api.list();
    expect(response.status()).toBe(STATUS.OK);
    expect(Array.isArray((await response.json()).data)).toBe(true);
  });

  test(T('AF100-API-018'), async () => {
    needToken();
    test.skip(!af100Env.managerEmail, roleBlockedReason.manager);
    const token = await acquireTokenFor(apiContext, env.apiLoginPath, af100Env.managerEmail, af100Env.managerPassword);
    expect((await api.list('', { token })).status()).toBe(STATUS.OK);
  });

  test(T('AF100-API-019'), async () => {
    needToken();
    test.skip(!af100Env.monitorEmail, roleBlockedReason.monitor);
    const token = await acquireTokenFor(apiContext, env.apiLoginPath, af100Env.monitorEmail, af100Env.monitorPassword);
    expect((await api.list('', { token })).status()).toBe(STATUS.OK);
  });

  test(T('AF100-API-020'), async () => {
    needToken();
    test.skip(!af100Env.agencyEmail, 'Thiếu AF100_AGENCY_EMAIL / AF100_AGENCY_PASSWORD');
    const token = await acquireTokenFor(apiContext, d.paths.agencyLogin, af100Env.agencyEmail, af100Env.agencyPassword);
    test.skip(!token, 'Không đăng nhập được tài khoản Agency');
    const response = await api.list('', { token });
    expect([STATUS.FORBIDDEN, STATUS.UNAUTHORIZED]).toContain(response.status());
    expect(await safeJson(response)).not.toHaveProperty('data');
  });

  for (const c of d.listMethodCases) {
    test(T(c.id), async () => {
      needToken();
      const before = c.unchangedTotal ? await api.total() : undefined;
      const response = await api.request(c.method, d.paths.gifts, { data: c.data?.() });
      expect(c.expected).toContain(response.status());
      if (c.headEmptyBody) expect((await response.body()).length).toBe(0);
      if (c.noGiftData) expect(await bodyText(response)).not.toContain(seedPrefix);
      if (c.unchangedTotal) expect(await api.total()).toBe(before);
    });
  }

  for (const c of d.listUrlCases) {
    test(T(c.id), async () => {
      needToken();
      const response = await api.request('GET', c.path(), { maxRedirects: 0 });
      expect(c.expected).toContain(response.status());
      if (c.jsonBody) expect(response.headers()['content-type'] ?? '').toContain(CONTENT_TYPES.json);
    });
  }

  test(T('AF100-API-029'), async () => {
    needToken();
    const before = await api.total();
    const response = await api.list('', { headers: { 'X-HTTP-Method-Override': 'DELETE' } });
    expect(response.status()).toBe(STATUS.OK);
    expect(await api.total()).toBe(before);
  });
});

// ===========================================================================
// 2. GET /gift/ — Response contract & đối soát DB (L1)
// ===========================================================================
test.describe('GET /gift/ - Response contract & DB', () => {
  const seedItems = () => ctx.seedBody?.data ?? [];
  const seedOf = (key) => ctx.seeds[key];

  test(T('AF100-API-030'), async () => {
    needToken(); needSeeds('G1');
    for (const item of seedItems()) for (const f of d.requiredGiftFields) expect(item).toHaveProperty(f);
  });

  test(T('AF100-API-031'), async () => {
    needToken(); needSeeds('G1');
    for (const item of seedItems()) for (const f of d.nonNullGiftFields) expect(item[f]).not.toBeNull();
  });

  test(T('AF100-API-032'), async () => {
    needToken(); needSeeds('G1');
    for (const item of seedItems()) {
      expect(Number.isInteger(item.animation_type)).toBe(true);
      expect(d.allowedAnimationTypes).toContain(item.animation_type);
    }
  });

  test(T('AF100-API-033'), async () => {
    needToken(); needSeeds('G1', 'G2');
    for (const item of seedItems()) expect(typeof item.status).toBe('boolean');
    expect(seedOf('G1').status).toBe(seedGifts.G1.status);
    expect(seedOf('G2').status).toBe(seedGifts.G2.status);
  });

  test(T('AF100-API-034'), async () => {
    needToken(); needSeeds('G1');
    for (const item of seedItems()) {
      expect(Number.isInteger(item.price)).toBe(true);
      expect(item.price).toBeGreaterThanOrEqual(d.priceRange.min);
      expect(item.price).toBeLessThanOrEqual(d.priceRange.max);
    }
  });

  test(T('AF100-API-035'), async () => {
    needToken(); needSeeds('G3');
    expect(seedOf('G3')).toHaveProperty('category_id', null);
    expect(seedOf('G3')).toHaveProperty('category', null);
  });

  test(T('AF100-API-036'), async () => {
    needToken(); needSeeds('G1');
    const unedited = seedItems().filter((g) => g.updated_at === null);
    test.skip(unedited.length === 0, 'Không có seed nào chưa từng sửa (updated_at null)');
    expect(unedited[0]).toHaveProperty('updated_at', null);
  });

  test(T('AF100-API-037'), async () => {
    needToken(); needSeeds('G1');
    for (const f of d.metaFields) expect(ctx.seedBody).toHaveProperty(f);
    expect(Number.isInteger(ctx.seedBody.total_count)).toBe(true);
    expect(typeof ctx.seedBody.has_more).toBe('boolean');
  });

  test(T('AF100-API-038'), async () => {
    needToken();
    const response = await api.list(`keyword=${seedPrefix}`);
    expect(response.headers()['content-type']).toContain(CONTENT_TYPES.json);
  });

  test(T('AF100-API-039'), async () => {
    needToken();
    const response = await api.list(`keyword=${nonexistentKeyword()}`);
    expect(response.status()).toBe(STATUS.OK);
    const body = await response.json();
    expect(body.data).toEqual([]);
    expect(body.total_count).toBe(0);
    expect(body.has_more).toBe(false);
  });

  test(T('AF100-API-040'), async () => {
    needToken(); needSeeds('G1');
    expect(seedOf('G1').created_at).toMatch(d.isoDatePattern);
  });

  test(T('AF100-API-041'), async () => {
    needToken(); needSeeds('G1');
    const edited = seedItems().find((g) => g.updated_at);
    test.skip(!edited, 'Chưa có seed nào đã PATCH (updated_at khác null)');
    expect(edited.updated_at).toMatch(d.isoDatePattern);
    expect(new Date(edited.updated_at).getTime()).toBeGreaterThanOrEqual(new Date(edited.created_at).getTime());
  });

  test(T('AF100-API-043'), async () => {
    needToken(); needSeeds('G5');
    expect(seedOf('G5').name).toBe(seedGifts.G5.name);
  });

  test(T('AF100-API-045'), async () => {
    needToken(); needSeeds('G1');
    const { creator } = seedOf('G1');
    test.skip(!creator, 'G1 không có creator');
    for (const key of Object.keys(creator)) expect(d.creatorAllowedKeys).toContain(key);
    expect(JSON.stringify(creator)).not.toMatch(d.forbiddenCreatorKeys);
  });

  test(T('AF100-API-046'), async () => {
    needToken();
    const response = await api.list('page=abc');
    expect(response.status()).toBe(STATUS.UNPROCESSABLE);
    expect(await response.text()).not.toMatch(d.stackTracePattern);
  });

  test(T('AF100-API-048'), async () => {
    needToken(); needSeeds('G1'); needDb();
    const rows = await dbSelect(
      `SELECT id, name, price, status, animation_type, category_id FROM ${quoteIdent(af100Env.dbGiftTable)} WHERE name = $1`,
      [seedGifts.G1.name],
    );
    expect(rows).toHaveLength(1);
    const api1 = seedOf('G1');
    expect(Number(rows[0].price)).toBe(api1.price);
    expect(rows[0].status).toBe(api1.status);
    expect(Number(rows[0].animation_type)).toBe(api1.animation_type);
    expect(Number(rows[0].category_id)).toBe(api1.category_id);
  });

  test(T('AF100-API-049'), async () => {
    needToken(); needDb();
    const rows = await dbSelect(
      `SELECT COUNT(*) AS c FROM ${quoteIdent(af100Env.dbGiftTable)} WHERE ${quoteIdent(af100Env.dbDeletedAtColumn)} IS NULL`,
    );
    expect(await api.total()).toBe(Number(rows[0].c));
  });

  test(T('AF100-API-050'), async () => {
    needToken(); needDb();
    const rows = await dbSelect(
      `SELECT id FROM ${quoteIdent(af100Env.dbGiftTable)} WHERE ${quoteIdent(af100Env.dbDeletedAtColumn)} IS NOT NULL ORDER BY id DESC LIMIT 5`,
    );
    test.skip(rows.length === 0, 'Không có gift đã xóa mềm để đối soát');
    const body = await safeJson(await api.list(`items_per_page=${d.maxItemsPerPage}`));
    const listed = new Set(idsOf(body));
    for (const row of rows) expect(listed.has(Number(row.id))).toBe(false);
  });

  test(T('AF100-API-051'), async () => {
    needToken(); needSeeds('G1'); needDb();
    const g1 = seedOf('G1');
    test.skip(!g1.creator, 'G1 không có creator');
    expect(g1.created_by).not.toBeNull();
    const rows = await dbSelect(
      `SELECT created_by FROM ${quoteIdent(af100Env.dbGiftTable)} WHERE id = $1`,
      [g1.id],
    );
    expect(Number(rows[0].created_by)).toBe(Number(g1.created_by));
  });
});

// ===========================================================================
// 3. GET /gift/ — query (keyword / category / status / animation_type / pagination / sort)
// ===========================================================================
test.describe('GET /gift/ - Query matrix', () => {
  for (const c of d.listQueryCases) {
    test(T(c.id), async () => {
      needToken();
      needSeeds(...seedKeysIn(c.rules));
      needCats(...catKeysIn(c.rules), ...(c.needCat ? [c.needCat] : []));
      const query = c.q(ctx);
      const response = await api.list(query);
      const allowed = c.status ?? [STATUS.OK];
      expect(allowed).toContain(response.status());
      if (response.status() === STATUS.UNPROCESSABLE) {
        if (c.loc) await expectValidation(response, { loc: c.loc });
        return;
      }
      const body = await response.json();
      if (c.capAt) expect(body.data.length).toBeLessThanOrEqual(c.capAt);
      await assertRules(response, body, c.rules);
      await assertRules(response, body, c.rulesIfOk);
      if (c.onlyNamesContain) for (const name of namesOf(body)) expect(name).toContain(c.onlyNamesContain);
      if (c.keywordContains) {
        for (const g of body.data) expect(g.name.toLowerCase()).toContain(c.keywordContains);
      }
      if (c.rowMatchesKeyword === 'price') {
        for (const g of body.data) {
          const k = String(seedGifts.G3.price);
          expect(g.price === Number(k) || g.id === Number(k) || g.name.includes(k)).toBe(true);
        }
      }
    });
  }

  // Ma trận 422 (loc/type); ca "lenient" chấp nhận BE bỏ qua param (fallback default) nhưng KHÔNG được 5xx
  for (const c of d.validationCases) {
    test(T(c.id), async () => {
      needToken();
      const response = await api.list(c.q);
      if (c.lenient) {
        expect(response.status()).toBeLessThan(STATUS.SERVER_ERROR);
        if (response.status() === STATUS.UNPROCESSABLE) await expectValidation(response, { loc: c.loc });
        if (c.tableIntact) expect(await api.total()).toBe(ctx.baseTotal);
        return;
      }
      await expectValidation(response, { loc: c.loc, type: c.type });
      expect(await safeJson(response)).not.toHaveProperty('data');
    });
  }

  test(T('AF100-API-124'), async () => {
    needToken();
    test.skip((ctx.baseTotal ?? 0) <= 10, 'Cần > 10 gift');
    const first = await safeJson(await api.list('page=1&items_per_page=10'));
    const second = await safeJson(await api.list('page=2&items_per_page=10'));
    expect(second.page).toBe(2);
    expect(second.data.length).toBeGreaterThan(0);
    const firstIds = new Set(idsOf(first));
    for (const id of idsOf(second)) expect(firstIds.has(id)).toBe(false);
  });

  test(T('AF100-API-152'), async () => {
    needToken();
    test.skip((ctx.baseTotal ?? 0) <= 10, 'Cần > 10 gift');
    const first = await safeJson(await api.list('page=1&items_per_page=5'));
    const second = await safeJson(await api.list('page=2&items_per_page=5'));
    const ids = [...idsOf(first), ...idsOf(second)];
    expect(new Set(ids).size).toBe(ids.length);
  });

  test(T('AF100-API-154'), async () => {
    needToken();
    const first = await safeJson(await api.list('page=1&items_per_page=5'));
    const second = await safeJson(await api.list('page=2&items_per_page=5'));
    expect(first.total_count).toBe(second.total_count);
    expect(first.total_count).toBe(ctx.baseTotal);
  });

  test(T('AF100-API-156'), async () => {
    needToken();
    const lastPage = Math.max(1, Math.ceil(ctx.baseTotal / 10));
    const body = await safeJson(await api.list(`page=${lastPage}&items_per_page=10`));
    expect(body.has_more).toBe(false);
  });

  test(T('AF100-API-157'), async () => {
    needToken();
    const a = await bodyText(await api.list(`keyword=${seedPrefix}&items_per_page=${d.maxItemsPerPage}`));
    const b = await bodyText(await api.list(`keyword=${seedPrefix}&items_per_page=${d.maxItemsPerPage}`));
    expect(idsOf(JSON.parse(a))).toEqual(idsOf(JSON.parse(b)));
  });

  test(T('AF100-API-162'), async () => {
    needToken(); needSeeds('G1', 'G2');
    const body = await safeJson(await api.list(`sort_field=price&sort_order=asc&items_per_page=${d.maxItemsPerPage}`));
    const ids = idsOf(body);
    expect(ids.indexOf(ctx.seedIds.G1)).toBeLessThan(ids.indexOf(ctx.seedIds.G2));
    // Cùng giá thì ID tăng dần trên toàn bộ trang
    const groups = new Map();
    for (const g of body.data) groups.set(g.price, [...(groups.get(g.price) ?? []), g.id]);
    for (const list of groups.values()) expect(isSorted(list, 'asc')).toBe(true);
  });

  test(T('AF100-API-088'), async () => {
    needToken(); needSeeds('G9');
    const g9 = ctx.seeds.G9;
    test.skip(Boolean(ctx.catIds.Del), 'CAT_DEL chưa bị xóa (ca này kiểm tra gift mồ côi sau khi xóa category)');
    expect(g9.category).toBeNull();
  });
});

// ===========================================================================
// 4. GET /gift/ — Security & Non-functional
// ===========================================================================
test.describe('GET /gift/ - Security & Non-functional', () => {
  test(T('AF100-API-080'), async () => {
    needToken();
    const started = Date.now();
    const response = await api.list(`keyword=${encodeURIComponent(`'; SELECT pg_sleep(${d.sleepInjectionDelayMs / 1000}) --`)}`);
    expect(response.status()).toBe(STATUS.OK);
    expect(Date.now() - started).toBeLessThan(d.perfLimitMs);
    expect((await response.json()).total_count).toBe(0);
  });

  test(T('AF100-API-169'), async () => {
    needToken();
    const response = await api.list('', { headers: { Origin: evilOrigin } });
    expect(response.status()).toBe(STATUS.OK);
    expect(response.headers()['access-control-allow-origin'] ?? '').not.toContain(evilOrigin);
  });

  test(T('AF100-API-170'), async () => {
    needToken();
    const response = await api.list();
    const headers = response.headers();
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers.server ?? '').not.toMatch(/\d+\.\d+/);
  });

  test(T('AF100-API-171'), async () => {
    needToken();
    const response = await api.list(`keyword=${'a'.repeat(d.longQueryLength)}`);
    expect([STATUS.BAD_REQUEST, 414, STATUS.UNPROCESSABLE, STATUS.OK]).toContain(response.status());
    expect(response.status()).toBeLessThan(STATUS.SERVER_ERROR);
    expect((await api.list()).status()).toBe(STATUS.OK);
  });

  test(T('AF100-API-172'), async () => {
    needToken();
    const started = Date.now();
    const response = await api.list();
    expect(response.status()).toBe(STATUS.OK);
    expect(Date.now() - started).toBeLessThan(d.perfLimitMs);
  });

  test(T('AF100-API-173'), async () => {
    needToken();
    const started = Date.now();
    const response = await api.list(`keyword=${seedPrefix.slice(0, -1)}`);
    expect(response.status()).toBe(STATUS.OK);
    expect(Date.now() - started).toBeLessThan(d.perfLimitMs);
  });

  test(T('AF100-API-174'), async () => {
    needToken();
    const responses = await Promise.all(Array.from({ length: d.parallelRequests }, () => api.list()));
    const totals = [];
    for (const r of responses) {
      expect(r.status()).toBe(STATUS.OK);
      totals.push((await r.json()).total_count);
    }
    expect(new Set(totals).size).toBe(1);
  });

  test(T('AF100-API-175'), async () => {
    needToken();
    for (let i = 0; i < d.badRequestBurst; i += 1) {
      expect((await api.list('page=abc')).status()).toBe(STATUS.UNPROCESSABLE);
    }
    expect((await api.list()).status()).toBe(STATUS.OK);
  });
});

// ===========================================================================
// 5. DELETE /gift/{gift_id}/
// ===========================================================================
test.describe('DELETE /gift/{gift_id}/ - Authorization, method, path', () => {
  for (const c of d.deleteAuthCases) {
    test(T(c.id), async () => {
      needToken();
      const gift = await makeGift();
      const response = await api.remove(gift.id, { headers: c.headers(ctx), rawHeaders: true });
      expect(c.expected).toContain(response.status());
      const body = await safeJson(await api.list(`keyword=${gift.name}`));
      expect(namesOf(body)).toContain(gift.name); // gift không bị xóa
    });
  }

  test(T('AF100-API-179'), async () => {
    needToken();
    const gift = await makeGift();
    const response = await api.request('DELETE', d.paths.item(gift.id), { query: `access_token=${ctx.token}`, rawHeaders: true, headers: {} });
    expect(response.status()).toBe(STATUS.UNAUTHORIZED);
    expect(namesOf(await safeJson(await api.list(`keyword=${gift.name}`)))).toContain(gift.name);
  });

  test(T('AF100-API-180'), async () => {
    needToken();
    test.skip(!af100Env.agencyEmail, 'Thiếu AF100_AGENCY_EMAIL / AF100_AGENCY_PASSWORD');
    const gift = await makeGift();
    const token = await acquireTokenFor(apiContext, d.paths.agencyLogin, af100Env.agencyEmail, af100Env.agencyPassword);
    test.skip(!token, 'Không đăng nhập được tài khoản Agency');
    const response = await api.remove(gift.id, { token });
    expect([STATUS.FORBIDDEN, STATUS.UNAUTHORIZED]).toContain(response.status());
    expect(namesOf(await safeJson(await api.list(`keyword=${gift.name}`)))).toContain(gift.name);
  });

  test(T('AF100-API-181'), async () => {
    needToken();
    test.skip(!af100Env.monitorEmail, roleBlockedReason.monitor);
    const gift = await makeGift();
    const token = await acquireTokenFor(apiContext, env.apiLoginPath, af100Env.monitorEmail, af100Env.monitorPassword);
    const response = await api.remove(gift.id, { token });
    expect([STATUS.FORBIDDEN, STATUS.OK]).toContain(response.status()); // Q2: giả định mọi role xóa được; ghi nhận nếu BE chặn
  });

  for (const c of d.deleteMethodCases) {
    test(T(c.id), async () => {
      needToken();
      const gift = c.onItem ? await makeGift() : undefined;
      const before = await api.total();
      const response = await api.request(c.method, c.onItem ? d.paths.item(gift.id) : d.paths.gifts);
      expect(c.expected).toContain(response.status());
      expect(await api.total()).toBe(before);
    });
  }

  test(T('AF100-API-185'), async () => {
    needToken();
    const gift = await makeGift();
    const response = await api.request('GET', d.paths.item(gift.id), { headers: { 'X-HTTP-Method-Override': 'DELETE' } });
    expect(response.status()).toBeLessThan(STATUS.SERVER_ERROR);
    expect(namesOf(await safeJson(await api.list(`keyword=${gift.name}`)))).toContain(gift.name);
  });

  for (const c of d.deletePathCases) {
    test(T(c.id), async () => {
      needToken();
      const before = await api.total();
      const response = await api.request('DELETE', `${d.paths.gifts}${c.segment()}/`);
      expect(c.expected).toContain(response.status());
      if (c.loc) await expectValidation(response, { loc: c.loc, type: c.type });
      if (c.bodyHasDetail) expect(await response.json()).toHaveProperty('detail');
      if (c.errorShape) {
        const { detail } = await response.json();
        for (const key of ['loc', 'msg', 'type']) expect(detail[0]).toHaveProperty(key);
      }
      if (c.noStack) expect(await response.text()).not.toMatch(d.stackTracePattern);
      expect(await api.total()).toBe(before); // không gift nào bị xóa
    });
  }

  test(T('AF100-API-208'), async () => {
    needToken();
    const before = await api.total();
    const response = await api.request('DELETE', `${d.paths.gifts}abc/`);
    expect(response.status()).toBe(STATUS.UNPROCESSABLE);
    expect(await api.total()).toBe(before);
  });

  test(T('AF100-API-213'), async () => {
    needToken();
    const gift = await makeGift();
    const response = await api.request('DELETE', `${d.paths.gifts}00${gift.id}/`);
    expect([STATUS.OK, 404]).toContain(response.status());
    // Chỉ gift riêng bị ảnh hưởng: các gift seed không đổi
    expect(await api.total()).toBeGreaterThanOrEqual((ctx.baseTotal ?? 0));
  });

  test(T('AF100-API-214'), async () => {
    needToken();
    const before = await api.total();
    const response = await api.request('DELETE', `${d.paths.gifts}${encodeURIComponent('1 OR 1=1')}/`);
    expect([STATUS.UNPROCESSABLE, 404]).toContain(response.status());
    expect(await api.total()).toBe(before);
  });

  test(T('AF100-API-215'), async () => {
    needToken();
    const gift = await makeGift();
    const response = await api.request('DELETE', `${d.paths.item(gift.id)}abc/`);
    expect(response.status()).toBe(404);
    expect(namesOf(await safeJson(await api.list(`keyword=${gift.name}`)))).toContain(gift.name);
  });
});

test.describe('DELETE /gift/{gift_id}/ - Xóa thành công, soft delete, toàn vẹn (L1-L4)', () => {
  test(T('AF100-API-186'), async () => {
    const gift = await makeGift();
    const response = await api.remove(gift.id);
    expect(response.status()).toBe(STATUS.OK);
    expect(typeof (await response.json()).detail).toBe('string');
  });

  test(T('AF100-API-187'), async () => {
    const gift = await makeGift();
    const response = await api.remove(gift.id);
    expect(response.headers()['content-type']).toContain(CONTENT_TYPES.json);
    expect(Object.keys(await response.json())).toEqual(['detail']);
  });

  test(T('AF100-API-188'), async () => {
    needDb();
    const gift = await makeGift();
    expect((await api.remove(gift.id)).status()).toBe(STATUS.OK);
    const rows = await dbSelect(
      `SELECT id, ${quoteIdent(af100Env.dbDeletedAtColumn)} AS deleted_at FROM ${quoteIdent(af100Env.dbGiftTable)} WHERE id = $1`,
      [gift.id],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].deleted_at).not.toBeNull();
  });

  test(T('AF100-API-189'), async () => {
    needDb();
    const gift = await makeGift();
    const callAt = Date.now();
    expect((await api.remove(gift.id)).status()).toBe(STATUS.OK);
    const rows = await dbSelect(
      `SELECT ${quoteIdent(af100Env.dbDeletedAtColumn)} AS deleted_at FROM ${quoteIdent(af100Env.dbGiftTable)} WHERE id = $1`,
      [gift.id],
    );
    expect(Math.abs(new Date(rows[0].deleted_at).getTime() - callAt)).toBeLessThan(60 * 1000);
  });

  test(T('AF100-API-190'), async () => {
    const gift = await makeGift();
    await api.remove(gift.id);
    expect(namesOf(await safeJson(await api.list(`keyword=${gift.name}`)))).not.toContain(gift.name);
  });

  test(T('AF100-API-191'), async () => {
    const gift = await makeGift();
    const before = await api.total();
    await api.remove(gift.id);
    expect(await api.total()).toBe(before - 1);
  });

  test(T('AF100-API-192'), async () => {
    const gift = await makeGift();
    await api.remove(gift.id);
    expect(idsOf(await safeJson(await api.list(`keyword=${gift.id}`)))).not.toContain(gift.id);
  });

  test(T('AF100-API-193'), async () => {
    const gift = await makeGift();
    await api.remove(gift.id);
    const second = await api.remove(gift.id);
    expect(second.status()).toBe(404);
  });

  test(T('AF100-API-194'), async () => {
    const gift = await makeGift();
    expect((await api.remove(gift.id)).status()).toBe(STATUS.OK);
    expect((await api.remove(gift.id)).status()).toBe(404);
  });

  test(T('AF100-API-195'), async () => {
    needCats('A');
    const gift = await makeGift({ category_id: ctx.catIds.A });
    const countOf = async () => (await safeJson(await api.categories())).data.find((c) => c.id === ctx.catIds.A).gift_count;
    const before = await countOf();
    await api.remove(gift.id);
    expect(await countOf()).toBe(before - 1);
  });

  test(T('AF100-API-196'), async () => {
    const gift = await makeGift({ animation_type: 2, price: d.shutterPrices[1], category_id: null });
    expect((await api.remove(gift.id)).status()).toBe(STATUS.OK);
  });

  test(T('AF100-API-197'), async () => {
    const gift = await makeGift({ status: false });
    expect((await api.remove(gift.id)).status()).toBe(STATUS.OK);
  });

  test(T('AF100-API-198'), async () => {
    test.skip(true, 'Blocked (Data): cần gift đã có lịch sử mua phát sinh từ app user — không tự tạo được qua API admin');
  });

  test(T('AF100-API-199'), async () => {
    test.skip(true, 'Blocked (Data): cần gift nằm trong Wishlist của user — dữ liệu phát sinh từ app user');
  });

  test(T('AF100-API-200'), async () => {
    needSeeds('G1');
    const gift = await makeGift();
    await api.remove(gift.id);
    const body = await safeJson(await api.list(`keyword=${seedGifts.G1.name}`));
    const g1 = body.data.find((g) => g.name === seedGifts.G1.name);
    expect(g1).toBeDefined();
    expect(g1.price).toBe(ctx.seeds.G1.price);
    expect(g1.status).toBe(ctx.seeds.G1.status);
  });

  test(T('AF100-API-201'), async () => {
    const gift = await makeGift();
    const [a, b] = await Promise.all([api.remove(gift.id), api.remove(gift.id)]);
    const codes = [a.status(), b.status()].sort();
    expect(codes).toEqual([STATUS.OK, 404]);
  });

  test(T('AF100-API-202'), async () => {
    const gift = await makeGift();
    const sortOrders = async () => (await safeJson(await api.list(`keyword=${seedPrefix}&items_per_page=${d.maxItemsPerPage}`))).data
      .filter((g) => g.id !== gift.id).map((g) => [g.id, g.sort_order]);
    const before = await sortOrders();
    await api.remove(gift.id);
    expect(await sortOrders()).toEqual(before);
  });
});

// ===========================================================================
// 6. GET /gift/category/
// ===========================================================================
test.describe('GET /gift/category/ - Pulldown options', () => {
  for (const c of d.categoryAuthCases) {
    test(T(c.id), async () => {
      needToken();
      const response = await api.categories('', { headers: c.headers(ctx), rawHeaders: true });
      expect(c.expected).toContain(response.status());
    });
  }

  test(T('AF100-API-221'), async () => {
    needToken();
    const response = await api.categories();
    expect(response.status()).toBe(STATUS.OK);
    const body = await response.json();
    for (const key of ['data', 'total_count', 'has_more']) expect(body).toHaveProperty(key);
  });

  test(T('AF100-API-222'), async () => {
    needToken();
    test.skip(!af100Env.agencyEmail, 'Thiếu AF100_AGENCY_EMAIL / AF100_AGENCY_PASSWORD');
    const token = await acquireTokenFor(apiContext, d.paths.agencyLogin, af100Env.agencyEmail, af100Env.agencyPassword);
    test.skip(!token, 'Không đăng nhập được tài khoản Agency');
    expect([STATUS.FORBIDDEN, STATUS.UNAUTHORIZED]).toContain((await api.categories('', { token })).status());
  });

  test(T('AF100-API-223'), async () => {
    needToken();
    expect((await api.request('PUT', d.paths.categories)).status()).toBe(STATUS.METHOD_NOT_ALLOWED);
  });

  test(T('AF100-API-224'), async () => {
    needToken();
    test.skip(ctx.categories.length === 0, 'Chưa có category nào');
    for (const item of ctx.categories) for (const f of ['id', 'name', 'sort_order', 'gift_count']) expect(item).toHaveProperty(f);
  });

  test(T('AF100-API-225'), async () => {
    needToken();
    const body = await safeJson(await api.categories());
    expect(body.total_count).toBe(body.data.length);
    expect(body.has_more).toBe(false);
  });

  test(T('AF100-API-226'), async () => {
    needToken(); needCats('A', 'B');
    const orders = ctx.categories.map((c) => c.sort_order);
    expect(isSorted(orders, 'asc')).toBe(true);
    expect(ctx.categories.findIndex((c) => c.id === ctx.catIds.A)).toBeLessThan(ctx.categories.findIndex((c) => c.id === ctx.catIds.B));
  });

  for (const c of d.categoryQueryCases) {
    test(T(c.id), async () => {
      needToken();
      const response = await api.categories(c.q);
      if (c.ignoresPaging) {
        expect(response.status()).toBe(STATUS.OK);
        const body = await response.json();
        expect(body.data).toHaveLength(ctx.categories.length);
      } else {
        await expectValidation(response, { loc: c.loc, type: c.type });
      }
    });
  }

  test(T('AF100-API-232'), async () => {
    needToken(); needCats('A'); needDb();
    const rows = await dbSelect(
      `SELECT COUNT(*) AS c FROM ${quoteIdent(af100Env.dbGiftTable)} WHERE category_id = $1 AND ${quoteIdent(af100Env.dbDeletedAtColumn)} IS NULL`,
      [ctx.catIds.A],
    );
    const apiCount = ctx.categories.find((c) => c.id === ctx.catIds.A).gift_count;
    expect(apiCount).toBe(Number(rows[0].c));
  });

  test(T('AF100-API-233'), async () => {
    needToken();
    // CAT_DEL đã xóa (nếu có) thì không còn trong danh sách; nếu còn tồn tại thì ca này chưa áp dụng
    test.skip(Boolean(ctx.catIds.Del), 'CAT_DEL chưa bị xóa trên môi trường');
    expect(ctx.categories.map((c) => c.name)).not.toContain(seedCategories.Del);
  });

  test(T('AF100-API-234'), async () => {
    needToken(); needDb();
    const rows = await dbSelect(
      `SELECT COUNT(*) AS c FROM ${quoteIdent(af100Env.dbCategoryTable)} WHERE ${quoteIdent(af100Env.dbDeletedAtColumn)} IS NULL`,
    );
    expect((await safeJson(await api.categories())).total_count).toBe(Number(rows[0].c));
  });
});

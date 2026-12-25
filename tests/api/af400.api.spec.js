// AF400 - Gift Category Manager (API). Traceability: testcase_api/AF400_api.md (313 ca, ID `AF400-API-nnn`).
// Ca dạng bảng nằm ở src/test-data/apiAf400Data.js (requestCases / nameRequestCases) và được chạy bằng vòng lặp bên dưới;
// ca nhiều bước / song song / DB là các test "custom" ở cuối file. VÒNG ĐỜI KHÉP KÍN: mọi dữ liệu tự tạo (tên tiền tố `QA_`) được xóa
// NGAY sau mỗi test (afterEach, idempotent) + lưới an toàn afterAll + sweeper `QA_` ở beforeAll; không ghi lên dữ liệu gốc.
// Kỳ vọng bám cột Expected của testcase; 401/403/404/405/409 là GIẢ ĐỊNH (A9..A14) - nếu BE trả khác thì ghi nhận và hỏi BE.
import { test, expect } from '@playwright/test';
import { AF400API, AF400Db, createCategoryApiContext, loginForToken } from '../../src/api/AF400API.js';
import { env, hasAdminCredentials } from '../../src/config/env.js';
import { af400Env, factories, hasAf400DbConfig, hasAgencyAccount, hasGiftCategory, hasViewerAccount } from '../../src/test-data/af400Data.js';
import {
  apiConfig, apiEndpoints, authModes, contentTypes, defaultBodies, fieldNames, nameRequestCases, pathTargets,
  requestCases, sensitiveKeyPattern, sortBodies, stackTracePattern,
} from '../../src/test-data/apiAf400Data.js';
import { CONTENT_TYPES, HTTP_METHODS, STATUS } from '../../src/utils/constants.js';
import { collectKeys, safeJson, bodyText, swapCase } from '../../src/utils/helpers.js';

const NOT_FOUND = 404;
const CONFLICT = 409;
const REDIRECTS = [307, 308];
const SERVER_ERROR_FLOOR = 500;
const CLIENT_ERROR_FLOOR = 400;
const noRedirect = 0;

const METHOD_BY_ENDPOINT = {
  list: HTTP_METHODS.GET, create: HTTP_METHODS.POST, detail: HTTP_METHODS.GET,
  patch: HTTP_METHODS.PATCH, remove: HTTP_METHODS.DELETE, sort: HTTP_METHODS.PUT,
};
const MUTATING = new Set(['create', 'patch', 'remove', 'sort']);
const BODY_ENDPOINTS = new Set(['create', 'patch', 'sort']);

test.describe.configure({ mode: 'serial' }); // tuần tự: môi trường Dev dùng chung, tránh 429 / lệch thứ tự

let apiContext;
let api;
const tokens = {};
const pendingContexts = [];
let protectedIds = new Set(); // id dữ liệu gốc có sẵn trước khi suite chạy - không bao giờ bị xóa/sửa

test.beforeAll(async () => {
  if (!hasAdminCredentials()) return;
  apiContext = await createCategoryApiContext();
  tokens.admin = await loginForToken(env.adminEmail, env.adminPassword);
  if (hasViewerAccount()) tokens.viewer = await loginForToken(af400Env.viewerEmail, af400Env.viewerPassword);
  if (hasAgencyAccount()) tokens.agency = await loginForToken(af400Env.agencyEmail, af400Env.agencyPassword, af400Env.agencyLoginPath);
  api = new AF400API(apiContext, tokens.admin);
  if (tokens.admin) protectedIds = await api.sweepOrphans(); // dọn rác category `QA_` (gift_count = 0) của lần chạy bị ngắt
});

test.afterAll(async () => {
  while (pendingContexts.length > 0) await pendingContexts.pop().cleanup().catch(() => undefined); // lưới an toàn
  await apiContext?.dispose();
});

test.afterEach(async () => {
  while (pendingContexts.length > 0) await pendingContexts.pop().cleanup();
});

const needAdmin = () => test.skip(!tokens.admin, 'Thiếu ADMIN_EMAIL / ADMIN_PASSWORD (hoặc đăng nhập thất bại) trong .env');
const needAccount = (kind) => {
  if (kind) test.skip(!tokens[kind], `Thiếu tài khoản ${kind} (AF400_${kind.toUpperCase()}_*) trong .env`);
};
const needDb = () => test.skip(!hasAf400DbConfig(), 'Thiếu cấu hình DB read-only (DB_HOST/DB_PORT/DB_NAME/DB_USER) - bỏ qua phần đối soát DB');
const needGiftCategory = () => test.skip(!hasGiftCategory(), 'Thiếu AF400_GIFT_CATEGORY_ID / AF400_GIFT_CATEGORY_GIFT_COUNT (category có gift - FX-G)');

const htmlEscape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// eslint-disable-next-line no-control-regex
const stripControl = (text) => text.replace(/[\u0000-\u001f]/g, '');

/** Ngữ cảnh 1 ca: fixture, snapshot trước/sau, tên đã sinh (để dọn dẹp). */
class CaseContext {
  constructor() {
    this.ids = {};
    this.names = {};
    this.records = {};
    this.tracked = new Set();
    this.values = new Map();
    this.deletedKeys = new Set();
    pendingContexts.push(this);
  }

  track(name) {
    if (typeof name !== 'string') return;
    [name, name.trim(), stripControl(name), stripControl(name).trim()].forEach((variant) => this.tracked.add(variant));
  }

  fresh(suffix = '') {
    const name = factories.base(suffix);
    this.lastFreshName = name;
    this.track(name);
    return name;
  }

  value(item) {
    if (!this.values.has(item.key)) {
      const made = item.make(this);
      this.values.set(item.key, made);
      this.track(made);
    }
    return this.values.get(item.key);
  }

  foreignId() {
    this.foreignIdValue = Number(pathTargets.missing());
    return this.foreignIdValue;
  }

  pos(position) {
    return this.records.A.sort_order + position - 1;
  }

  async createFixture(key) {
    const name = factories.base(key);
    this.track(name);
    const record = await api.createAndFind(name);
    expect(record, `Không tạo được fixture ${key}`).toBeTruthy();
    this.records[key] = record;
    this.ids[key] = record.id;
    this.names[key] = name;
  }

  async prepare(fixture) {
    if (fixture === 'five') for (const letter of apiConfig.fixtureLetters) await this.createFixture(letter);
    if (fixture === 'one') await this.createFixture('X');
  }

  async snapshot() {
    const { data } = await api.fetchAll();
    return [...data].sort((a, b) => a.sort_order - b.sort_order);
  }

  async capture() {
    this.before = await this.snapshot();
    this.beforeIds = new Set(this.before.map((item) => item.id));
    this.totalBefore = this.before.length;
  }

  /** Mọi fixture còn nguyên (name / sort_order / gift_count) và không có bản ghi mới mang tên đã thử. */
  async expectNoSideEffects() {
    const after = await this.snapshot();
    for (const key of Object.keys(this.ids)) {
      if (this.deletedKeys.has(key)) continue;
      const before = this.before.find((item) => item.id === this.ids[key]);
      const now = after.find((item) => item.id === this.ids[key]);
      expect(now, `Fixture ${key} không được biến mất`).toBeTruthy();
      expect({ name: now.name, sort_order: now.sort_order, gift_count: now.gift_count })
        .toEqual({ name: before.name, sort_order: before.sort_order, gift_count: before.gift_count });
    }
    for (const name of this.tracked) {
      const countBefore = this.before.filter((item) => item.name === name).length;
      const countAfter = after.filter((item) => item.name === name).length;
      expect(countAfter, `Không được tạo thêm category "${name}"`).toBeLessThanOrEqual(countBefore);
    }
  }

  async cleanup() {
    const ids = new Set(Object.values(this.ids));
    if (this.tracked.size > 0) {
      const after = await this.snapshot();
      const isOriginal = (id) => (this.beforeIds ? this.beforeIds.has(id) && !ids.has(id) : protectedIds.has(id));
      after.filter((item) => this.tracked.has(item.name) && !isOriginal(item.id)).forEach((item) => ids.add(item.id));
    }
    for (const id of ids) {
      if (!protectedIds.has(id)) await api.remove(id).catch(() => undefined); // 404 / đã xóa: bỏ qua
    }
  }

  letterOrder(list) {
    const byId = new Map(Object.entries(this.ids).map(([letter, id]) => [id, letter]));
    return list.filter((item) => byId.has(item.id)).map((item) => byId.get(item.id)).join('');
  }
}

// ---------------------------------------------------------------------------
// Request builder cho ca dạng bảng
// ---------------------------------------------------------------------------
const resolveTarget = (c, ctx) => {
  const key = c.target ?? (c.fx === 'one' ? 'X' : 'A');
  return ctx.ids[key] ?? pathTargets[key]?.() ?? key;
};

const resolveUrl = (c, ctx) => {
  if (c.url) return c.url(ctx);
  if (c.ep === 'list' || c.ep === 'create') return apiEndpoints.collection();
  const target = resolveTarget(c, ctx);
  return c.ep === 'sort' ? apiEndpoints.sort(target) : apiEndpoints.item(target);
};

const buildRequest = (c, ctx) => {
  const auth = authModes[c.auth ?? 'admin'](tokens);
  const options = { token: '', headers: { ...auth.headers }, params: { ...auth.params, ...c.query?.(ctx) } };
  if (Object.keys(options.params).length === 0) delete options.params;
  const method = c.method ?? METHOD_BY_ENDPOINT[c.ep];
  if ('raw' in c) {
    options.data = c.raw(ctx);
    if (c.contentType === 'empty') options.headers['Content-Type'] = '';
    else if (c.contentType !== 'none') options.headers['Content-Type'] = contentTypes[c.contentType ?? 'json'];
    try { ctx.track(JSON.parse(options.data)?.name); } catch { /* body không phải JSON: không có tên để dọn */ }
  } else {
    const data = c.body ? c.body(ctx) : (BODY_ENDPOINTS.has(c.ep) && !c.method ? defaultBodies[c.ep]?.(ctx) : undefined);
    if (data !== undefined) options.data = data;
    ctx.track(data?.name);
  }
  if (typeof options.data?.name === 'string') ctx.lastBodyName = options.data.name;
  else if (typeof options.data === 'string') {
    try { ctx.lastBodyName = JSON.parse(options.data)?.name; } catch { ctx.lastBodyName = undefined; }
  }
  return { method, url: resolveUrl(c, ctx), options };
};

const expectedNameFor = (ctx, item) => {
  const raw = item ? ctx.value(item) : ctx.lastBodyName;
  return item?.shown ? item.shown(raw) : (item ? raw : raw?.trim());
};

const findCreated = async (ctx, item) => {
  const expected = expectedNameFor(ctx, item);
  const all = await ctx.snapshot();
  const found = all.find((entry) => entry.name === expected || entry.name === htmlEscape(expected ?? ''));
  expect(found, `GET list phải có category "${expected}"`).toBeTruthy();
  return found;
};

// ---------------------------------------------------------------------------
// Registry các check (tên -> hàm). Tham số chuỗi dạng `groupOrderIs:ABCDE`.
// ---------------------------------------------------------------------------
const hasSensitive = (json) => collectKeys(json).some((key) => sensitiveKeyPattern.test(key));
const sortedKeys = (object) => Object.keys(object).sort();
const expectErrorShape = (json) => {
  expect(Array.isArray(json?.detail)).toBe(true);
  for (const error of json.detail) {
    expect(error).toMatchObject({ loc: expect.any(Array), msg: expect.any(String), type: expect.any(String) });
  }
};

const checkRegistry = {
  noData: ({ json }) => {
    expect(json?.data).toBeUndefined();
    expect(json?.name).toBeUndefined();
  },
  listSchema: ({ json }) => {
    expect(sortedKeys(json)).toEqual(expect.arrayContaining([...fieldNames.listEnvelope].sort()));
    expect(Array.isArray(json.data)).toBe(true);
    expect(json).toMatchObject({ total_count: expect.any(Number), has_more: expect.any(Boolean) });
    for (const item of json.data) {
      expect(item).toMatchObject({ id: expect.any(Number), name: expect.any(String), sort_order: expect.any(Number), gift_count: expect.any(Number) });
    }
  },
  listNotEmptyArray: ({ json }) => {
    expect(Array.isArray(json.data)).toBe(true);
    expect(json.data.length).toBeGreaterThan(0);
  },
  listFieldNames: ({ json }) => {
    for (const item of json.data) expect(sortedKeys(item)).toEqual([...fieldNames.category].sort());
  },
  listFieldTypes: ({ json }) => {
    for (const item of json.data) {
      expect(typeof item.id).toBe('number');
      expect(typeof item.name).toBe('string');
      expect(Number.isInteger(item.sort_order)).toBe(true);
      expect(Number.isInteger(item.gift_count)).toBe(true);
    }
    expect(typeof json.has_more).toBe('boolean');
  },
  listRequiredNotNull: ({ json }) => {
    for (const item of json.data) {
      expect(item.id).not.toBeNull();
      expect(item.name).not.toBeNull();
    }
  },
  contentTypeJson: ({ res }) => expect(res.headers()['content-type']).toContain(CONTENT_TYPES.json),
  sortedAscending: ({ json }) => {
    const orders = json.data.map((item) => item.sort_order);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));
  },
  noSensitive: ({ json }) => expect(hasSensitive(json)).toBe(false),
  fixtureGiftCountZero: async ({ ctx }) => {
    const all = await ctx.snapshot();
    for (const id of Object.values(ctx.ids)) expect(all.find((item) => item.id === id).gift_count).toBe(0);
  },
  hasMoreTrue: ({ json }) => expect(json.has_more).toBe(true),
  firstIsSmallestSortOrder: ({ json }) => {
    expect(json.data.length).toBeGreaterThan(0);
    expect(json.data[0].sort_order).toBe(Math.min(...json.data.map((item) => item.sort_order)));
  },
  emptyData: ({ json }) => expect(json.data).toEqual([]),
  emptyIfOk: ({ res, json }) => { if (res.ok()) expect(json.data).toEqual([]); },
  errorShape: ({ json }) => expectErrorShape(json),
  noStack: ({ text }) => expect(text).not.toMatch(stackTracePattern),
  jsonBody: ({ res }) => expect(res.headers()['content-type'] ?? '').toContain(CONTENT_TYPES.json),
  fastResponse: ({ ctx }) => expect(ctx.elapsed).toBeLessThan(apiConfig.responseBudgetMs),
  notCreated: ({ ctx }) => ctx.expectNoSideEffects(),
  fixturesUnchanged: ({ ctx }) => ctx.expectNoSideEffects(),
  createdListed: async ({ ctx }) => { await findCreated(ctx); },
  createdListedAs: async ({ ctx, c }) => { await findCreated(ctx, c.nameItem); },
  detailNameAs: async ({ ctx, c }) => {
    const expected = expectedNameFor(ctx, c.nameItem);
    const detail = await safeJson(await api.detail(ctx.ids.A));
    expect([expected, htmlEscape(expected)]).toContain(detail.name);
  },
  messageResponse: ({ json }) => expect(json).toMatchObject({ detail: expect.any(String) }),
  dbSingleByName: async ({ ctx }) => {
    needDb();
    const db = new AF400Db();
    await db.connect();
    try {
      expect((await db.getCategoryByName(expectedNameFor(ctx))).length).toBe(1);
    } finally {
      await db.close();
    }
  },
  createdAutoFields: async ({ ctx }) => {
    const found = await findCreated(ctx);
    const maxBefore = Math.max(0, ...ctx.before.map((item) => item.sort_order));
    expect(found).toMatchObject({ id: expect.any(Number), gift_count: 0 });
    expect(found.sort_order).toBe(maxBefore + 1);
  },
  createdIdIgnored: async ({ ctx }) => {
    const found = await findCreated(ctx);
    expect(found.id).not.toBe(ctx.foreignIdValue);
  },
  createdGiftCountZero: async ({ ctx }) => expect((await findCreated(ctx)).gift_count).toBe(0),
  singleByNameX: async ({ ctx }) => {
    const all = await ctx.snapshot();
    expect(all.filter((item) => item.name === ctx.names.X).length).toBe(1);
  },
  listStillWorks: async () => expect((await api.list()).status()).toBe(STATUS.OK),
  detailOfTarget: ({ ctx, json }) => {
    expect(json).toMatchObject({ id: ctx.ids.A, name: ctx.names.A, sort_order: expect.any(Number), gift_count: expect.any(Number) });
  },
  zeroPaddedSameAsA: ({ ctx, res, json }) => { if (res.status() === STATUS.OK) expect(json.id).toBe(ctx.ids.A); },
  detailFieldNames: ({ json }) => expect(sortedKeys(json)).toEqual([...fieldNames.category].sort()),
  detailFieldTypes: ({ json }) => {
    expect(typeof json.id).toBe('number');
    expect(typeof json.name).toBe('string');
    expect(Number.isInteger(json.sort_order)).toBe(true);
    expect(Number.isInteger(json.gift_count)).toBe(true);
  },
  detailMatchesDb: async ({ ctx, json }) => {
    needDb();
    const db = new AF400Db();
    await db.connect();
    try {
      const row = await db.getCategory(ctx.ids.A);
      expect({ name: json.name, sort_order: json.sort_order }).toEqual({ name: row.name, sort_order: row.sort_order });
    } finally {
      await db.close();
    }
  },
  targetStillGone: async ({ ctx }) => {
    const all = await ctx.snapshot();
    expect(all.find((item) => item.id === ctx.ids.X)).toBeUndefined();
  },
  targetStillExists: async ({ ctx }) => expect((await api.detail(ctx.ids.X)).status()).toBe(STATUS.OK),
  targetGiftCountUnchanged: async ({ ctx }) => {
    const after = (await ctx.snapshot()).find((item) => item.id === ctx.ids.A);
    expect(after.gift_count).toBe(ctx.before.find((item) => item.id === ctx.ids.A).gift_count);
  },
  noNegativeSortOrder: async ({ ctx }) => {
    const after = await ctx.snapshot();
    for (const item of after) expect(item.sort_order).toBeGreaterThanOrEqual(0);
  },
  detailGoneAfter: async ({ ctx }) => expect((await api.detail(ctx.ids.X)).status()).toBe(NOT_FOUND),
  listLacksTarget: async ({ ctx }) => {
    const after = await ctx.snapshot();
    expect(after.find((item) => item.id === ctx.ids.X)).toBeUndefined();
  },
  totalDecreasedByOne: async ({ ctx }) => {
    const { total } = await api.fetchAll();
    expect(total).toBe(ctx.totalBefore - 1);
  },
  dbGone: async ({ ctx }) => {
    needDb();
    const db = new AF400Db();
    await db.connect();
    try {
      expect(await db.countCategoryById(ctx.ids.X)).toBe(0);
    } finally {
      await db.close();
    }
  },
  otherFixturesUnchanged: async ({ ctx, c }) => {
    const targetKey = c.target ?? 'A';
    const after = await ctx.snapshot();
    for (const key of Object.keys(ctx.ids).filter((k) => k !== targetKey)) {
      const before = ctx.before.find((item) => item.id === ctx.ids[key]);
      const now = after.find((item) => item.id === ctx.ids[key]);
      expect({ name: now.name, gift_count: now.gift_count }).toEqual({ name: before.name, gift_count: before.gift_count });
    }
  },
  fixtureSortContiguous: async ({ ctx, c }) => {
    if (c.ep === 'remove') ctx.deletedKeys.add(c.target ?? 'A');
    const after = await ctx.snapshot();
    const remaining = Object.values(ctx.ids).map((id) => after.find((item) => item.id === id)).filter(Boolean)
      .sort((a, b) => a.sort_order - b.sort_order);
    remaining.slice(1).forEach((item, index) => expect(item.sort_order).toBe(remaining[index].sort_order + 1));
  },
  dbSortUnique: async () => {
    const orders = (await api.fetchAll()).data.map((item) => item.sort_order);
    expect(new Set(orders).size).toBe(orders.length);
    if (!hasAf400DbConfig()) return;
    const db = new AF400Db();
    await db.connect();
    try {
      const dbOrders = (await db.listCategories()).map((row) => row.sort_order);
      expect(new Set(dbOrders).size).toBe(dbOrders.length);
    } finally {
      await db.close();
    }
  },
  sortOrderUnique: async () => {
    const orders = (await api.fetchAll()).data.map((item) => item.sort_order);
    expect(new Set(orders).size).toBe(orders.length);
  },
  outsideGroupUnchanged: async ({ ctx }) => {
    const after = await ctx.snapshot();
    const groupIds = new Set(Object.values(ctx.ids));
    for (const before of ctx.before.filter((item) => !groupIds.has(item.id))) {
      expect(after.find((item) => item.id === before.id).sort_order).toBe(before.sort_order);
    }
  },
  targetIsFirstOfAll: async ({ ctx, c }) => expect((await ctx.snapshot())[0].id).toBe(ctx.ids[c.target ?? 'A']),
  targetIsLastOfAll: async ({ ctx, c }) => expect((await ctx.snapshot()).at(-1).id).toBe(ctx.ids[c.target ?? 'A']),
  fixtureSortOrdersUnchanged: async ({ ctx }) => {
    const after = await ctx.snapshot();
    for (const id of Object.values(ctx.ids)) {
      expect(after.find((item) => item.id === id).sort_order).toBe(ctx.before.find((item) => item.id === id).sort_order);
    }
  },
  outsideRangeUnchanged: async ({ ctx }) => {
    const after = await ctx.snapshot();
    const upper = ctx.pos(2);
    for (const before of ctx.before.filter((item) => item.sort_order > upper || item.sort_order < ctx.pos(1))) {
      expect(after.find((item) => item.id === before.id).sort_order).toBe(before.sort_order);
    }
  },
};

const objectChecks = {
  lengthIs: ({ json }, value) => expect(json.data.length).toBe(value),
  lengthAtMost: ({ json }, value) => expect(json.data.length).toBeLessThanOrEqual(value),
  locIncludes: ({ json }, value) => expect(json.detail.some((error) => error.loc.includes(value))).toBe(true),
  detailNameIs: async ({ ctx }, value) => {
    const detail = await safeJson(await api.detail(ctx.ids.A));
    expect([value, htmlEscape(value)]).toContain(detail.name);
  },
  loc: ({ json }, value, spec) => {
    expectErrorShape(json);
    const match = json.detail.find((error) => JSON.stringify(error.loc) === JSON.stringify(value));
    expect(match, `detail phải có loc ${JSON.stringify(value)}`).toBeTruthy();
    if (spec.type) expect(match.type).toBe(spec.type);
  },
};

const runCheck = async (spec, state) => {
  if (typeof spec === 'string') {
    const [name, argument] = spec.split(':');
    if (name === 'groupOrderIs') {
      const after = await state.ctx.snapshot();
      expect(state.ctx.letterOrder(after)).toBe(argument);
      return;
    }
    await checkRegistry[name](state);
    return;
  }
  const [key] = Object.keys(spec);
  await objectChecks[key](state, spec[key], spec);
};

const runTableCase = async (c) => {
  needAdmin();
  needAccount(c.need);
  const ctx = new CaseContext();
  await ctx.prepare(c.fx);
  if (c.deleteTarget) {
    await api.remove(ctx.ids.X);
    ctx.deletedKeys.add('X');
  }
  await ctx.capture();
  const { method, url, options } = buildRequest(c, ctx);
  let response;
  const started = Date.now();
  for (let attempt = 0; attempt < (c.repeat ?? 1); attempt += 1) response = await api.send(method, url, options);
  ctx.elapsed = Date.now() - started;
  expect(c.status, `HTTP ${response.status()} không nằm trong kỳ vọng`).toContain(response.status());
  const text = await bodyText(response);
  let json;
  try { json = JSON.parse(text); } catch { json = undefined; }
  if (c.ep === 'remove' && response.ok()) ctx.deletedKeys.add(c.target ?? (c.fx === 'one' ? 'X' : 'A'));
  const state = { ctx, res: response, json, text, c };
  for (const spec of c.checks ?? []) await runCheck(spec, state);
  if (MUTATING.has(c.ep) && response.status() >= CLIENT_ERROR_FLOOR) await ctx.expectNoSideEffects();
};

/** Ca tùy biến: tự tạo ngữ cảnh, chạy hàm `body(ctx)`. */
const customTest = (id, title, options, body) => {
  test(`[${id}] ${title}`, async () => {
    needAdmin();
    needAccount(options.need);
    const ctx = new CaseContext();
    await ctx.prepare(options.fx);
    await ctx.capture();
    await body(ctx);
  });
};

const skipTest = (id, title, reason) => {
  test(`[${id}] ${title}`, async () => {
    test.skip(true, reason);
  });
};

const apiId = (n) => `AF400-API-${n}`;

// ===========================================================================
// NHÓM A - Ca dạng bảng (Data-Driven): mỗi phần tử = 1 test độc lập mang ID testcase
// ===========================================================================
test.describe('AF400 API - Ma trận request (table-driven)', () => {
  for (const c of [...requestCases, ...nameRequestCases]) {
    test(`[${c.id}] ${c.ep.toUpperCase()}: ${c.title}`, async () => {
      await runTableCase(c);
    });
  }
});

// ===========================================================================
// NHÓM B - Ca tùy biến (nhiều bước / song song / DB)
// ===========================================================================
test.describe('AF400 API - GET /gift/category/ (custom)', () => {
  customTest(apiId('022'), 'Metadata phân trang: total_count = số category thực tế, has_more = false khi trả hết', { fx: 'five' }, async (ctx) => {
    const response = await api.list();
    const json = await response.json();
    const all = await api.fetchAll();
    expect(json.total_count).toBe(all.data.length);
    expect(typeof json.has_more).toBe('boolean');
    expect(all.total).toBe(all.data.length);
    expect(ctx.totalBefore).toBe(all.data.length);
  });

  customTest(apiId('023'), 'Dữ liệu khớp DB (số bản ghi, name, sort_order)', { fx: 'five' }, async (ctx) => {
    needDb();
    const db = new AF400Db();
    await db.connect();
    try {
      const rows = await db.listCategories();
      expect(ctx.before.map((item) => ({ id: item.id, name: item.name, sort_order: item.sort_order })))
        .toEqual(rows.map((row) => ({ id: row.id, name: row.name, sort_order: row.sort_order })));
    } finally {
      await db.close();
    }
  });

  customTest(apiId('025'), 'Danh sách rỗng khi chưa có category (cần DB seed)', {}, async (ctx) => {
    test.skip(ctx.totalBefore > 0, 'Môi trường dùng chung luôn có category; ca rỗng cần DB seed (Guardrail 8 cấm ghi DB)');
    const json = await (await api.list()).json();
    expect(json).toMatchObject({ data: [], total_count: 0, has_more: false });
  });

  customTest(apiId('029'), 'gift_count đúng số gift của category G', {}, async (ctx) => {
    needGiftCategory();
    const found = ctx.before.find((item) => item.id === Number(af400Env.giftCategoryId));
    expect(found, 'Category G phải có trong danh sách').toBeTruthy();
    expect(found.gift_count).toBe(af400Env.giftCategoryGiftCount);
  });

  customTest(apiId('031'), 'gift_count khớp DB (SELECT count gift chưa xóa mềm)', {}, async (ctx) => {
    needGiftCategory();
    needDb();
    const db = new AF400Db();
    await db.connect();
    try {
      const found = ctx.before.find((item) => item.id === Number(af400Env.giftCategoryId));
      expect(found.gift_count).toBe(await db.countActiveGifts(found.id));
    } finally {
      await db.close();
    }
  });

  skipTest(apiId('032'), 'gift_count giảm khi xóa mềm 1 gift', 'Cần tạo/xóa gift (API AF100/AF200 chưa có trong spec AF400) và sẽ làm thay đổi dữ liệu gift thật');

  customTest(apiId('033'), 'Category tạo mới nằm cuối, sort_order = max trước đó + 1', {}, async (ctx) => {
    const name = ctx.fresh();
    expect((await api.create({ name })).status()).toBe(STATUS.OK);
    const after = await ctx.snapshot();
    const created = after.at(-1);
    expect(created.name).toBe(name);
    expect(created.sort_order).toBe(Math.max(0, ...ctx.before.map((item) => item.sort_order)) + 1);
  });

  customTest(apiId('034'), 'Sau xóa, sort_order các category còn lại liên tục, không trùng', { fx: 'five' }, async (ctx) => {
    expect((await api.remove(ctx.ids.C)).status()).toBe(STATUS.OK);
    ctx.deletedKeys.add('C');
    await checkRegistry.fixtureSortContiguous({ ctx, c: { ep: 'remove', target: 'C' } });
    await checkRegistry.sortOrderUnique({});
  });

  customTest(apiId('043'), 'items_per_page lớn hơn tổng số bản ghi: trả đủ, has_more = false', { fx: 'five' }, async (ctx) => {
    test.skip(ctx.totalBefore > apiConfig.maxItemsPerPage, 'Tổng category vượt giới hạn 100: không áp dụng ca này');
    const json = await (await api.list({ items_per_page: apiConfig.maxItemsPerPage })).json();
    expect(json.data.length).toBe(ctx.totalBefore);
    expect(json.has_more).toBe(false);
  });

  customTest(apiId('050'), 'Trang 1 và trang 2 không trùng bản ghi', { fx: 'five' }, async () => {
    const first = await (await api.list({ items_per_page: 2, page: 1 })).json();
    const second = await (await api.list({ items_per_page: 2, page: 2 })).json();
    const firstIds = first.data.map((item) => item.id);
    expect(second.data.length).toBeGreaterThan(0);
    for (const item of second.data) expect(firstIds).not.toContain(item.id);
  });

  customTest(apiId('051'), 'Trang cuối không đủ phần tử', { fx: 'five' }, async (ctx) => {
    const perPage = 3;
    const json = await (await api.list({ items_per_page: perPage, page: 2 })).json();
    expect(json.data.length).toBe(Math.min(perPage, Math.max(0, ctx.totalBefore - perPage)));
    expect(json.has_more).toBe(ctx.totalBefore > perPage * 2);
  });

  customTest(apiId('059'), 'total_count nhất quán giữa các trang', { fx: 'five' }, async () => {
    const first = await (await api.list({ items_per_page: 2, page: 1 })).json();
    const second = await (await api.list({ items_per_page: 2, page: 2 })).json();
    expect(first.total_count).toBe(second.total_count);
  });

  customTest(apiId('060'), 'Gọi lặp cùng request: dữ liệu và thứ tự giống nhau', { fx: 'five' }, async () => {
    const query = { items_per_page: 3, page: 1 };
    const first = await (await api.list(query)).json();
    const second = await (await api.list(query)).json();
    expect(second.data).toEqual(first.data);
  });

  customTest(apiId('062'), 'has_more = true khi còn trang kế', { fx: 'five' }, async () => {
    const json = await (await api.list({ items_per_page: 2, page: 1 })).json();
    expect(json.has_more).toBe(true);
  });

  customTest(apiId('066'), 'Không có dấu / cuối URL: 200 hoặc redirect 307/308 nhất quán', {}, async () => {
    const response = await api.send(HTTP_METHODS.GET, apiEndpoints.withoutTrailingSlash(), { maxRedirects: noRedirect });
    expect([STATUS.OK, ...REDIRECTS]).toContain(response.status());
    if (REDIRECTS.includes(response.status())) expect(response.headers().location).toContain(apiEndpoints.collection().replace(/^.*\/gift\//, 'gift/'));
  });

  customTest(apiId('072'), `${apiConfig.concurrentList} request đồng thời: tất cả 200, dữ liệu giống nhau, không 5xx`, { fx: 'five' }, async () => {
    const responses = await Promise.all(Array.from({ length: apiConfig.concurrentList }, () => api.list()));
    const bodies = [];
    for (const response of responses) {
      expect(response.status()).toBe(STATUS.OK);
      bodies.push(JSON.stringify(await response.json()));
    }
    expect(new Set(bodies).size).toBe(1);
  });
});

test.describe('AF400 API - POST /gift/category/ (custom)', () => {
  customTest(apiId('110'), 'name phân biệt hoa/thường: tạo qa_case khi đã có QA_CASE', {}, async (ctx) => {
    const lower = ctx.fresh().toLowerCase();
    const upper = swapCase(lower);
    ctx.track(upper);
    expect((await api.create({ name: lower })).status()).toBe(STATUS.OK);
    expect((await api.create({ name: upper })).status()).toBe(STATUS.OK);
    const after = await ctx.snapshot();
    expect(after.map((item) => item.name)).toEqual(expect.arrayContaining([lower, upper]));
  });

  customTest(apiId('128'), 'Double submit cùng tên trong 1 giây: 1 request 200, 1 request 409', {}, async (ctx) => {
    const name = ctx.fresh();
    const started = Date.now();
    const first = await api.create({ name });
    const second = await api.create({ name });
    expect(Date.now() - started).toBeLessThan(apiConfig.doubleSubmitWindowMs * 4);
    expect([first.status(), second.status()].sort()).toEqual([STATUS.OK, CONFLICT]);
    expect((await ctx.snapshot()).filter((item) => item.name === name).length).toBe(1);
  });

  customTest(apiId('129'), '2 request tạo đồng thời cùng tên: 1 thành công, 1 bị 409, không 500', {}, async (ctx) => {
    const name = ctx.fresh();
    const [first, second] = await Promise.all([api.create({ name }), api.create({ name })]);
    expect([first.status(), second.status()].sort()).toEqual([STATUS.OK, CONFLICT]);
    expect((await ctx.snapshot()).filter((item) => item.name === name).length).toBe(1);
  });

  customTest(apiId('130'), 'Tạo 2 category liên tiếp: sort_order tăng đúng', {}, async (ctx) => {
    const first = ctx.fresh('1');
    const second = ctx.fresh('2');
    expect((await api.create({ name: first })).status()).toBe(STATUS.OK);
    expect((await api.create({ name: second })).status()).toBe(STATUS.OK);
    const after = await ctx.snapshot();
    const orderOf = (name) => after.find((item) => item.name === name).sort_order;
    expect(orderOf(second)).toBe(orderOf(first) + 1);
  });
});

test.describe('AF400 API - GET /gift/category/{id} và PATCH (custom)', () => {
  customTest(apiId('163'), 'gift_count chi tiết khớp truy vấn đếm gift (category G)', {}, async () => {
    needGiftCategory();
    const json = await (await api.detail(af400Env.giftCategoryId)).json();
    expect(json.gift_count).toBe(af400Env.giftCategoryGiftCount);
    if (hasAf400DbConfig()) {
      const db = new AF400Db();
      await db.connect();
      try {
        expect(json.gift_count).toBe(await db.countActiveGifts(json.id));
      } finally {
        await db.close();
      }
    }
  });

  customTest(apiId('193'), 'Chỉ đổi hoa/thường của chính tên đó', { fx: 'five' }, async (ctx) => {
    const renamed = swapCase(ctx.names.A);
    ctx.track(renamed);
    expect((await api.update(ctx.ids.A, { name: renamed })).status()).toBe(STATUS.OK);
    expect((await (await api.detail(ctx.ids.A)).json()).name).toBe(renamed);
  });

  customTest(apiId('202'), 'Đổi sang tên trùng category khác: 409, tên A không đổi', { fx: 'five' }, async (ctx) => {
    const response = await api.update(ctx.ids.A, { name: ctx.names.B });
    expect(response.status()).toBe(CONFLICT);
    await ctx.expectNoSideEffects();
  });

  customTest(apiId('203'), 'Đổi sang tên trùng sau khi trim: từ chối, tên A không đổi', { fx: 'five' }, async (ctx) => {
    const response = await api.update(ctx.ids.A, { name: ` ${ctx.names.B} ` });
    expect(response.status()).toBe(CONFLICT);
    await ctx.expectNoSideEffects();
  });

  customTest(apiId('204'), 'Đặt lại đúng tên hiện tại của chính category: không báo trùng', { fx: 'five' }, async (ctx) => {
    const response = await api.update(ctx.ids.A, { name: ctx.names.A });
    expect(response.status()).toBe(STATUS.OK);
    expect((await (await api.detail(ctx.ids.A)).json()).name).toBe(ctx.names.A);
  });

  customTest(apiId('213'), 'Chỉ gửi name (partial): sort_order của C không về 0, vị trí không đổi', { fx: 'five' }, async (ctx) => {
    const before = ctx.before.find((item) => item.id === ctx.ids.C);
    const renamed = ctx.fresh();
    expect((await api.update(ctx.ids.C, { name: renamed })).status()).toBe(STATUS.OK);
    const after = await ctx.snapshot();
    const updated = after.find((item) => item.id === ctx.ids.C);
    expect(updated.sort_order).not.toBe(0);
    expect(updated.sort_order).toBe(before.sort_order);
    expect(ctx.letterOrder(after)).toBe(apiConfig.fixtureLetters.join(''));
  });

  customTest(apiId('214'), 'Cập nhật thành công và lưu DB', { fx: 'five' }, async (ctx) => {
    const renamed = ctx.fresh();
    expect((await api.update(ctx.ids.A, { name: renamed })).status()).toBe(STATUS.OK);
    expect((await (await api.detail(ctx.ids.A)).json()).name).toBe(renamed);
    if (hasAf400DbConfig()) {
      const db = new AF400Db();
      await db.connect();
      try {
        expect((await db.getCategory(ctx.ids.A)).name).toBe(renamed);
      } finally {
        await db.close();
      }
    }
  });

  customTest(apiId('215'), 'Body id khác path category_id: chỉ A bị đổi tên', { fx: 'five' }, async (ctx) => {
    const renamed = ctx.fresh();
    const response = await api.update(ctx.ids.A, { id: ctx.ids.B, name: renamed });
    expect(response.status()).toBe(STATUS.OK);
    const after = await ctx.snapshot();
    expect(after.find((item) => item.id === ctx.ids.A).name).toBe(renamed);
    expect(after.find((item) => item.id === ctx.ids.B).name).toBe(ctx.names.B);
  });

  customTest(apiId('218'), 'Gửi cùng request 5 lần liên tiếp: cả 5 lần 200, trạng thái cuối giống nhau', { fx: 'five' }, async (ctx) => {
    const renamed = ctx.fresh();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await api.update(ctx.ids.A, { name: renamed })).status()).toBe(STATUS.OK);
    }
    expect((await (await api.detail(ctx.ids.A)).json()).name).toBe(renamed);
  });

  customTest(apiId('219'), '2 admin sửa đồng thời cùng category: không 500, kết quả là 1 trong 2 tên', { fx: 'five' }, async (ctx) => {
    const first = ctx.fresh('1');
    const second = ctx.fresh('2');
    const responses = await Promise.all([api.update(ctx.ids.A, { name: first }), api.update(ctx.ids.A, { name: second })]);
    for (const response of responses) expect(response.status()).toBeLessThan(SERVER_ERROR_FLOOR);
    expect([first, second]).toContain((await (await api.detail(ctx.ids.A)).json()).name);
  });

  // Vòng đời khép kín: tạo category riêng (QA_) -> tìm trong list -> sửa đúng bản ghi đó -> xóa ở afterEach (không đụng category G thật).
  customTest(apiId('221'), 'Sửa tên không đổi gift_count (category G, có rollback)', { fx: 'one' }, async (ctx) => {
    const original = ctx.before.find((item) => item.id === ctx.ids.X);
    expect(original, 'Category tự tạo phải có trong danh sách').toBeTruthy();
    const renamed = ctx.fresh();
    expect((await api.update(original.id, { name: renamed, sort_order: original.sort_order })).status()).toBe(STATUS.OK);
    const detail = await (await api.detail(original.id)).json();
    expect(detail.gift_count).toBe(original.gift_count);
  });

  customTest(apiId('222'), 'Tên mới phản ánh ở list dùng cho AF200/AF300', { fx: 'five' }, async (ctx) => {
    const renamed = ctx.fresh();
    expect((await api.update(ctx.ids.A, { name: renamed })).status()).toBe(STATUS.OK);
    const after = await ctx.snapshot();
    expect(after.find((item) => item.id === ctx.ids.A).name).toBe(renamed);
  });
});

test.describe('AF400 API - DELETE và PUT sort-order (custom)', () => {
  skipTest(apiId('253'), 'Xóa category có gift: gift thành không category', 'Xóa category G làm thay đổi gift thật (không thể rollback qua API); cần category + gift tạo riêng (API AF200 chưa có trong spec)');
  skipTest(apiId('254'), 'Gift của category bị xóa không bị xóa theo', 'Cần gift tạo riêng gắn category riêng (API AF200/AF100 chưa có trong spec AF400)');

  customTest(apiId('257'), 'Tạo lại tên đã xóa: không báo trùng', { fx: 'one' }, async (ctx) => {
    const name = ctx.names.X;
    expect((await api.remove(ctx.ids.X)).status()).toBe(STATUS.OK);
    ctx.deletedKeys.add('X');
    expect((await api.create({ name })).status()).toBe(STATUS.OK);
  });

  customTest(apiId('259'), '2 request xóa đồng thời cùng id: 1 request 200, 1 request 404, không 500', { fx: 'one' }, async (ctx) => {
    const responses = await Promise.all([api.remove(ctx.ids.X), api.remove(ctx.ids.X)]);
    expect(responses.map((response) => response.status()).sort()).toEqual([STATUS.OK, NOT_FOUND]);
    ctx.deletedKeys.add('X');
  });

  customTest(apiId('300'), 'Kéo category vừa tạo (cuối danh sách) lên đầu: các bản ghi khác dịch +1', { fx: 'five' }, async (ctx) => {
    const name = ctx.fresh();
    expect((await api.create({ name })).status()).toBe(STATUS.OK);
    const created = (await ctx.snapshot()).find((item) => item.name === name);
    const before = await ctx.snapshot();
    expect((await api.sort(created.id, sortBodies.at(1))).status()).toBe(STATUS.OK);
    const after = await ctx.snapshot();
    expect(after[0].id).toBe(created.id);
    for (const item of before.filter((entry) => entry.id !== created.id)) {
      expect(after.find((entry) => entry.id === item.id).sort_order).toBe(item.sort_order + 1);
    }
    await checkRegistry.sortOrderUnique({});
  });

  // Vòng đời khép kín: category riêng (QA_), kéo đúng bản ghi đó rồi xóa ở afterEach (không kéo category G thật làm lệch thứ tự dữ liệu gốc).
  customTest(apiId('302'), 'Đổi thứ tự không đổi name và gift_count (category G, có rollback)', { fx: 'one' }, async (ctx) => {
    const original = ctx.before.find((item) => item.id === ctx.ids.X);
    expect(original, 'Category tự tạo phải có trong danh sách').toBeTruthy();
    try {
      expect((await api.sort(original.id, sortBodies.at(1))).status()).toBe(STATUS.OK);
      const detail = await (await api.detail(original.id)).json();
      expect(detail.name).toBe(original.name);
      expect(detail.gift_count).toBe(original.gift_count);
    } finally {
      await api.sort(original.id, sortBodies.at(original.sort_order));
    }
  });

  customTest(apiId('303'), 'Kéo category sau khi xóa category khác: thứ tự đúng, sort_order liên tục', { fx: 'five' }, async (ctx) => {
    expect((await api.remove(ctx.ids.C)).status()).toBe(STATUS.OK);
    ctx.deletedKeys.add('C');
    const afterDelete = await ctx.snapshot();
    const groupStart = afterDelete.find((item) => item.id === ctx.ids.A).sort_order;
    expect((await api.sort(ctx.ids.D, sortBodies.at(groupStart))).status()).toBe(STATUS.OK);
    const after = await ctx.snapshot();
    expect(ctx.letterOrder(after)).toBe('DABE');
    await checkRegistry.fixtureSortContiguous({ ctx, c: { ep: 'sort' } });
  });

  customTest(apiId('305'), '2 admin kéo thả đồng thời: không 500, sort_order không trùng', { fx: 'five' }, async (ctx) => {
    const responses = await Promise.all([
      api.sort(ctx.ids.A, sortBodies.at(ctx.pos(5))),
      api.sort(ctx.ids.E, sortBodies.at(ctx.pos(1))),
    ]);
    for (const response of responses) expect(response.status()).toBeLessThan(SERVER_ERROR_FLOOR);
    await checkRegistry.sortOrderUnique({});
    await checkRegistry.fixtureSortContiguous({ ctx, c: { ep: 'sort' } });
  });
});

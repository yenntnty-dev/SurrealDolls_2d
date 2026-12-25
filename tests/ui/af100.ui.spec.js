// AF100 - Gift List (UI). Traceability: mỗi test gắn mã testcase_ui/AF100_testcase.md.
// Manual-Only (không tự động hóa): AF100-23, 24, 25, 59, 120, 137, 152, 159, 172, 192, 199..231, 252..255 — xem automation/AF100_readme.md.
// Locator chưa kiểm chứng live: [Pending Live Verification]. Tạo/xóa dữ liệu CHỈ trên gift/category do chính suite tạo (tên duy nhất), dọn ngay ở afterEach + afterAll + sweeper QA_ ở beforeAll.
import { test as base, expect } from '@playwright/test';
import { AF100Page } from '../../src/pages/AF100Page.js';
import { AA000Page } from '../../src/pages/AA000Page.js';
import { AF100API, LifecycleTracker, createApiContext, acquireAdminToken, hasCredentials } from '../../src/api/AF100API.js';
import * as d from '../../src/test-data/af100Data.js';
import { env, hasAdminCredentials } from '../../src/config/env.js';
import { timeouts } from '../../src/test-data/commonData.js';
import { STATUS } from '../../src/utils/constants.js';
import { safeJson, wait } from '../../src/utils/helpers.js';

const {
  labels, placeholders, messages, pulldowns, seedGifts, seedCategories, seedPrefix, animationLabels, statusLabels, af100Env, routes, apiPatterns,
} = d;
const T = (id) => `[${id}] ${d.uiTitles[id] ?? id}`;

// ---------------------------------------------------------------------------
// Session: đăng nhập UI 1 lần (beforeAll), mỗi test dùng context mới nạp storageState -> cô lập route/offline mock
// ---------------------------------------------------------------------------
const state = { storage: undefined, live: {}, categories: [], baseTotal: 0 };
let apiContext;
let api;
const tracker = new LifecycleTracker(); // vòng đời khép kín: tạo -> tìm -> sửa/xóa -> dọn ngay afterEach

const loginInto = async (browser, identifier, password) => {
  const context = await browser.newContext({
    baseURL: env.baseUrl,
    httpCredentials: env.basicAuthUser ? { username: env.basicAuthUser, password: env.basicAuthPass, send: 'always' } : undefined,
  });
  const page = await context.newPage();
  const login = new AA000Page(page);
  await login.goto();
  await login.login(identifier, password);
  await expect(page).not.toHaveURL(routes.signInPattern, { timeout: timeouts.pageLoad });
  return { context, page };
};

const test = base.extend({
  gift: async ({ browser, baseURL, httpCredentials }, use) => {
    const context = await browser.newContext({ baseURL, httpCredentials, storageState: state.storage });
    const page = await context.newPage();
    await use(new AF100Page(page));
    await context.close();
  },
});

test.describe.configure({ mode: 'serial' }); // Dev dùng chung: tránh dồn request đăng nhập/thao tác

test.beforeAll(async ({ browser }) => {
  apiContext = await createApiContext();
  if (!hasAdminCredentials()) return;
  const { context, page } = await loginInto(browser, env.adminEmail, env.adminPassword);
  state.storage = await context.storageState();
  await context.close();
  void page;
  if (!hasCredentials()) return;
  const token = await acquireAdminToken(apiContext);
  if (!token) return;
  api = new AF100API(apiContext, token);
  const seeds = await safeJson(await api.list(`keyword=${seedPrefix}&items_per_page=100`));
  for (const [key, g] of Object.entries(seedGifts)) {
    const found = seeds?.data?.find((x) => x.name === g.name);
    if (found) state.live[key] = found;
  }
  state.categories = (await safeJson(await api.categories()))?.data ?? [];
  await api.sweepOrphans(); // dọn rác QA_ của lần chạy bị ngắt trước (chỉ tên đúng schema của suite)
  state.baseTotal = (await api.total()) ?? 0;
});

test.afterEach(async () => { await tracker.cleanup(api); });

test.afterAll(async () => {
  if (api) {
    await tracker.cleanup(api); // lưới an toàn cuối (idempotent)
  }
  await apiContext.dispose();
});

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------
const needAdmin = () => test.skip(!state.storage, 'Thiếu ADMIN_EMAIL / ADMIN_PASSWORD trong .env (không đăng nhập được)');
const needApi = () => { needAdmin(); test.skip(!api, 'Không có API token Admin để chuẩn bị dữ liệu'); };
const needSeed = (...keys) => {
  if (keys.length === 0) { needAdmin(); return; }
  needApi();
  const missing = keys.filter((k) => !state.live[k]);
  test.skip(missing.length > 0, `Thiếu seed ${missing.join(', ')} (QA_AF100_*) — tạo qua AF200 trước khi chạy`);
};
const needCategory = (key) => {
  needApi();
  test.skip(!state.categories.some((c) => c.name === seedCategories[key]), `Thiếu category seed ${seedCategories[key]}`);
};
const needIcon = () => test.skip(!d.hasAf100Icon(), d.roleBlockedReason.icon);
const needPages = (minPages) => {
  needApi();
  test.skip(d.pageCount(state.baseTotal) < minPages, `Cần tối thiểu ${minPages} trang (≥ ${(minPages - 1) * d.pageSize + 1} gift), hiện có ${state.baseTotal} gift`);
};
const rolesAvailable = (role) => (role === 'monitor' ? af100Env.monitorEmail : af100Env.managerEmail);

/** Tạo gift riêng cho test (tên duy nhất) và đăng ký dọn dẹp. */
const makeGift = async (overrides = {}) => {
  needApi();
  needIcon();
  const name = overrides.name ?? d.uniqueGiftName('Del');
  const response = await api.createGift({ ...overrides, name });
  test.skip(response.status() >= STATUS.BAD_REQUEST, `Không tạo được gift test (HTTP ${response.status()}) — kiểm tra payload POST /gift/`);
  const body = await safeJson(response);
  tracker.trackGift(body.id, name);
  return { id: body.id, name };
};

const makeCategory = async (name = d.uniqueCategoryName()) => {
  needApi();
  const response = await api.createCategory(name);
  test.skip(response.status() >= STATUS.BAD_REQUEST, `Không tạo được category test (HTTP ${response.status()})`);
  const body = await safeJson(response);
  tracker.trackCategory(body.id, name);
  return { id: body.id, name };
};

const open = async (gift) => {
  await gift.gotoAndWaitList();
  await expect(gift.loading).toBeHidden();
};

const settle = async (gift) => {
  await expect(gift.loading).toBeHidden();
  await gift.page.waitForTimeout(d.delays.settle);
};

const names = (gift) => gift.rowTexts('name');
const expectNamesInclude = async (gift, keys) => {
  const rows = await names(gift);
  for (const k of keys) expect(rows.some((t) => t.includes(seedGifts[k].name))).toBe(true);
};
const expectNamesExclude = async (gift, keys) => {
  const rows = await names(gift);
  for (const k of keys) expect(rows.some((t) => t.includes(seedGifts[k].name))).toBe(false);
};
const priceNumber = (text) => Number(text.replace(/,/g, ''));
const isSortedNumbers = (values, order) => values.every((v, i) => i === 0 || (order === 'asc' ? values[i - 1] <= v : values[i - 1] >= v));

/** Gắn bộ đếm request GET danh sách (để kiểm tra double click / tham số gọi API). */
const trackRequests = (page, pattern, method = 'GET') => {
  const calls = [];
  page.on('request', (req) => { if (pattern.test(req.url()) && req.method() === method) calls.push(req.url()); });
  return calls;
};

const slowDown = (page, pattern, method = 'GET') => page.route(pattern, async (route) => {
  if (route.request().method() !== method) return route.fallback();
  await wait(d.delays.slow);
  return route.continue();
});

const mockStatus = (page, pattern, status, { method = 'GET', skipFirst = 0 } = {}) => {
  let calls = 0;
  return page.route(pattern, (route) => {
    if (route.request().method() !== method) return route.fallback();
    calls += 1;
    if (calls <= skipFirst) return route.continue();
    return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ detail: String(status) }) });
  });
};

const queryOf = (url) => new URL(url).searchParams;
const expectSignIn = async (page) => expect(page).toHaveURL(routes.signInPattern, { timeout: timeouts.pageLoad });
const expectToast = async (gift, text) => expect(gift.getToast(text)).toBeVisible();

// ===========================================================================
// I. COMMON & NAVIGATION
// ===========================================================================
test.describe('AF100 - I. Common & Navigation', () => {
  test(T('AF100-1'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await expect(gift.getMenu(labels.menuParent)).toBeVisible();
    await expect(gift.getMenu(labels.menuGift)).toBeVisible();
  });

  test(T('AF100-2'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.getMenu(labels.menuGift).click();
    const list = gift.getMenu(labels.menuList);
    const register = gift.getMenu(labels.menuRegister);
    await expect(list).toBeVisible();
    await expect(register).toBeVisible();
    expect((await list.boundingBox()).y).toBeLessThan((await register.boundingBox()).y);
  });

  test(T('AF100-3'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.getMenu(labels.menuGift).click();
    await gift.getMenu(labels.menuList).click();
    await expect(gift.page).toHaveURL(new RegExp(routes.list.replace(/\/$/, '')));
    await expect(gift.getActiveMenu(labels.menuList)).toBeVisible();
  });

  test(T('AF100-4'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.getMenu(labels.menuGift).click();
    await gift.getMenu(labels.menuRegister).click();
    await expect(gift.page).toHaveURL(routes.registerPattern);
  });

  test(T('AF100-5'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await expect(gift.page).toHaveTitle(labels.tabTitle);
  });

  test(T('AF100-6'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    const text = (await gift.breadcrumb.innerText()).replace(/\s+/g, '');
    expect(text).toContain(labels.breadcrumbText);
  });

  test(T('AF100-7'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.breadcrumb.getByText(labels.breadcrumbHome, { exact: true }).click();
    await expect(gift.page).toHaveURL(routes.homePattern);
  });

  test(T('AF100-8'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    const url = gift.page.url();
    await expect(gift.breadcrumb.getByRole('link', { name: labels.menuGift })).toHaveCount(0);
    await gift.breadcrumb.getByText(labels.menuGift, { exact: true }).click();
    expect(gift.page.url()).toBe(url);
  });

  test(T('AF100-9'), async ({ gift }) => {
    needAdmin();
    const listCalls = trackRequests(gift.page, apiPatterns.giftList);
    const categoryCalls = trackRequests(gift.page, apiPatterns.giftCategory);
    await open(gift);
    expect(listCalls.length).toBeGreaterThan(0);
    expect(queryOf(listCalls[0]).get('sort_field')).toBe('id');
    expect(categoryCalls.length).toBeGreaterThan(0);
  });

  test(T('AF100-10'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    const ids = (await gift.rowTexts('id')).map(Number);
    expect(ids.length).toBeGreaterThan(0);
    expect(isSortedNumbers(ids, 'asc')).toBe(true);
  });

  test(T('AF100-11'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await expect(gift.keywordInput).toHaveValue('');
    await expect(gift.keywordInput).toHaveAttribute('placeholder', placeholders.keyword);
  });

  test(T('AF100-12'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    for (const key of Object.keys(pulldowns)) await expect(gift.getPulldown(key)).toContainText(pulldowns[key].defaultLabel);
  });

  test(T('AF100-13'), async ({ gift }) => {
    needAdmin();
    const response = await gift.gotoAndWaitList();
    const body = await response.json();
    await settle(gift);
    expect(await gift.rows.count()).toBeLessThanOrEqual(d.pageSize);
    if (body.total_count > d.pageSize) expect(await gift.lastPageNumber()).toBe(d.pageCount(body.total_count));
  });

  test(T('AF100-14'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.searchWith({ keyword: seedGifts.G1.name });
    await open(gift);
    await expect(gift.keywordInput).toHaveValue('');
  });

  test(T('AF100-15'), async ({ browser, baseURL, httpCredentials }) => {
    const context = await browser.newContext({ baseURL, httpCredentials });
    const page = await context.newPage();
    await page.goto(routes.list);
    await expectSignIn(page);
    await expect(new AF100Page(page).rows).toHaveCount(0);
    await context.close();
  });

  test(T('AF100-16'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.dropSession();
    await gift.searchButton.click();
    await expectToast(gift, messages.unauthorized);
    await expectSignIn(gift.page);
  });

  test(T('AF100-17'), async ({ gift }) => {
    needSeed('G1');
    await open(gift);
    await gift.searchWith({ keyword: seedGifts.G1.name, category: seedCategories.A });
    await gift.page.reload();
    await settle(gift);
    await expect(gift.keywordInput).toHaveValue('');
    await expect(gift.getPulldown('category')).toContainText(pulldowns.category.defaultLabel);
  });

  test(T('AF100-18'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.registerButton.click();
    await expect(gift.page).toHaveURL(routes.registerPattern);
    await gift.page.goBack();
    await settle(gift);
    await expect(gift.keywordInput).toHaveValue('');
    expect(await gift.rows.count()).toBeGreaterThan(0);
  });

  test(T('AF100-19'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.getRowIcon(gift.rows.first(), 'edit').click();
    await gift.page.goBack();
    await settle(gift);
    await expect(gift.keywordInput).toHaveValue('');
    expect(await gift.rows.count()).toBeGreaterThan(0);
  });

  for (const role of ['manager', 'monitor']) {
    const id = role === 'manager' ? 'AF100-20' : 'AF100-21';
    test(T(id), async ({ browser }) => {
      needAdmin();
      test.skip(!rolesAvailable(role), d.roleBlockedReason[role]);
      const creds = role === 'manager' ? [af100Env.managerEmail, af100Env.managerPassword] : [af100Env.monitorEmail, af100Env.monitorPassword];
      const { context, page } = await loginInto(browser, ...creds);
      const list = new AF100Page(page);
      await open(list);
      expect(await list.rows.count()).toBeGreaterThan(0);
      await context.close();
    });
  }

  test(T('AF100-22'), async ({ browser }) => {
    needAdmin();
    test.skip(!af100Env.monitorEmail, d.roleBlockedReason.monitor);
    const { context, page } = await loginInto(browser, af100Env.monitorEmail, af100Env.monitorPassword);
    const list = new AF100Page(page);
    await open(list);
    // Q2 (giả định tạm): 監視員 vẫn thấy các nút thao tác
    await expect(list.registerButton).toBeVisible();
    await expect(list.getRowIcon(list.rows.first(), 'edit')).toBeVisible();
    await expect(list.getRowIcon(list.rows.first(), 'delete')).toBeVisible();
    await context.close();
  });
});

// ===========================================================================
// II. MAIN CONTROLS — ô search & keyword
// ===========================================================================
test.describe('AF100 - II. Keyword search', () => {
  test(T('AF100-26'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await expect(gift.keywordInput).toHaveAttribute('placeholder', placeholders.keyword);
  });

  test(T('AF100-27'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await expect(gift.keywordInput).toHaveValue('');
    await expect(gift.clearIcon).toBeHidden();
  });

  test(T('AF100-28'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.fillKeyword(d.stamp());
    await expect(gift.clearIcon.first()).toBeVisible();
  });

  test(T('AF100-29'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.fillKeyword(d.stamp());
    await gift.clearIcon.first().click();
    await expect(gift.keywordInput).toHaveValue('');
    await expect(gift.clearIcon).toBeHidden();
  });

  for (const c of d.keywordCases) {
    test(T(c.id), async ({ gift }) => {
      needSeed(...(c.names ?? []), ...(c.absent ?? []));
      let dialogSeen = false;
      gift.page.on('dialog', async (dialog) => { dialogSeen = true; await dialog.dismiss(); });
      await open(gift);
      await gift.searchWith({ keyword: c.keyword({ seeds: state.live }) });
      await settle(gift);
      if (c.empty) await expect(gift.emptyState).toBeVisible();
      if (c.names) await expectNamesInclude(gift, c.names);
      if (c.absent) await expectNamesExclude(gift, c.absent);
      if (c.noError) await expect(gift.getToast(messages.serverError)).toBeHidden();
      if (c.noDialog) expect(dialogSeen).toBe(false);
      if (c.onlyContains) for (const n of await names(gift)) expect(n).toContain(c.onlyContains);
    });
  }

  test(T('AF100-36'), async ({ gift }) => {
    needSeed('G1');
    await open(gift);
    const digit = String(state.live.G1.id).slice(0, 1);
    await gift.searchWith({ keyword: digit });
    await settle(gift);
    const ids = await gift.rowTexts('id');
    const rowNames = await gift.rowTexts('name');
    const prices = await gift.rowTexts('price');
    ids.forEach((idText, i) => {
      const matched = idText === digit || priceNumber(prices[i]) === Number(digit) || rowNames[i].toLowerCase().includes(digit);
      expect(matched).toBe(true); // ID không khớp partial: chỉ khớp theo giá/tên
    });
  });

  test(T('AF100-48'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    const before = await names(gift);
    await gift.searchWith({ keyword: '   ' });
    await settle(gift);
    expect(await names(gift)).toEqual(before);
  });

  test(T('AF100-55'), async ({ gift }) => {
    needSeed('G1');
    await open(gift);
    await gift.keywordInput.focus();
    await gift.page.keyboard.insertText(seedGifts.G1.name);
    await expect(gift.keywordInput).toHaveValue(seedGifts.G1.name);
    await gift.search();
    await settle(gift);
    await expectNamesInclude(gift, ['G1']);
  });

  test(T('AF100-56'), async ({ gift }) => {
    needSeed('G1');
    await open(gift);
    await gift.fillKeyword(seedGifts.G1.name);
    await Promise.all([gift.waitListResponse(), gift.keywordInput.press('Enter')]);
    await settle(gift);
    await expectNamesInclude(gift, ['G1']);
  });

  test(T('AF100-57'), async ({ gift }) => {
    needCategory('A');
    await open(gift);
    await gift.selectPulldown('category', seedCategories.A);
    await Promise.all([gift.waitListResponse(), gift.keywordInput.press('Enter')]);
    await settle(gift);
    for (const text of await gift.rowTexts('category')) expect(text).toBe(seedCategories.A);
  });
});

// ===========================================================================
// Pulldown category / status / animation
// ===========================================================================
test.describe('AF100 - II. Pulldowns', () => {
  for (const c of d.defaultLabelCases) {
    const id = { category: 'AF100-60', status: 'AF100-76', animation: 'AF100-85' }[c.pulldown];
    test(T(id), async ({ gift }) => {
      needAdmin();
      await open(gift);
      await expect(gift.getPulldown(c.pulldown)).toContainText(pulldowns[c.pulldown].defaultLabel);
      await expect(gift.getPulldown(c.pulldown).locator(d.selectors.arrowIcon).first()).toBeVisible();
    });
  }

  test(T('AF100-61'), async ({ gift }) => {
    needApi();
    await open(gift);
    await gift.openPulldown('category');
    const options = await gift.optionTexts();
    expect(options[0]).toBe(pulldowns.category.defaultLabel);
    expect(options.slice(1)).toEqual(state.categories.map((c) => c.name));
  });

  test(T('AF100-62'), async ({ gift }) => {
    needApi();
    await open(gift);
    await gift.openPulldown('category');
    expect((await gift.optionTexts()).length - 1).toBe(state.categories.length);
  });

  for (const c of d.pulldownSelectCases) {
    test(T(c.id), async ({ gift }) => {
      needAdmin();
      if (c.pulldown === 'category') needCategory(c.select() === seedCategories.B ? 'B' : 'A');
      await open(gift);
      if (c.pre) await gift.selectPulldown(c.pulldown, c.pre());
      await gift.selectPulldown(c.pulldown, c.select());
      await expect(gift.getPulldown(c.pulldown)).toContainText(c.select());
      await expect(gift.getOption(c.select()).first()).toBeHidden();
    });
  }

  for (const c of d.outsideClickCases) {
    test(T(c.id), async ({ gift }) => {
      needAdmin();
      await open(gift);
      const before = await gift.pulldownText(c.pulldown);
      await gift.openPulldown(c.pulldown);
      await expect(gift.page.locator(d.selectors.option).first()).toBeVisible();
      await gift.page.mouse.click(d.clickOutside.x, d.clickOutside.y);
      await expect(gift.page.locator(d.selectors.option).first()).toBeHidden();
      expect(await gift.pulldownText(c.pulldown)).toBe(before);
    });
  }

  test(T('AF100-67'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.openPulldown('status');
    await gift.getOption(statusLabels.true).click();
    await expect(gift.page.locator(d.selectors.option).first()).toBeHidden();
  });

  test(T('AF100-68'), async ({ gift }) => {
    needApi();
    const missing = Math.max(0, d.maxPulldownScrollCategories - state.categories.length);
    for (let i = 0; i < missing; i += 1) await makeCategory(d.uniqueCategoryName(`Scroll${i}`));
    await open(gift);
    await gift.openPulldown('category');
    const listbox = gift.page.locator(d.selectors.listbox).first();
    const scrollable = await listbox.evaluate((el) => el.scrollHeight > el.clientHeight);
    expect(scrollable).toBe(true);
  });

  test(T('AF100-71'), async ({ gift }) => {
    needCategory('A');
    await open(gift);
    const before = await names(gift);
    await gift.selectPulldown('category', seedCategories.A);
    await gift.page.waitForTimeout(d.delays.settle);
    expect(await names(gift)).toEqual(before);
  });

  test(T('AF100-73'), async ({ gift }) => {
    const category = await makeCategory(d.uniqueCategoryName('Empty'));
    await open(gift);
    await gift.searchWith({ category: category.name });
    await settle(gift);
    await expect(gift.emptyState).toBeVisible();
  });

  test(T('AF100-74'), async ({ gift }) => {
    const category = await makeCategory(d.uniqueCategoryName('New'));
    await open(gift);
    await gift.openPulldown('category');
    await expect(gift.getOption(category.name)).toBeVisible();
  });

  test(T('AF100-75'), async ({ gift }) => {
    const category = await makeCategory(d.uniqueCategoryName('Del'));
    expect((await api.removeCategory(category.id)).status()).toBeLessThan(STATUS.BAD_REQUEST);
    tracker.untrackCategory(category.id);
    await open(gift);
    await gift.openPulldown('category');
    await expect(gift.getOption(category.name)).toHaveCount(0);
  });

  test(T('AF100-77'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.openPulldown('status');
    expect(await gift.optionTexts()).toEqual(pulldowns.status.options);
  });

  test(T('AF100-86'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.openPulldown('animation');
    expect(await gift.optionTexts()).toEqual(pulldowns.animation.options);
  });
});

// ===========================================================================
// Search button & kết hợp điều kiện
// ===========================================================================
test.describe('AF100 - II. Search / filter', () => {
  for (const c of d.filterCases) {
    test(T(c.id), async ({ gift }) => {
      needSeed(...(c.names ?? []), ...(c.absent ?? []));
      if (c.category && Object.values(seedCategories).includes(c.category)) {
        test.skip(!state.categories.some((x) => x.name === c.category), `Thiếu category ${c.category}`);
      }
      await open(gift);
      await gift.searchWith({ keyword: c.keyword, category: c.category, status: c.status, animation: c.animation });
      await settle(gift);
      if (c.empty) await expect(gift.emptyState).toBeVisible();
      if (c.names) await expectNamesInclude(gift, c.names);
      if (c.absent) await expectNamesExclude(gift, c.absent);
      for (const [col, value] of Object.entries(c.rowCheck ?? {})) {
        for (const text of await gift.rowTexts(col)) expect(text).toBe(value);
      }
    });
  }

  test(T('AF100-84'), async ({ gift }) => {
    needSeed('G1', 'G2');
    await open(gift);
    await gift.searchWith({ keyword: seedPrefix.slice(0, -1), status: statusLabels.true });
    await gift.searchWith({ status: pulldowns.status.defaultLabel });
    await settle(gift);
    const statuses = new Set(await gift.rowTexts('status'));
    expect(statuses).toEqual(new Set([statusLabels.true, statusLabels.false]));
  });

  test(T('AF100-96'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await expect(gift.searchButton).toBeVisible();
    await expect(gift.searchButton).toBeEnabled();
  });

  test(T('AF100-97'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.search();
    await settle(gift);
    const ids = (await gift.rowTexts('id')).map(Number);
    expect(isSortedNumbers(ids, 'asc')).toBe(true);
    expect(await gift.rows.count()).toBeLessThanOrEqual(d.pageSize);
  });

  test(T('AF100-104'), async ({ gift }) => {
    needPages(2);
    await open(gift);
    await gift.search();
    await gift.clickPage(2);
    await gift.fillKeyword(seedPrefix.slice(0, -1));
    const response = await gift.search();
    expect([null, '1']).toContain(queryOf(response.url()).get('page'));
  });

  test(T('AF100-105'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.clickHeader(d.headerSpecs.find((h) => h.key === 'price').label);
    const response = await gift.search();
    const params = queryOf(response.url());
    expect([null, 'id']).toContain(params.get('sort_field'));
    expect([null, 'asc']).toContain(params.get('sort_order'));
  });

  test(T('AF100-106'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    const calls = trackRequests(gift.page, apiPatterns.giftList);
    await gift.fillKeyword(seedPrefix.slice(0, -1));
    await gift.searchButton.dblclick();
    await settle(gift);
    expect(calls).toHaveLength(1);
  });

  test(T('AF100-107'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await slowDown(gift.page, apiPatterns.giftList);
    await gift.searchButton.click();
    await expect(gift.loading).toBeVisible();
  });

  test(T('AF100-108'), async ({ gift }) => {
    needCategory('A');
    needCategory('B');
    await open(gift);
    await gift.searchWith({ category: seedCategories.A });
    await gift.searchWith({ category: seedCategories.B });
    await settle(gift);
    const cats = await gift.rowTexts('category');
    expect(cats.length).toBeGreaterThan(0);
    for (const text of cats) expect(text).toBe(seedCategories.B);
  });
});

// ===========================================================================
// クリア / 新規登録
// ===========================================================================
test.describe('AF100 - II. Clear & Register buttons', () => {
  test(T('AF100-109'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await expect(gift.clearButton).toBeVisible();
    await expect(gift.clearButton).toBeEnabled();
  });

  for (const c of d.clearCases) {
    test(T(c.id), async ({ gift }) => {
      needAdmin();
      if (c.control === 'category') needCategory('A');
      await open(gift);
      if (c.control === 'keyword') await gift.searchWith({ keyword: seedGifts.G1.name });
      else await gift.searchWith({ [c.control]: c.value() });
      await gift.clear();
      await settle(gift);
      if (c.control === 'keyword') {
        await expect(gift.keywordInput).toHaveValue('');
        await expect(gift.keywordInput).toHaveAttribute('placeholder', placeholders.keyword);
      } else {
        await expect(gift.getPulldown(c.control)).toContainText(c.restored);
      }
    });
  }

  test(T('AF100-114'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.searchWith({ keyword: seedGifts.G1.name });
    const response = await gift.clear();
    expect(response.status()).toBe(STATUS.OK);
    expect(queryOf(response.url()).get('keyword') ?? '').toBe('');
    expect((await response.json()).total_count).toBeGreaterThan(0);
    await settle(gift);
    expect(await gift.rows.count()).toBeGreaterThan(0);
  });

  test(T('AF100-115'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.clickHeader(d.headerSpecs.find((h) => h.key === 'price').label);
    const response = await gift.clear();
    const params = queryOf(response.url());
    expect([null, 'id']).toContain(params.get('sort_field'));
    expect([null, 'asc']).toContain(params.get('sort_order'));
  });

  test(T('AF100-116'), async ({ gift }) => {
    needPages(2);
    await open(gift);
    await gift.clickPage(2);
    const response = await gift.clear();
    expect([null, '1']).toContain(queryOf(response.url()).get('page'));
  });

  test(T('AF100-117'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    const before = await names(gift);
    await gift.clear();
    await settle(gift);
    await expect(gift.getToast(messages.serverError)).toBeHidden();
    expect(await names(gift)).toEqual(before);
  });

  test(T('AF100-118'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await expect(gift.registerButton).toBeVisible();
    await expect(gift.registerButton).toContainText(labels.register);
  });

  test(T('AF100-119'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.registerButton.click();
    await expect(gift.page).toHaveURL(routes.registerPattern);
  });
});

// ===========================================================================
// Bảng dữ liệu: header, thứ tự cột, sort, mapping
// ===========================================================================
test.describe('AF100 - II. Table headers & columns', () => {
  for (const h of d.headerSpecs) {
    test(T(h.id), async ({ gift }) => {
      needAdmin();
      await open(gift);
      const header = gift.getHeaderByKey(h.key);
      await expect(header).toContainText(h.label);
      expect(d.alignAccept[h.align]).toContain(await gift.cellStyle(header, 'textAlign'));
    });
  }

  test(T('AF100-130'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    const texts = (await gift.headerCells.allInnerTexts()).map((t) => t.trim());
    expect(texts.slice(0, d.headerOrder.length)).toEqual(d.headerOrder);
    expect(texts.length).toBeGreaterThanOrEqual(d.headerOrder.length); // cột thao tác Edit/Delete nằm cuối
  });

  test(T('AF100-131'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    for (const text of await gift.headerCells.allInnerTexts()) expect(text).not.toContain(d.purchaseColumnFragment);
  });

  for (const c of d.nonSortableColumns) {
    test(T(c.id), async ({ gift }) => {
      needAdmin();
      await open(gift);
      const before = await names(gift);
      const calls = trackRequests(gift.page, apiPatterns.giftList);
      await gift.getHeaderByKey(c.key).click();
      await gift.page.waitForTimeout(d.delays.settle);
      expect(await names(gift)).toEqual(before);
      expect(calls).toHaveLength(0);
      await expect(gift.getHeaderByKey(c.key).locator(d.selectors.sortIcon)).toHaveCount(0);
    });
  }
});

test.describe('AF100 - II. Cell mapping', () => {
  for (const c of d.cellCases) {
    test(T(c.id), async ({ gift }) => {
      needSeed(c.seed);
      await open(gift);
      await gift.searchWith({ keyword: seedGifts[c.seed].name });
      await settle(gift);
      const row = gift.getRowByText(seedGifts[c.seed].name);
      const text = (await gift.getTableCell(row, c.col).innerText()).trim();
      if (c.col === 'name') expect(text).toContain(c.expected(state.live[c.seed]));
      else expect(text).toBe(c.expected(state.live[c.seed]));
    });
  }

  test(T('AF100-135'), async ({ gift }) => {
    needSeed('G1');
    await open(gift);
    await gift.searchWith({ keyword: seedGifts.G1.name });
    await expect(gift.getTableCell(gift.getRowByText(seedGifts.G1.name), 'name').locator(d.selectors.rowImage).first()).toBeVisible();
  });

  test(T('AF100-136'), async ({ gift }) => {
    needSeed('G1');
    await open(gift);
    await gift.page.route(apiPatterns.image, (route) => route.fulfill({ status: 404 }));
    await gift.searchWith({ keyword: seedGifts.G1.name });
    await settle(gift);
    const image = gift.getTableCell(gift.getRowByText(seedGifts.G1.name), 'name').locator(d.selectors.rowImage).first();
    await expect(image).toBeVisible(); // ảnh placeholder mặc định (CMR33), layout không vỡ
    expect(await image.evaluate((el) => el.complete)).toBe(true);
  });

  test(T('AF100-139'), async ({ gift }) => {
    const own = await makeGift({ name: d.longGiftName() });
    await open(gift);
    await gift.searchWith({ keyword: own.name });
    const cell = gift.getTableCell(gift.getRowByText(own.name.slice(0, 30)), 'name');
    expect(await gift.cellStyle(cell.locator(d.selectors.anyChild).last(), 'textOverflow')).toBe('ellipsis');
    expect(await gift.cellStyle(cell.locator(d.selectors.anyChild).last(), 'whiteSpace')).toBe('nowrap');
  });

  test(T('AF100-140'), async ({ gift }) => {
    const own = await makeGift({ name: d.longGiftName() });
    await open(gift);
    await gift.searchWith({ keyword: own.name });
    const cell = gift.getTableCell(gift.getRowByText(own.name.slice(0, 30)), 'name');
    await cell.hover();
    const tooltip = gift.getTooltip();
    const title = await cell.locator(d.selectors.titled).first().getAttribute('title').catch(() => null);
    if (title) expect(title).toContain(own.name);
    else await expect(tooltip).toContainText(own.name);
  });

  test(T('AF100-151'), async ({ gift }) => {
    needSeed('G1');
    test.skip(!state.live.G1.creator, 'G1 không có creator');
    await open(gift);
    await gift.searchWith({ keyword: seedGifts.G1.name });
    const text = await gift.getTableCell(gift.getRowByText(seedGifts.G1.name), 'creator').innerText();
    expect(text.trim()).toBe(state.live.G1.creator.display_name);
  });

  test(T('AF100-153'), async ({ gift }) => {
    needSeed('G1');
    await open(gift);
    await gift.searchWith({ keyword: seedGifts.G1.name });
    const text = await gift.getTableCell(gift.getRowByText(seedGifts.G1.name), 'createdAt').innerText();
    expect(text.trim()).toMatch(d.dateFormatPattern);
  });

  test(T('AF100-154'), async ({ browser, baseURL, httpCredentials }) => {
    needSeed('G1');
    const context = await browser.newContext({ baseURL, httpCredentials, storageState: state.storage, timezoneId: d.foreignTimezone });
    const list = new AF100Page(await context.newPage());
    await open(list);
    await list.searchWith({ keyword: seedGifts.G1.name });
    const text = await list.getTableCell(list.getRowByText(seedGifts.G1.name), 'createdAt').innerText();
    expect(text.trim()).toBe(d.formatJst(state.live.G1.created_at));
    await context.close();
  });

  test(T('AF100-155'), async ({ gift }) => {
    needSeed('G1');
    const unedited = Object.entries(state.live).find(([, g]) => g.updated_at === null);
    test.skip(!unedited, 'Không có seed nào chưa từng sửa');
    const name = seedGifts[unedited[0]].name;
    await open(gift);
    await gift.searchWith({ keyword: name });
    const text = await gift.getTableCell(gift.getRowByText(name), 'updatedAt').innerText();
    expect(text.trim()).toBe(labels.noCategory);
  });

  test(T('AF100-156'), async ({ gift }) => {
    const own = await makeGift();
    const patch = await api.patchGift(own.id, { name: `${own.name}_e` });
    test.skip(patch.status() >= STATUS.BAD_REQUEST, `PATCH gift thất bại (HTTP ${patch.status()}) — kiểm tra payload AF300`);
    await open(gift);
    await gift.searchWith({ keyword: own.name });
    const text = await gift.getTableCell(gift.getRowByText(own.name), 'updatedAt').innerText();
    expect(text.trim()).toMatch(d.dateFormatPattern);
  });

  test(T('AF100-157'), async ({ gift }) => {
    needPages(2);
    await open(gift);
    expect(await gift.rows.count()).toBe(d.pageSize);
  });

  test(T('AF100-158'), async ({ gift }) => {
    needSeed('G1');
    const live = state.live.G1;
    await open(gift);
    await gift.searchWith({ keyword: seedGifts.G1.name });
    const row = gift.getRowByText(seedGifts.G1.name);
    const cell = async (key) => (await gift.getTableCell(row, key).innerText()).trim();
    expect(await cell('id')).toBe(String(live.id));
    expect(await cell('name')).toContain(live.name);
    expect(await cell('status')).toBe(statusLabels[live.status]);
    expect(await cell('category')).toBe(live.category?.name ?? labels.noCategory);
    expect(await cell('price')).toBe(d.formatPrice(live.price));
    expect(await cell('animation')).toBe(animationLabels[live.animation_type]);
    expect(await cell('creator')).toBe(live.creator?.display_name ?? labels.noCategory);
    expect(await cell('createdAt')).toBe(d.formatJst(live.created_at));
    expect(await cell('updatedAt')).toBe(live.updated_at ? d.formatJst(live.updated_at) : labels.noCategory);
  });
});

// ===========================================================================
// Sort theo 値段
// ===========================================================================
test.describe('AF100 - II. Sort by price', () => {
  const priceLabel = d.headerSpecs.find((h) => h.key === 'price').label;

  test(T('AF100-160'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    expect(isSortedNumbers((await gift.rowTexts('id')).map(Number), 'asc')).toBe(true);
    await expect(gift.getHeader(priceLabel).locator(d.selectors.sortIcon)).toHaveCount(0);
  });

  for (const c of d.sortCycle) {
    test(T(c.id), async ({ gift }) => {
      needAdmin();
      await open(gift);
      const response = await gift.clickHeader(priceLabel, c.clicks);
      const params = queryOf(response.url());
      expect(params.get('sort_field')).toBe('price');
      expect(params.get('sort_order')).toBe(c.order);
      await settle(gift);
      expect(isSortedNumbers((await gift.rowTexts('price')).map(priceNumber), c.order)).toBe(true);
    });
  }

  test(T('AF100-164'), async ({ gift }) => {
    needPages(2);
    await open(gift);
    await gift.clickHeader(priceLabel);
    await settle(gift);
    const page1 = (await gift.rowTexts('price')).map(priceNumber);
    await gift.clickPage(2);
    await settle(gift);
    const page2 = (await gift.rowTexts('price')).map(priceNumber);
    expect(page2[0]).toBeGreaterThanOrEqual(page1[page1.length - 1]);
  });

  test(T('AF100-165'), async ({ gift }) => {
    needSeed('G1', 'G2');
    await open(gift);
    await gift.searchWith({ keyword: String(seedGifts.G1.price) });
    await gift.clickHeader(priceLabel);
    await settle(gift);
    const ids = (await gift.rowTexts('id')).map(Number);
    const prices = (await gift.rowTexts('price')).map(priceNumber);
    const samePrice = ids.filter((_, i) => prices[i] === seedGifts.G1.price);
    expect(samePrice).toContain(state.live.G1.id);
    expect(isSortedNumbers(samePrice, 'asc')).toBe(true);
  });

  test(T('AF100-166'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.clickHeader(priceLabel);
    await expect(gift.getHeader(priceLabel).locator(d.selectors.sortIcon).first()).toBeVisible();
  });

  test(T('AF100-167'), async ({ gift }) => {
    needPages(2);
    await open(gift);
    await gift.clickHeader(priceLabel);
    const response = await gift.clickPage(2);
    const params = queryOf(response.url());
    expect(params.get('sort_field')).toBe('price');
    expect(params.get('sort_order')).toBe('asc');
    expect(params.get('page')).toBe('2');
  });

  test(T('AF100-168'), async ({ gift }) => {
    needCategory('A');
    await open(gift);
    await gift.searchWith({ category: seedCategories.A });
    await gift.clickHeader(priceLabel, 2);
    await settle(gift);
    for (const text of await gift.rowTexts('category')) expect(text).toBe(seedCategories.A);
    expect(isSortedNumbers((await gift.rowTexts('price')).map(priceNumber), 'desc')).toBe(true);
  });
});

// ===========================================================================
// Edit / Delete icons, pagination
// ===========================================================================
test.describe('AF100 - II. Edit icon & navigation', () => {
  test(T('AF100-169'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    const rows = await gift.rows.count();
    expect(rows).toBeGreaterThan(0);
    await expect(gift.rows.locator(d.selectors.iconEdit)).toHaveCount(rows);
  });

  test(T('AF100-170'), async ({ gift }) => {
    needSeed('G1');
    await open(gift);
    await gift.searchWith({ keyword: seedGifts.G1.name });
    await gift.getRowIcon(gift.getRowByText(seedGifts.G1.name), 'edit').click();
    await expect(gift.page).toHaveURL(routes.editPattern(state.live.G1.id));
  });

  test(T('AF100-171'), async ({ gift }) => {
    needSeed('G1');
    await open(gift);
    await gift.searchWith({ keyword: seedGifts.G1.name });
    await gift.getRowIcon(gift.getRowByText(seedGifts.G1.name), 'edit').click();
    await expect(gift.page).toHaveURL(routes.editPattern(state.live.G1.id));
    await expect.poll(() => gift.formValues()).toEqual(expect.arrayContaining([seedGifts.G1.name]));
    expect((await gift.formValues()).some((v) => priceNumber(v) === seedGifts.G1.price)).toBe(true);
  });
});

test.describe('AF100 - II. Pagination', () => {
  test(T('AF100-173'), async ({ gift }) => {
    needPages(2);
    await open(gift);
    await expect(gift.prevButton).toBeVisible();
    await expect(gift.nextButton).toBeVisible();
    await expect(gift.getPageButton(1)).toBeVisible();
    await expect(gift.getPageButton(1)).toHaveAttribute('aria-current', 'page');
  });

  test(T('AF100-174'), async ({ gift }) => {
    needPages(2);
    const response = await gift.gotoAndWaitList();
    const { total_count: total } = await response.json();
    await settle(gift);
    expect(await gift.lastPageNumber()).toBe(d.pageCount(total));
  });

  test(T('AF100-175'), async ({ gift }) => {
    needPages(2);
    await open(gift);
    expect(await gift.rows.count()).toBeLessThanOrEqual(d.pageSize);
    await expect(gift.pagination.locator(d.selectors.pulldownTrigger)).toHaveCount(0);
  });

  test(T('AF100-176'), async ({ gift }) => {
    needPages(2);
    await open(gift);
    const first = await names(gift);
    await gift.clickPage(2);
    await settle(gift);
    const second = await names(gift);
    expect(second).toHaveLength(d.pageSize);
    for (const n of second) expect(first).not.toContain(n);
    await expect(gift.getPageButton(2)).toHaveAttribute('aria-current', 'page');
  });

  test(T('AF100-177'), async ({ gift }) => {
    needPages(2);
    await open(gift);
    const first = await names(gift);
    await Promise.all([gift.waitListResponse(), gift.nextButton.click()]);
    await settle(gift);
    expect(await names(gift)).not.toEqual(first);
  });

  test(T('AF100-178'), async ({ gift }) => {
    needPages(3);
    await open(gift);
    await gift.clickPage(3);
    const [response] = await Promise.all([gift.waitListResponse(), gift.prevButton.click()]);
    expect(queryOf(response.url()).get('page')).toBe('2');
  });

  test(T('AF100-179'), async ({ gift }) => {
    needPages(2);
    await open(gift);
    const last = await gift.lastPageNumber();
    await gift.clickPage(last);
    await settle(gift);
    const expectedRows = state.baseTotal % d.pageSize || d.pageSize;
    expect(await gift.rows.count()).toBe(expectedRows);
    await expect(gift.getPageButton(last)).toHaveAttribute('aria-current', 'page');
  });

  test(T('AF100-180'), async ({ gift }) => {
    needPages(2);
    await open(gift);
    await expect(gift.prevButton).toBeDisabled();
  });

  test(T('AF100-181'), async ({ gift }) => {
    needPages(2);
    await open(gift);
    await gift.clickPage(await gift.lastPageNumber());
    await settle(gift);
    await expect(gift.nextButton).toBeDisabled();
  });

  test(T('AF100-182'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.searchWith({ keyword: d.nonexistentKeyword() });
    await settle(gift);
    await expect(gift.emptyState).toBeVisible();
    await expect(gift.pagination).toBeHidden();
  });

  test(T('AF100-183'), async ({ gift }) => {
    needCategory('P10');
    await open(gift);
    await gift.searchWith({ category: seedCategories.P10 });
    await settle(gift);
    expect(await gift.rows.count()).toBe(d.pageSize);
    if (await gift.pagination.isVisible()) {
      await expect(gift.prevButton).toBeDisabled();
      await expect(gift.nextButton).toBeDisabled();
    }
  });

  test(T('AF100-184'), async ({ gift }) => {
    needCategory('P11');
    await open(gift);
    await gift.searchWith({ category: seedCategories.P11 });
    await settle(gift);
    expect(await gift.rows.count()).toBe(d.pageSize);
    await gift.clickPage(2);
    await settle(gift);
    expect(await gift.rows.count()).toBe(1);
  });

  test(T('AF100-185'), async ({ gift }) => {
    needCategory('P11');
    await open(gift);
    await gift.searchWith({ category: seedCategories.P11 });
    await gift.clickPage(2);
    await settle(gift);
    for (const text of await gift.rowTexts('category')) expect(text).toBe(seedCategories.P11);
  });

  test(T('AF100-186'), async ({ gift }) => {
    needPages(d.paginationTail.minPagesForEllipsis);
    await open(gift);
    await expect(gift.ellipsis).toBeVisible();
  });

  test(T('AF100-187'), async ({ gift }) => {
    needPages(d.paginationTail.minPagesForEllipsis);
    await open(gift);
    await gift.ellipsis.click();
    await gift.pageJumpInput.fill(String(d.paginationTail.jumpPage));
    const [response] = await Promise.all([gift.waitListResponse(), gift.pageJumpInput.press('Enter')]);
    expect(queryOf(response.url()).get('page')).toBe(String(d.paginationTail.jumpPage));
  });

  test(T('AF100-188'), async ({ gift }) => {
    needPages(d.paginationTail.minPagesForEllipsis);
    await open(gift);
    await gift.ellipsis.click();
    await gift.pageJumpInput.pressSequentially(d.lettersOnly());
    await expect(gift.pageJumpInput).toHaveValue('');
  });

  test(T('AF100-189'), async ({ gift }) => {
    needAdmin();
    await gift.page.goto(`${routes.list}?${d.invalidPageUrlQuery}`);
    await settle(gift);
    await expect(gift.getToast(messages.serverError)).toBeHidden();
    expect(await gift.rows.count()).toBeGreaterThan(0);
    expect(await gift.rows.count()).toBeLessThanOrEqual(d.pageSize);
  });

  test(T('AF100-190'), async ({ gift }) => {
    needPages(2);
    await open(gift);
    await slowDown(gift.page, apiPatterns.giftList);
    await gift.getPageButton(2).click();
    await expect(gift.loading).toBeVisible();
  });
});

// ===========================================================================
// Empty / loading / lỗi
// ===========================================================================
test.describe('AF100 - II. Empty state, loading & error handling', () => {
  test(T('AF100-191'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.searchWith({ keyword: d.nonexistentKeyword() });
    await settle(gift);
    await expect(gift.emptyState).toBeVisible();
  });

  test(T('AF100-193'), async ({ gift }) => {
    needAdmin();
    await slowDown(gift.page, apiPatterns.giftList);
    await gift.goto();
    await expect(gift.loading).toBeVisible();
    await expect(gift.emptyState).toBeHidden();
  });

  for (const c of d.errorMockCases) {
    test(T(c.id), async ({ gift }) => {
      needAdmin();
      if (c.when === 'init') {
        await mockStatus(gift.page, apiPatterns.giftList, c.status);
        await gift.goto();
      } else {
        await open(gift);
        await mockStatus(gift.page, apiPatterns.giftList, c.status);
        await gift.searchButton.click();
      }
      await expectToast(gift, c.message);
      if (c.noEmpty) await expect(gift.emptyState).toBeHidden();
    });
  }

  test(T('AF100-196'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    await gift.page.context().setOffline(true);
    await gift.searchButton.click();
    await expectToast(gift, messages.network);
  });

  test(T('AF100-197'), async ({ gift }) => {
    needPages(2);
    await open(gift);
    const before = await names(gift);
    await mockStatus(gift.page, apiPatterns.giftList, STATUS.SERVER_ERROR);
    await gift.getPageButton(2).click();
    await expectToast(gift, messages.serverError);
    expect(await names(gift)).toEqual(before);
  });

  test(T('AF100-198'), async ({ gift }) => {
    needAdmin();
    await mockStatus(gift.page, apiPatterns.giftCategory, STATUS.SERVER_ERROR);
    await gift.goto();
    await expectToast(gift, messages.serverError);
    await settle(gift);
    expect(await gift.rows.count()).toBeGreaterThan(0);
  });
});

// ===========================================================================
// III. DELETE — popup xác nhận & luồng xóa (chỉ trên gift do suite tạo)
// ===========================================================================
test.describe('AF100 - III. Delete flow', () => {
  const openOwn = async (gift, overrides) => {
    const own = await makeGift(overrides);
    await open(gift);
    await gift.searchWith({ keyword: own.name });
    await settle(gift);
    return { own, row: gift.getRowByText(own.name) };
  };

  test(T('AF100-232'), async ({ gift }) => {
    needAdmin();
    await open(gift);
    const rows = await gift.rows.count();
    expect(rows).toBeGreaterThan(0);
    await expect(gift.rows.locator(d.selectors.iconDelete)).toHaveCount(rows);
  });

  test(T('AF100-233'), async ({ gift }) => {
    const { row } = await openOwn(gift);
    await gift.deleteRow(row);
    await expect(gift.dialog).toBeVisible();
    await expect(gift.dialog).toContainText(messages.confirm);
  });

  test(T('AF100-234'), async ({ gift }) => {
    const { row } = await openOwn(gift);
    await gift.deleteRow(row);
    await expect(gift.dialogConfirm).toBeVisible();
    await expect(gift.dialogCancel).toBeVisible();
  });

  test(T('AF100-235'), async ({ gift }) => {
    const { own, row } = await openOwn(gift);
    const calls = trackRequests(gift.page, apiPatterns.giftItem, 'DELETE');
    await gift.deleteRow(row);
    await gift.dialogCancel.click();
    await expect(gift.dialog).toBeHidden();
    await expect(gift.getRowByText(own.name)).toBeVisible();
    expect(calls).toHaveLength(0);
  });

  test(T('AF100-236'), async ({ gift }) => {
    const { own, row } = await openOwn(gift);
    await gift.deleteRow(row);
    await gift.dialogClose.first().click();
    await expect(gift.dialog).toBeHidden();
    await expect(gift.getRowByText(own.name)).toBeVisible();
  });

  test(T('AF100-237'), async ({ gift }) => {
    const { own, row } = await openOwn(gift);
    await gift.deleteRow(row);
    const response = await gift.confirmDelete();
    expect(response.request().method()).toBe('DELETE');
    expect(response.url()).toContain(`/${own.id}/`);
  });

  test(T('AF100-238'), async ({ gift }) => {
    const { row } = await openOwn(gift);
    await gift.deleteRow(row);
    await gift.confirmDelete();
    await expectToast(gift, messages.deleted);
  });

  test(T('AF100-239'), async ({ gift }) => {
    const { own, row } = await openOwn(gift);
    await gift.deleteRow(row);
    await gift.confirmDelete();
    await settle(gift);
    await expect(gift.getRowByText(own.name)).toHaveCount(0);
  });

  /** Chuẩn bị trang cuối chỉ có 1 dòng bằng cách tạo thêm gift riêng. */
  const ensureSingleRowLastPage = async () => {
    needApi();
    const total = (await api.total()) ?? 0;
    const need = (d.pageSize + 1 - (total % d.pageSize)) % d.pageSize;
    const ids = [];
    for (let i = 0; i < need; i += 1) ids.push((await makeGift()).id);
    return { total: total + need, ids };
  };

  test(T('AF100-240'), async ({ gift }) => {
    const { total, ids } = await ensureSingleRowLastPage();
    await open(gift);
    const lastBefore = await gift.lastPageNumber();
    expect(lastBefore).toBe(d.pageCount(total));
    await gift.clickPage(lastBefore);
    await settle(gift);
    expect(await gift.rows.count()).toBe(1);
    await gift.deleteRow(gift.rows.first());
    await gift.confirmDelete();
    await settle(gift);
    expect(await api.total()).toBe(total - 1);
    expect(ids.length).toBeGreaterThanOrEqual(0);
    await open(gift);
    expect(await gift.lastPageNumber()).toBe(lastBefore - 1);
  });

  test(T('AF100-241'), async ({ gift }) => {
    const { total } = await ensureSingleRowLastPage();
    await open(gift);
    const last = d.pageCount(total);
    await gift.clickPage(last);
    await settle(gift);
    await gift.deleteRow(gift.rows.first());
    await gift.confirmDelete();
    await settle(gift);
    expect(await gift.rows.count()).toBeGreaterThan(0);
    await expect(gift.getPageButton(last - 1)).toHaveAttribute('aria-current', 'page');
  });

  test(T('AF100-242'), async ({ gift }) => {
    const { own, row } = await openOwn(gift);
    await gift.deleteRow(row);
    await gift.confirmDelete();
    await settle(gift);
    await expect(gift.keywordInput).toHaveValue(own.name);
    await expect(gift.getRowByText(own.name)).toHaveCount(0);
  });

  test(T('AF100-243'), async ({ gift }) => {
    const { row } = await openOwn(gift);
    await gift.deleteRow(row);
    const calls = trackRequests(gift.page, apiPatterns.giftItem, 'DELETE');
    await gift.dialogConfirm.dblclick();
    await settle(gift);
    expect(calls).toHaveLength(1);
  });

  for (const c of d.deleteOutcomeCases) {
    test(T(c.id), async ({ gift }) => {
      const { own, row } = await openOwn(gift, c.overrides);
      await gift.deleteRow(row);
      await gift.confirmDelete();
      await expectToast(gift, messages.deleted);
      await settle(gift);
      await expect(gift.getRowByText(own.name)).toHaveCount(0);
    });
  }

  test(T('AF100-246'), async ({ gift }) => {
    const { own, row } = await openOwn(gift);
    await gift.deleteRow(row);
    await gift.confirmDelete();
    await settle(gift);
    await gift.searchWith({ keyword: String(own.id) });
    await settle(gift);
    await expect(gift.emptyState).toBeVisible();
  });

  test(T('AF100-247'), async ({ gift }) => {
    const { own, row } = await openOwn(gift);
    await mockStatus(gift.page, apiPatterns.giftItem, STATUS.SERVER_ERROR, { method: 'DELETE' });
    await gift.deleteRow(row);
    await gift.confirmDelete();
    await expectToast(gift, messages.deleteFailed);
    await settle(gift);
    await expect(gift.getRowByText(own.name)).toBeVisible();
  });

  test(T('AF100-248'), async ({ gift, browser, baseURL, httpCredentials }) => {
    const { own, row } = await openOwn(gift);
    const context2 = await browser.newContext({ baseURL, httpCredentials, storageState: state.storage });
    const second = new AF100Page(await context2.newPage());
    await open(second);
    await second.searchWith({ keyword: own.name });
    await settle(second);
    const secondRow = second.getRowByText(own.name);
    await gift.deleteRow(row);
    await gift.confirmDelete();
    await second.deleteRow(secondRow);
    await second.confirmDelete();
    await expectToast(second, messages.deleteFailed);
    await settle(second);
    await expect(second.getRowByText(own.name)).toHaveCount(0);
    await context2.close();
  });

  test(T('AF100-249'), async ({ gift }) => {
    const { row } = await openOwn(gift);
    await gift.deleteRow(row);
    await gift.page.context().setOffline(true);
    await gift.dialogConfirm.click();
    await expectToast(gift, messages.network);
  });

  test(T('AF100-250'), async ({ gift }) => {
    const { row } = await openOwn(gift);
    await gift.deleteRow(row);
    await gift.dropSession();
    await gift.dialogConfirm.click();
    await expectToast(gift, messages.unauthorized);
    await expectSignIn(gift.page);
  });

  test(T('AF100-251'), async ({ browser }) => {
    needApi();
    test.skip(!af100Env.monitorEmail, d.roleBlockedReason.monitor);
    const own = await makeGift();
    const { context, page } = await loginInto(browser, af100Env.monitorEmail, af100Env.monitorPassword);
    const list = new AF100Page(page);
    await open(list);
    await list.searchWith({ keyword: own.name });
    await list.deleteRow(list.getRowByText(own.name));
    await list.dialogConfirm.click();
    await expectToast(list, messages.forbidden); // Q2: chỉ đúng nếu role 監視員 bị chặn xóa
    await context.close();
  });
});

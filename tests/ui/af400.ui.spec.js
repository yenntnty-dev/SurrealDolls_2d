// AF400 - Gift Category Manage (UI). Traceability: testcase_ui/AF400_testcase.md (mỗi test gắn mã `[AF400-n]`).
// Ca Manual-Only (Visual / UX / 3rd-party / Complex DB) KHÔNG tự động hóa - xem automation/AF400_readme.md.
// Locator là suy luận từ nhãn tiếng Nhật (// [Pending Live Verification]); dữ liệu tự tạo qua API admin và được dọn sau mỗi test.
import { test as base, expect } from '@playwright/test';
import { AF400Page, GiftCategoryPulldownProbe, GiftListCategoryProbe } from '../../src/pages/AF400Page.js';
import { AA000Page } from '../../src/pages/AA000Page.js';
import { AF400API, AF400Db, createCategoryApiContext, loginForToken } from '../../src/api/AF400API.js';
import { AF200API } from '../../src/api/AF200API.js';
import { aa000Data } from '../../src/test-data/aa000Data.js';
import {
  af400Data, af400Env, factories, hasAf400DbConfig, hasAgencyAccount, hasViewerAccount,
  GIFT_LIFECYCLE_PREFIX, lifecycleGiftName, listErrorCases, messages, nameValidationCases, nameRules, staleCases, writeErrorCases, dismissActions,
} from '../../src/test-data/af400Data.js';
import { env, hasAdminCredentials } from '../../src/config/env.js';
import { timeouts } from '../../src/test-data/commonData.js';
import { shortId } from '../../src/utils/helpers.js';
import { files } from '../../src/test-data/af200Data.js';
import { makePayloadFactory } from '../../src/test-data/apiAf200Data.js';
import { STATUS, HTTP_METHODS } from '../../src/utils/constants.js';

const { routes, labels, selectors, columns, delays, styles, pagination, nextPageParam } = af400Data;
const SERVER_ERROR = STATUS.SERVER_ERROR;
const waitUi = af400Data.timeouts;

// ---------------------------------------------------------------------------
// Fixture phiên đăng nhập (đăng nhập UI qua AA000Page 1 lần / vai trò, dùng lại storageState)
// ---------------------------------------------------------------------------
const contextOptions = () => ({
  baseURL: env.baseUrl,
  httpCredentials: env.basicAuthUser ? { username: env.basicAuthUser, password: env.basicAuthPass } : undefined,
});

const sessions = new Map();
const getSession = (browser, role, { identifier, password, signInPath }) => {
  if (!sessions.has(role)) {
    sessions.set(role, (async () => {
      const context = await browser.newContext(contextOptions());
      const page = await context.newPage();
      const login = new AA000Page(page);
      if (signInPath) await page.goto(signInPath); else await login.goto();
      await login.login(identifier, password);
      await expect(page).not.toHaveURL(aa000Data.routes.signInPattern, { timeout: timeouts.pageLoad });
      const state = await context.storageState();
      await context.close();
      return state;
    })());
  }
  return sessions.get(role);
};

const sessionPage = (role, credentials, available, reason) => async ({ browser }, use) => {
  base.skip(!available(), reason);
  const context = await browser.newContext({ ...contextOptions(), storageState: await getSession(browser, role, credentials()) });
  await context.route(routes.imageResource, (route) => route.abort()); // Rule 05 - 5.1: chặn tài nguyên nặng
  const page = await context.newPage();
  await use(page);
  await context.close();
};

const test = base.extend({
  adminPage: sessionPage(
    'admin',
    () => ({ identifier: env.adminEmail, password: env.adminPassword }),
    hasAdminCredentials,
    'Thiếu ADMIN_EMAIL / ADMIN_PASSWORD trong .env',
  ),
  viewerPage: sessionPage(
    'viewer',
    () => ({ identifier: af400Env.viewerEmail, password: af400Env.viewerPassword }),
    () => hasAdminCredentials() && hasViewerAccount(),
    'Thiếu AF400_VIEWER_EMAIL / AF400_VIEWER_PASSWORD (role 監視員)',
  ),
  agencyPage: sessionPage(
    'agency',
    () => ({ identifier: af400Env.agencyEmail, password: af400Env.agencyPassword, signInPath: af400Env.agencySignInPath }),
    () => hasAdminCredentials() && hasAgencyAccount(),
    'Thiếu AF400_AGENCY_EMAIL / AF400_AGENCY_PASSWORD / AF400_AGENCY_LOGIN_PATH',
  ),
});

test.describe.configure({ mode: 'serial' }); // Dev dùng chung: chạy tuần tự để thứ tự/ số lượng category ổn định

// ---------------------------------------------------------------------------
// Dữ liệu: VÒNG ĐỜI KHÉP KÍN - mỗi test tự tạo bản ghi (tên tiền tố `QA_`) qua API admin, thao tác trên đúng bản ghi đó,
// rồi xóa NGAY trong afterEach (idempotent). afterAll là lưới an toàn; beforeAll quét rác `QA_` của lần chạy bị ngắt.
// Không bao giờ ghi/xóa lên dữ liệu gốc (protectedIds = mọi category có sẵn trước khi suite chạy).
// ---------------------------------------------------------------------------
let apiContext;
let api;
let giftApi;
let protectedIds = new Set();
const tracked = new Set();
const trackedGifts = new Set();
const trackedCategoryIds = new Set();

const sweepGiftOrphans = async () => {
  for (const item of await giftApi.listGiftItems(GIFT_LIFECYCLE_PREFIX)) {
    if (item.name?.startsWith(GIFT_LIFECYCLE_PREFIX)) await giftApi.deleteGiftByName(item.name).catch(() => false);
  }
};

/** Xóa mọi thứ test vừa tạo: gift trước (gỡ ràng buộc category), rồi category theo id / theo tên. Idempotent. */
const cleanupCreated = async () => {
  if (giftApi) for (const name of trackedGifts) await giftApi.deleteGiftByName(name).catch(() => false);
  trackedGifts.clear();
  if (!api) return;
  await api.removeByIds([...trackedCategoryIds], { protectedIds });
  trackedCategoryIds.clear();
  if (tracked.size > 0) await api.removeByNames([...tracked], { protectedIds });
  tracked.clear();
};

test.beforeAll(async () => {
  if (!hasAdminCredentials()) return;
  apiContext = await createCategoryApiContext();
  const token = await loginForToken(env.adminEmail, env.adminPassword);
  if (!token) return;
  api = new AF400API(apiContext, token);
  giftApi = await AF200API.create(token);
  await sweepGiftOrphans().catch(() => undefined); // rác gift QA_F4... của lần chạy trước (xóa trước để category của nó hết gift)
  protectedIds = await api.sweepOrphans(); // rác category QA_ (gift_count = 0) của lần chạy trước
});

test.afterAll(async () => {
  await cleanupCreated().catch(() => undefined); // lưới an toàn
  await giftApi?.dispose();
  await apiContext?.dispose();
});

test.afterEach(async () => {
  await cleanupCreated();
});

const track = (name) => {
  [name, name.trim(), name.replace(/\s+/g, ' ').trim()].forEach((variant) => tracked.add(variant));
};
const needApi = () => test.skip(!api, 'Thiếu tài khoản Admin hợp lệ để tạo dữ liệu qua API');
const needDb = () => test.skip(!hasAf400DbConfig(), 'Thiếu cấu hình DB read-only (DB_HOST/DB_PORT/DB_NAME/DB_USER)');
const needPath = (value, name) => test.skip(!value, `Thiếu biến môi trường ${name} (đường dẫn màn liên quan)`);

/** Tạo `count` category (tên sinh động) qua API admin; trả về mảng tên theo thứ tự tạo. */
const seed = async (count) => {
  needApi();
  const names = [];
  for (let index = 0; index < count; index += 1) {
    const name = factories.base(String.fromCharCode('A'.charCodeAt(0) + index));
    track(name);
    expect((await api.create({ name })).status()).toBe(STATUS.OK);
    names.push(name);
  }
  return names;
};

/** Bổ sung category (qua API) để tổng số >= target (cho ca infinite scroll). */
const ensureTotal = async (target) => {
  needApi();
  const { data } = await api.fetchAll();
  for (let index = data.length; index < target; index += 1) {
    const name = factories.base(`P${index}`);
    track(name);
    await api.create({ name });
  }
};

// ---------------------------------------------------------------------------
// Helper theo dõi / giả lập network (route + request listener)
// ---------------------------------------------------------------------------
const collectRequests = (page, pattern, method) => {
  const calls = [];
  page.on('request', (request) => {
    if (pattern.test(request.url()) && (!method || request.method() === method)) calls.push(request);
  });
  return calls;
};

const mockResponse = (page, pattern, method, status, body = { detail: shortId(8) }) =>
  page.route(pattern, (route) => (route.request().method() === method
    ? route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    : route.continue()));

const mockAbort = (page, pattern, method) =>
  page.route(pattern, (route) => (route.request().method() === method ? route.abort('failed') : route.continue()));

const delayResponse = (page, pattern, method, matcher = () => true) =>
  page.route(pattern, async (route) => {
    if (route.request().method() === method && matcher(route.request())) {
      await new Promise((resolve) => { setTimeout(resolve, delays.slowApi); });
    }
    await route.continue();
  });

const isNextPage = (request) => new URL(request.url()).searchParams.get(nextPageParam.name) === nextPageParam.value;

const expectToast = async (app, text) => {
  await expect(app.getToast(text)).toBeVisible({ timeout: waitUi.toast });
};

const bodyOf = (request) => request.postDataJSON();

/** Theo dõi message có từng hiển thị hay không (trước khi bị điều hướng khỏi trang). */
const watchMessage = (page, text) => page.getByText(text).first()
  .waitFor({ state: 'visible', timeout: waitUi.toast }).then(() => true, () => false);

/** Mở màn AF400 đã đăng nhập, chờ danh sách tải xong. */
const openScreen = async (page) => {
  const app = new AF400Page(page);
  await app.gotoAndWaitList();
  await expect(app.heading).toBeVisible({ timeout: waitUi.list });
  return app;
};

const namesAmong = (all, names) => all.filter((name) => names.includes(name));

// ===========================================================================
// I. COMMON & NAVIGATION
// ===========================================================================
test.describe('AF400 - I. Common & Navigation', () => {
  test('[AF400-1] Menu cha 商品管理 > ギフト管理 mở rộng, hiển thị mục con', async ({ adminPage }) => {
    const app = new AF400Page(adminPage);
    await app.expandSidebar();
    await expect(app.getSidebarLink(labels.sidebarItem)).toBeVisible();
  });

  test('[AF400-2] Điều hướng từ Sidebar tới màn AF400, hiển thị danh sách category', async ({ adminPage }) => {
    const app = new AF400Page(adminPage);
    await app.openFromSidebar();
    await expect(app.heading).toBeVisible({ timeout: waitUi.list });
    await expect(adminPage).toHaveURL(new RegExp(routes.screen.replace(/\/$/, '')));
    await expect(app.rows.first()).toBeVisible({ timeout: waitUi.list });
  });

  test('[AF400-3] Mục ギフトカテゴリ管理 được highlight active (kèm menu cha)', async ({ adminPage }) => {
    const app = new AF400Page(adminPage);
    await app.openFromSidebar();
    await expect(app.activeMenuItem.filter({ hasText: labels.sidebarItem }).first()).toBeVisible();
  });

  test('[AF400-4] Tab title trình duyệt hiển thị 商品管理｜ギフトカテゴリ管理', async ({ adminPage }) => {
    await openScreen(adminPage);
    await expect(adminPage).toHaveTitle(labels.tabTitle);
  });

  test('[AF400-5] Screen name hiển thị カテゴリ一覧', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    await expect(app.heading).toHaveText(labels.screenTitle);
  });

  test('[AF400-6] Breadcrumb hiển thị ホーム＞ギフトカテゴリ管理', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    const text = (await app.breadcrumb.first().innerText()).replace(/\s+/g, '');
    expect(text).toContain(labels.breadcrumbHome);
    expect(text).toContain(labels.breadcrumbCurrent);
  });

  test('[AF400-7] Click ホーム trên breadcrumb về màn Home Admin', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    await app.getBreadcrumbItem(labels.breadcrumbHome).click();
    await expect(adminPage).toHaveURL(routes.homePattern);
    await expect(app.heading).toBeHidden();
  });

  test('[AF400-8] Mục cuối breadcrumb không click được, ở nguyên màn AF400', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    const urlBefore = adminPage.url();
    await app.getBreadcrumbItem(labels.breadcrumbCurrent).click();
    expect(adminPage.url()).toBe(urlBefore);
    await expect(app.heading).toBeVisible();
  });

  test('[AF400-9] Init Display gọi GET /gift/category/ đúng 1 lần, HTTP 200', async ({ adminPage }) => {
    const calls = collectRequests(adminPage, routes.listApi, HTTP_METHODS.GET);
    const app = new AF400Page(adminPage);
    const response = await app.gotoAndWaitList();
    await expect(app.heading).toBeVisible();
    expect(response.status()).toBe(STATUS.OK);
    expect(calls.length).toBe(1);
  });

  test('[AF400-10] Danh sách hiển thị theo sort_order tăng dần (khớp API 1)', async ({ adminPage }) => {
    needApi();
    const app = await openScreen(adminPage);
    const { data } = await api.fetchAll();
    const expected = [...data].sort((a, b) => a.sort_order - b.sort_order).map((item) => item.name);
    const shown = await app.getNames();
    expect(shown.length).toBeGreaterThan(0);
    expect(shown).toEqual(expected.slice(0, shown.length));
  });

  test('[AF400-11] Hiển thị toàn bộ category (Show all) sau khi cuộn hết', async ({ adminPage }) => {
    needApi();
    const app = await openScreen(adminPage);
    const total = await app.scrollUntilAllLoaded();
    const all = await api.fetchAll();
    expect(total).toBe(all.data.length);
  });

  test('[AF400-12] Màn không có control tìm kiếm / nút 検索 / クリア', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    await expect(app.searchInputs).toHaveCount(0);
    await expect(adminPage.getByRole('button', { name: labels.searchButton })).toHaveCount(0);
    await expect(adminPage.getByRole('button', { name: labels.clearButton })).toHaveCount(0);
  });

  test('[AF400-13] Hiển thị loading khi tải danh sách chậm', async ({ adminPage }) => {
    await delayResponse(adminPage, routes.listApi, HTTP_METHODS.GET);
    const app = new AF400Page(adminPage);
    await app.goto();
    await expect(adminPage.getByText(messages.CMMSG27).or(app.spinner.first()).first()).toBeVisible({ timeout: delays.slowApi });
  });

  test('[AF400-14] Truy cập trực tiếp bằng URL: đúng màn AF400, Sidebar highlight', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    await expect(app.heading).toBeVisible();
    await expect(app.activeMenuItem.filter({ hasText: labels.sidebarItem }).first()).toBeVisible();
  });

  test('[AF400-15] Truy cập URL khi chưa đăng nhập: điều hướng về màn đăng nhập', async ({ page }) => {
    await page.goto(routes.screen);
    await expect(page).toHaveURL(routes.signInPattern, { timeout: timeouts.pageLoad });
  });

  test('[AF400-16] Token hết hạn: hiển thị CMMSG10 và về màn đăng nhập', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    await adminPage.context().clearCookies();
    await adminPage.evaluate(() => { window.localStorage.clear(); window.sessionStorage.clear(); });
    const seen = watchMessage(adminPage, messages.CMMSG10);
    await adminPage.reload();
    await expect(adminPage).toHaveURL(routes.signInPattern, { timeout: timeouts.pageLoad });
    expect.soft(await seen, 'CMMSG10 được hiển thị trước khi điều hướng').toBe(true);
  });

  test('[AF400-17] Tài khoản Agency không xem được dữ liệu category', async ({ agencyPage }) => {
    await agencyPage.goto(routes.screen);
    const app = new AF400Page(agencyPage);
    await expect.poll(async () => (await app.rows.count()) === 0 || routes.signInPattern.test(agencyPage.url()), { timeout: timeouts.pageLoad }).toBe(true);
    await expect(app.heading).toBeHidden();
  });

  test('[AF400-18] Role 監視員 xem được danh sách (Option A)', async ({ viewerPage }) => {
    const app = await openScreen(viewerPage);
    await expect(app.rows.first()).toBeVisible({ timeout: waitUi.list });
  });

  test('[AF400-19] F5 tải lại danh sách, giữ đúng thứ tự', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    const before = await app.getNames();
    await Promise.all([app.waitListResponse(), adminPage.reload()]);
    await expect(app.rows.first()).toBeVisible({ timeout: waitUi.list });
    expect(await app.getNames()).toEqual(before);
  });

  test('[AF400-20] Nút Back của trình duyệt quay lại AF400, danh sách đúng thứ tự', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    const before = await app.getNames();
    await app.getBreadcrumbItem(labels.breadcrumbHome).click();
    await adminPage.goBack();
    await expect(app.rows.first()).toBeVisible({ timeout: waitUi.list });
    expect(await app.getNames()).toEqual(before);
  });

  test('[AF400-21] Đối soát thứ tự và tên category với DB (read-only)', async ({ adminPage }) => {
    needDb();
    const app = await openScreen(adminPage);
    const db = new AF400Db();
    await db.connect();
    try {
      const rows = await db.listCategories();
      const shown = await app.getNames();
      expect(shown).toEqual(rows.map((row) => row.name).slice(0, shown.length));
    } finally {
      await db.close();
    }
  });
});

// ===========================================================================
// II. MAIN CONTROLS
// ===========================================================================
test.describe('AF400 - II. Main controls', () => {
  test('[AF400-25] Header cột カテゴリ名 hiển thị, căn trái', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    await expect(app.columnHeader).toBeVisible();
    await expect(app.columnHeader).toHaveCSS('text-align', styles.alignLeft);
  });

  test('[AF400-26] Cột số lượng gift không có header riêng, số căn phải', async ({ adminPage }) => {
    const [name] = await seed(1);
    const app = await openScreen(adminPage);
    await expect(adminPage.getByText(labels.columnName, { exact: true })).toHaveCount(1);
    await expect(app.getGiftCount(name)).toHaveCSS('text-align', styles.alignRight);
  });

  test('[AF400-27] Hiển thị nút 新規登録, enable', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    await expect(app.newButton).toBeVisible();
    await expect(app.newButton).toBeEnabled();
  });

  test('[AF400-28] Click 新規登録 mở modal tạo mới với title カテゴリを追加します', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    await app.openCreateModal();
    await expect(app.modalTitle).toHaveText(labels.addModalTitle);
  });

  test('[AF400-29] Double-click 新規登録 chỉ mở 1 modal', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    await app.newButton.dblclick();
    await expect(app.modal).toHaveCount(1);
  });

  test('[AF400-30] Focus bằng phím Tab vào 新規登録, Enter mở modal', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    for (let press = 0; press < af400Data.maxTabPresses; press += 1) {
      if (await app.newButton.evaluate((el) => el === document.activeElement)) break;
      await adminPage.keyboard.press('Tab');
    }
    await expect(app.newButton).toBeFocused();
    await adminPage.keyboard.press('Enter');
    await expect(app.modal).toBeVisible();
  });

  test('[AF400-32] Mỗi dòng hiển thị tên đúng name trong response API 1, căn trái', async ({ adminPage }) => {
    needApi();
    const [name] = await seed(1);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const { data } = await api.fetchAll();
    expect(await app.getNames()).toEqual(expect.arrayContaining([name]));
    expect(data.map((item) => item.name)).toEqual(expect.arrayContaining(await app.getNames()));
    await expect(app.getNameCell(name)).toHaveCSS('text-align', styles.alignLeft);
  });

  test('[AF400-33] Mỗi dòng đủ icon 6 dots, tên, số gift, icon xóa', async ({ adminPage }) => {
    const [name] = await seed(1);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await expect(app.getRow(name).locator(selectors.cell)).toHaveCount(Object.keys(columns).length);
    await expect(app.getDragHandle(name)).toBeVisible();
    await expect(app.getNameCell(name)).toBeVisible();
    await expect(app.getGiftCount(name)).toBeVisible();
    await expect(app.getDeleteIcon(name)).toBeVisible();
  });

  test('[AF400-34] Tên 20 ký tự full-width dài bị rút gọn bằng ..., không vỡ layout', async ({ adminPage }) => {
    needApi();
    const longName = factories.fullWidth(nameRules.maxLength);
    track(longName);
    await api.create({ name: longName });
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const cell = app.getNameCell(longName);
    await expect(cell).toBeVisible();
    const truncated = await cell.evaluate((el, ellipsis) => getComputedStyle(el).textOverflow === ellipsis || el.scrollWidth > el.clientWidth, styles.ellipsis);
    expect(truncated).toBe(true);
  });

  test('[AF400-36] Tên chứa ký tự HTML hiển thị nguyên văn, không render in đậm', async ({ adminPage }) => {
    needApi();
    const htmlName = factories.html();
    track(htmlName);
    await api.create({ name: htmlName });
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await expect(app.getNameCell(htmlName)).toHaveText(htmlName);
    await expect(app.getRow(htmlName).locator(selectors.boldTag)).toHaveCount(0);
  });

  test('[AF400-37] Con trỏ pointer khi hover tên category', async ({ adminPage }) => {
    const [name] = await seed(1);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await expect(app.getNameCell(name)).toHaveCSS('cursor', styles.pointer);
  });

  test('[AF400-38] Tab/focus vào tên, Enter mở modal sửa tên', async ({ adminPage }) => {
    const [name] = await seed(1);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await app.getNameCell(name).focus();
    await expect(app.getNameCell(name)).toBeFocused();
    await adminPage.keyboard.press('Enter');
    await expect(app.modalTitle).toHaveText(labels.editModalTitle);
  });

  test('[AF400-39] Số lượng gift hiển thị số nguyên, căn phải', async ({ adminPage }) => {
    const [name] = await seed(1);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    for (const count of await app.getGiftCounts()) expect(count).toMatch(/^\d+$/);
    await expect(app.getGiftCount(name)).toHaveCSS('text-align', styles.alignRight);
  });

  test('[AF400-40] Số gift trên màn bằng gift_count của API 1', async ({ adminPage }) => {
    needApi();
    await seed(1);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const { data } = await api.fetchAll();
    const names = await app.getNames();
    const counts = await app.getGiftCounts();
    names.forEach((name, index) => {
      expect(counts[index]).toBe(String(data.find((item) => item.name === name).gift_count));
    });
  });

  test('[AF400-41] Category không có gift hiển thị 0 (không đổi thành ー)', async ({ adminPage }) => {
    const [name] = await seed(1);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await expect(app.getGiftCount(name)).toHaveText('0');
  });

  test('[AF400-42] Đối soát gift_count với DB (read-only)', async ({ adminPage }) => {
    needDb();
    const [name] = await seed(1);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const created = await api.findByName(name);
    const db = new AF400Db();
    await db.connect();
    try {
      await expect(app.getGiftCount(name)).toHaveText(String(await db.countActiveGifts(created.id)));
    } finally {
      await db.close();
    }
  });

  test('[AF400-43] gift_count tăng +1 khi thêm gift ở AF200', async () => {
    test.skip(true, 'Cần tạo gift mới ở AF200 (locator/API AF200 ngoài phạm vi spec AF400) - làm thay đổi dữ liệu gift thật');
  });

  test('[AF400-44] gift_count giảm khi đổi category của gift ở AF300', async () => {
    test.skip(true, 'Cần đổi category của gift thật ở AF300 (ngoài phạm vi spec AF400) - làm thay đổi dữ liệu gift thật');
  });

  test('[AF400-46] Mỗi dòng có icon 6 dots', async ({ adminPage }) => {
    const names = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    for (const name of names) await expect(app.getDragHandle(name)).toBeVisible();
  });

  test('[AF400-48] Kéo category vị trí 3 lên trước vị trí 1 bằng icon 6 dots', async ({ adminPage }) => {
    const names = await seed(3);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await app.dragBefore(names[2], names[0]);
    await expect.poll(async () => namesAmong(await app.getNames(), names)).toEqual([names[2], names[0], names[1]]);
  });

  test('[AF400-49] Kéo category xuống cuối nhóm, các category còn lại dịch lên', async ({ adminPage }) => {
    const names = await seed(3);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await app.dragAfter(names[0], names[2]);
    await expect.poll(async () => namesAmong(await app.getNames(), names)).toEqual([names[1], names[2], names[0]]);
  });

  test('[AF400-50] Kéo sang vị trí liền kề: 2 category đổi chỗ', async ({ adminPage }) => {
    const names = await seed(3);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await app.dragAfter(names[1], names[2]);
    await expect.poll(async () => namesAmong(await app.getNames(), names)).toEqual([names[0], names[2], names[1]]);
  });

  test('[AF400-51] Thả lại đúng vị trí cũ: thứ tự không đổi, không gọi API', async ({ adminPage }) => {
    const names = await seed(3);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const calls = collectRequests(adminPage, routes.sortApi, HTTP_METHODS.PUT);
    await app.dragBefore(names[1], names[2]);
    expect(namesAmong(await app.getNames(), names)).toEqual(names);
    expect(calls.length).toBe(0);
  });

  test('[AF400-52] Thả gọi PUT /gift/category/sort-order/{id} đúng 1 lần, HTTP 200', async ({ adminPage }) => {
    const names = await seed(3);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const calls = collectRequests(adminPage, routes.sortApi, HTTP_METHODS.PUT);
    const [response] = await Promise.all([
      adminPage.waitForResponse((resp) => routes.sortApi.test(resp.url()) && resp.request().method() === HTTP_METHODS.PUT),
      app.dragAfter(names[0], names[2]),
    ]);
    expect(response.status()).toBe(STATUS.OK);
    expect(calls.length).toBe(1);
    expect(bodyOf(calls[0])).toMatchObject({ new_sort_order: expect.any(Number) });
    const moved = await api.findByName(names[0]);
    expect(bodyOf(calls[0]).new_sort_order).toBe(moved.sort_order);
  });

  test('[AF400-53] Thứ tự được lưu sau F5', async ({ adminPage }) => {
    const names = await seed(3);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await Promise.all([
      adminPage.waitForResponse((resp) => routes.sortApi.test(resp.url())),
      app.dragAfter(names[0], names[2]),
    ]);
    await Promise.all([app.waitListResponse(), adminPage.reload()]);
    await app.scrollUntilAllLoaded();
    expect(namesAmong(await app.getNames(), names)).toEqual([names[1], names[2], names[0]]);
  });

  test('[AF400-54] sort_order liên tục, không trùng trong DB sau khi kéo thả', async ({ adminPage }) => {
    needDb();
    const names = await seed(3);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await Promise.all([
      adminPage.waitForResponse((resp) => routes.sortApi.test(resp.url())),
      app.dragBefore(names[2], names[0]),
    ]);
    const db = new AF400Db();
    await db.connect();
    try {
      const rows = await db.listCategories();
      const orders = rows.map((row) => row.sort_order);
      expect(new Set(orders).size).toBe(orders.length);
      const position = (name) => rows.findIndex((row) => row.name === name);
      expect(position(names[2])).toBeLessThan(position(names[0]));
    } finally {
      await db.close();
    }
  });

  test('[AF400-55] Tên và gift_count không đổi sau kéo thả', async ({ adminPage }) => {
    const names = await seed(3);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const before = await app.getGiftCount(names[0]).innerText();
    await Promise.all([
      adminPage.waitForResponse((resp) => routes.sortApi.test(resp.url())),
      app.dragAfter(names[0], names[2]),
    ]);
    await expect(app.getNameCell(names[0])).toBeVisible();
    await expect(app.getGiftCount(names[0])).toHaveText(before);
  });

  test('[AF400-57] Không hiển thị toast khi thả thành công', async ({ adminPage }) => {
    const names = await seed(3);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await Promise.all([
      adminPage.waitForResponse((resp) => routes.sortApi.test(resp.url())),
      app.dragAfter(names[0], names[2]),
    ]);
    await expect(app.toasts).toHaveCount(0);
  });

  test('[AF400-58] Lỗi 500 khi kéo thả: CMMSG21 và category quay về vị trí cũ', async ({ adminPage }) => {
    const names = await seed(3);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await mockResponse(adminPage, routes.sortApi, HTTP_METHODS.PUT, writeErrorCases.sort500.status);
    await app.dragAfter(names[0], names[2]);
    await expectToast(app, writeErrorCases.sort500.message);
    await expect.poll(async () => namesAmong(await app.getNames(), names)).toEqual(names);
  });

  test('[AF400-59] Kéo category đã bị xóa ở tab khác: CMMSG3 và tải lại danh sách', async ({ adminPage }) => {
    const names = await seed(3);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await api.removeByNames([names[0]]);
    await app.dragAfter(names[0], names[2]);
    await expectToast(app, messages.CMMSG3);
    await expect(app.getRow(names[0])).toHaveCount(0);
    expect(staleCases.sort.id).toBe('AF400-59');
  });

  test('[AF400-62] Thứ tự pulldown AF200 theo sort_order mới', async ({ adminPage }) => {
    needPath(af400Env.af200Path, 'AF200_UI_PATH');
    const names = await seed(3);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await Promise.all([adminPage.waitForResponse((resp) => routes.sortApi.test(resp.url())), app.dragBefore(names[2], names[0])]);
    const probe = new GiftCategoryPulldownProbe(adminPage);
    await probe.open(af400Env.af200Path);
    const options = await probe.getOptionTexts();
    expect(namesAmong(options, names)).toEqual([names[2], names[0], names[1]]);
  });

  test('[AF400-63] Thứ tự pulldown AF300 theo sort_order mới', async ({ adminPage }) => {
    needPath(af400Env.af300Path, 'AF300_UI_PATH');
    const names = await seed(3);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await Promise.all([adminPage.waitForResponse((resp) => routes.sortApi.test(resp.url())), app.dragBefore(names[2], names[0])]);
    const probe = new GiftCategoryPulldownProbe(adminPage);
    await probe.open(af400Env.af300Path);
    const options = await probe.getOptionTexts();
    expect(namesAmong(options, names)).toEqual([names[2], names[0], names[1]]);
  });

  test('[AF400-65] Tải trang đầu 20 bản ghi (CMR01)', async ({ adminPage }) => {
    await ensureTotal(pagination.minForNextPage);
    const app = await openScreen(adminPage);
    await expect(app.rows).toHaveCount(pagination.pageSize);
  });

  test('[AF400-66] Cuộn tới 80-90% gọi API 1 với page=2, nối thêm vào cuối', async ({ adminPage }) => {
    await ensureTotal(pagination.minForNextPage);
    const app = await openScreen(adminPage);
    const [request] = await Promise.all([
      adminPage.waitForRequest((req) => routes.listApi.test(req.url()) && isNextPage(req)),
      app.scrollToBottom(),
    ]);
    expect(request.method()).toBe(HTTP_METHODS.GET);
    await expect.poll(() => app.getRowCount()).toBeGreaterThan(pagination.pageSize);
  });

  test('[AF400-67] Hiển thị spinner ở cuối khi tải trang kế chậm', async ({ adminPage }) => {
    await ensureTotal(pagination.minForNextPage);
    const app = await openScreen(adminPage);
    await delayResponse(adminPage, routes.listApi, HTTP_METHODS.GET, isNextPage);
    await app.scrollToBottom();
    await expect(app.spinner.first()).toBeVisible({ timeout: delays.slowApi });
  });

  test('[AF400-68] Cuộn hết danh sách: không trùng, không thiếu bản ghi', async ({ adminPage }) => {
    await ensureTotal(pagination.minForNextPage);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const shown = await app.getNames();
    const all = await api.fetchAll();
    expect(new Set(shown).size).toBe(shown.length);
    expect(shown.length).toBe(all.data.length);
  });

  test('[AF400-69] Hết dữ liệu: không gọi API thêm, không hiển thị spinner', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const calls = collectRequests(adminPage, routes.listApi, HTTP_METHODS.GET);
    await app.scrollToBottom();
    await adminPage.waitForLoadState('networkidle');
    expect(calls.length).toBe(0);
    await expect(app.spinner).toHaveCount(0);
  });

  test('[AF400-71] Nhiều hơn 20 category tách trang: trang 1 có 20 dòng, trang 2 nối thêm phần còn lại', async ({ adminPage }) => {
    await ensureTotal(pagination.minForNextPage);
    const app = await openScreen(adminPage);
    await expect(app.rows).toHaveCount(pagination.pageSize);
    const total = await app.scrollUntilAllLoaded();
    const all = await api.fetchAll();
    expect(total).toBe(all.data.length);
    expect(total).toBeGreaterThan(pagination.pageSize);
  });

  test('[AF400-72] Lỗi 503 khi tải trang kế: toast CMMSG2, danh sách đã tải giữ nguyên', async ({ adminPage }) => {
    await ensureTotal(pagination.minForNextPage);
    const app = await openScreen(adminPage);
    await adminPage.route(routes.listApi, (route) => (isNextPage(route.request())
      ? route.fulfill({ status: af400Data.httpStatus.serviceUnavailable, contentType: 'application/json', body: JSON.stringify({ detail: shortId(6) }) })
      : route.continue()));
    await app.scrollToBottom();
    await expectToast(app, messages.CMMSG2);
    await expect(app.rows).toHaveCount(pagination.pageSize);
  });

  test('[AF400-73] Category mới thêm hiển thị ở cuối danh sách', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    const name = factories.base('N');
    track(name);
    await app.submitCreate(name);
    await expectToast(app, messages.CMMSG12);
    await app.scrollUntilAllLoaded();
    const shown = await app.getNames();
    expect(shown.at(-1)).toBe(name);
  });
});

// ===========================================================================
// III-a. MODAL TẠO MỚI
// ===========================================================================
test.describe('AF400 - III. Modal tạo mới category', () => {
  test('[AF400-81] Title modal hiển thị カテゴリを追加します', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    await app.openCreateModal();
    await expect(app.modalTitle).toHaveText(labels.addModalTitle);
  });

  test('[AF400-82] Ô input mặc định rỗng', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    await app.openCreateModal();
    await expect(app.modalInput).toHaveValue('');
  });

  test('[AF400-83] Ô input không có placeholder', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    await app.openCreateModal();
    await expect(app.modalInput).not.toHaveAttribute('placeholder', /.+/);
  });

  test('[AF400-84] Autofocus vào ô nhập tên khi mở modal (CMR09)', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    await app.openCreateModal();
    await expect(app.modalInput).toBeFocused();
  });

  test('[AF400-85] Nút 追加 hiển thị, enable kể cả khi input rỗng (CMR04)', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    await app.openCreateModal();
    await expect(app.getModalButton(labels.addButton)).toBeVisible();
    await expect(app.getModalButton(labels.addButton)).toBeEnabled();
  });

  const dismissCreate = {
    [dismissActions.closeButton]: { id: 'AF400-86', run: (app) => app.modalClose.click() },
    [dismissActions.escape]: { id: 'AF400-87', run: (app) => app.pressEscape() },
    [dismissActions.backdrop]: { id: 'AF400-88', run: (app) => app.clickBackdrop() },
  };
  for (const [action, { id, run }] of Object.entries(dismissCreate)) {
    test(`[${id}] Đóng modal tạo mới bằng cách ${action}: không gọi API, danh sách không đổi`, async ({ adminPage }) => {
      const app = await openScreen(adminPage);
      const calls = collectRequests(adminPage, routes.listApi, HTTP_METHODS.POST);
      const draft = factories.base('D');
      track(draft);
      await app.openCreateModal();
      await app.fillModalName(draft);
      await run(app);
      await expect(app.modal).toBeHidden();
      expect(calls.length).toBe(0);
      await expect(app.getRow(draft)).toHaveCount(0);
    });
  }

  test('[AF400-89] Mở lại modal: dữ liệu nhập dở đã được reset', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    await app.openCreateModal();
    await app.fillModalName(factories.base('D'));
    await app.modalClose.click();
    await app.openCreateModal();
    await expect(app.modalInput).toHaveValue('');
  });

  test('[AF400-90] Mở lại modal: message lỗi cũ đã được reset', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    await app.openCreateModal();
    await app.clickModalButton(labels.addButton);
    await expect(app.modalError.filter({ hasText: messages.CMMSG29 })).toBeVisible();
    await app.modalClose.click();
    await app.openCreateModal();
    await expect(app.modalError.filter({ hasText: messages.CMMSG29 })).toHaveCount(0);
  });

  test('[AF400-91] Không validate realtime khi gõ 21 ký tự (CMR04)', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    await app.openCreateModal();
    await app.fillModalName(factories.halfWidth(nameRules.overMax));
    await expect(app.modalError.filter({ hasText: messages.CMMSG49 })).toHaveCount(0);
  });

  test('[AF400-116] Thêm thành công: modal đóng, toast CMMSG12', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    const name = factories.base('1');
    track(name);
    await app.submitCreate(name);
    await expect(app.modal).toBeHidden();
    await expectToast(app, messages.CMMSG12);
  });

  test('[AF400-117] Thêm thành công: hiển thị ở dòng cuối, số gift = 0', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    const name = factories.base('2');
    track(name);
    await app.submitCreate(name);
    await expectToast(app, messages.CMMSG12);
    await app.scrollUntilAllLoaded();
    expect((await app.getNames()).at(-1)).toBe(name);
    await expect(app.getGiftCount(name)).toHaveText('0');
  });

  test('[AF400-118] Thêm thành công: POST đúng 1 lần body {name}, HTTP 200, sau đó GET lại danh sách', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    const name = factories.base('3');
    track(name);
    const posts = collectRequests(adminPage, routes.listApi, HTTP_METHODS.POST);
    const gets = collectRequests(adminPage, routes.listApi, HTTP_METHODS.GET);
    const [response] = await Promise.all([
      adminPage.waitForResponse((resp) => routes.listApi.test(resp.url()) && resp.request().method() === HTTP_METHODS.POST),
      app.submitCreate(name),
    ]);
    expect(response.status()).toBe(STATUS.OK);
    expect(posts.length).toBe(1);
    expect(bodyOf(posts[0])).toEqual({ name });
    await expect.poll(() => gets.length).toBeGreaterThan(0);
  });

  test('[AF400-119] Thêm thành công: sort_order trong DB = lớn nhất trước đó + 1', async ({ adminPage }) => {
    needDb();
    const app = await openScreen(adminPage);
    const db = new AF400Db();
    await db.connect();
    try {
      const maxBefore = Math.max(0, ...(await db.listCategories()).map((row) => row.sort_order));
      const name = factories.base('4');
      track(name);
      await app.submitCreate(name);
      await expectToast(app, messages.CMMSG12);
      const [saved] = await db.getCategoryByName(name);
      expect(saved.sort_order).toBe(maxBefore + 1);
    } finally {
      await db.close();
    }
  });

  test('[AF400-120] Double-click 追加 chỉ gọi 1 POST, chỉ tạo 1 category', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    const name = factories.base('5');
    track(name);
    const posts = collectRequests(adminPage, routes.listApi, HTTP_METHODS.POST);
    await app.openCreateModal();
    await app.fillModalName(name);
    await app.getModalButton(labels.addButton).dblclick();
    await expectToast(app, messages.CMMSG12);
    expect(posts.length).toBe(1);
    expect((await api.fetchAll()).data.filter((item) => item.name === name).length).toBe(1);
  });

  test('[AF400-121] Nút 追加 disable/loading trong lúc chờ API chậm', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    const name = factories.base('6');
    track(name);
    await delayResponse(adminPage, routes.listApi, HTTP_METHODS.POST);
    await app.openCreateModal();
    await app.fillModalName(name);
    await app.clickModalButton(labels.addButton);
    await expect(app.getModalButton(labels.addButton).or(app.spinner.first()).first()).toBeVisible();
    await expect(app.getModalButton(labels.addButton)).toBeDisabled({ timeout: delays.slowApi }).catch(async () => {
      await expect(app.spinner.first()).toBeVisible();
    });
  });

  test('[AF400-122] Lỗi 500 khi thêm: toast CMMSG20, modal vẫn mở, giữ tên đã nhập', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    const name = factories.base('7');
    await mockResponse(adminPage, routes.listApi, HTTP_METHODS.POST, writeErrorCases.create500.status);
    await app.submitCreate(name);
    await expectToast(app, writeErrorCases.create500.message);
    await expect(app.modal).toBeVisible();
    await expect(app.modalInput).toHaveValue(name);
  });

  test('[AF400-123] Lỗi 500 kèm stacktrace: không lộ lỗi kỹ thuật', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    const leak = `Traceback (most recent call last): SELECT * FROM gift_category ${shortId(6)}`;
    await mockResponse(adminPage, routes.listApi, HTTP_METHODS.POST, SERVER_ERROR, { detail: leak });
    await app.submitCreate(factories.base('8'));
    await expectToast(app, messages.CMMSG20);
    await expect(adminPage.getByText(/Traceback|SELECT \*/)).toHaveCount(0);
  });

  test('[AF400-124] Mất mạng khi thêm: hiển thị CMMSG8', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    await mockAbort(adminPage, routes.listApi, HTTP_METHODS.POST);
    await app.submitCreate(factories.base('9'));
    await expectToast(app, messages.CMMSG8);
  });

  test('[AF400-125] Thêm lại sau khi lỗi: thành công, không cần mở lại modal', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    const name = factories.base('R');
    track(name);
    let failOnce = true;
    await adminPage.route(routes.listApi, (route) => {
      if (route.request().method() === HTTP_METHODS.POST && failOnce) {
        failOnce = false;
        return route.fulfill({ status: SERVER_ERROR, contentType: 'application/json', body: JSON.stringify({ detail: shortId(6) }) });
      }
      return route.continue();
    });
    await app.submitCreate(name);
    await expectToast(app, messages.CMMSG20);
    await app.clickModalButton(labels.addButton);
    await expectToast(app, messages.CMMSG12);
  });

  test('[AF400-126] Sửa lỗi nhập rồi thêm lại: message lỗi biến mất, thêm thành công', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    const name = factories.base('F');
    track(name);
    await app.openCreateModal();
    await app.clickModalButton(labels.addButton);
    await expect(app.modalError.filter({ hasText: messages.CMMSG29 })).toBeVisible();
    await app.fillModalName(name);
    await app.clickModalButton(labels.addButton);
    await expectToast(app, messages.CMMSG12);
    await expect(app.modalError.filter({ hasText: messages.CMMSG29 })).toHaveCount(0);
  });

  test('[AF400-127] Hết phiên khi thêm: CMMSG10 (nếu còn hiển thị) và về màn đăng nhập', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    await app.openCreateModal();
    await app.fillModalName(factories.base('S'));
    await adminPage.context().clearCookies();
    await adminPage.evaluate(() => { window.localStorage.clear(); window.sessionStorage.clear(); });
    const seen = watchMessage(adminPage, messages.CMMSG10);
    await app.clickModalButton(labels.addButton);
    await expect(adminPage).toHaveURL(routes.signInPattern, { timeout: timeouts.pageLoad });
    expect.soft(await seen, 'CMMSG10 được hiển thị trước khi điều hướng').toBe(true);
  });

  test('[AF400-128] Category mới có trong pulldown AF200', async ({ adminPage }) => {
    needPath(af400Env.af200Path, 'AF200_UI_PATH');
    const app = await openScreen(adminPage);
    const name = factories.base('P2');
    track(name);
    await app.submitCreate(name);
    await expectToast(app, messages.CMMSG12);
    const probe = new GiftCategoryPulldownProbe(adminPage);
    await probe.open(af400Env.af200Path);
    await expect(probe.getOption(name)).toBeVisible();
    expect((await probe.getOptionTexts()).at(-1)).toContain(name);
  });

  test('[AF400-129] Category mới có trong pulldown AF300', async ({ adminPage }) => {
    needPath(af400Env.af300Path, 'AF300_UI_PATH');
    const app = await openScreen(adminPage);
    const name = factories.base('P3');
    track(name);
    await app.submitCreate(name);
    await expectToast(app, messages.CMMSG12);
    const probe = new GiftCategoryPulldownProbe(adminPage);
    await probe.open(af400Env.af300Path);
    await expect(probe.getOption(name)).toBeVisible();
  });

  test('[AF400-212] Toast thành công tự ẩn', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    const name = factories.base('T');
    track(name);
    await app.submitCreate(name);
    await expectToast(app, messages.CMMSG12);
    await expect(app.getToast(messages.CMMSG12)).toBeHidden({ timeout: delays.toastHide });
  });
});

// ===========================================================================
// III-b. VALIDATE TÊN (ma trận dùng chung cho modal Thêm và modal Sửa)
// ===========================================================================
const assertOutcome = async (app, c, value, mode, others) => {
  const successMessage = mode === 'create' ? messages.CMMSG12 : messages.CMMSG13;
  if (c.outcome === 'success') {
    const shown = c.shown ? c.shown(value) : value;
    track(value);
    await expectToast(app, successMessage);
    await expect(app.modal).toBeHidden();
    await app.scrollUntilAllLoaded();
    await expect(app.getNameCell(shown)).toBeVisible();
    if (c.asText) await expect(app.getRow(shown).locator(selectors.boldTag)).toHaveCount(0);
    if (mode === 'edit') {
      const order = namesAmong(await app.getNames(), [shown, others.other]);
      expect(order).toEqual([shown, others.other]); // giữ nguyên vị trí (A vẫn đứng trước B)
    }
    return;
  }
  if (c.outcome === 'noServerError') {
    track(value);
    await app.page.waitForLoadState('networkidle');
    await expect(app.getToast(messages.CMMSG1)).toHaveCount(0);
    return;
  }
  const expectedMessage = { tooLong: messages.CMMSG49, empty: messages.CMMSG29, duplicate: messages.CMMSG57 }[c.outcome];
  await expect(app.modalError.filter({ hasText: expectedMessage }).first()).toBeVisible({ timeout: waitUi.toast });
  await expect(app.modal).toBeVisible();
  await expect(app.modalInput).toHaveValue(value);
  if (c.outcome !== 'empty') await expect(app.getRow(value.trim())).toHaveCount(c.outcome === 'duplicate' ? 1 : 0);
};

test.describe('AF400 - III. Validate tên: modal tạo mới', () => {
  for (const c of nameValidationCases) {
    test(`[${c.createId}] Tạo mới - ${c.title}`, async ({ adminPage }) => {
      const [existing] = await seed(1);
      const app = await openScreen(adminPage);
      await app.scrollUntilAllLoaded();
      const value = c.make({ existing });
      await app.submitCreate(value);
      await assertOutcome(app, c, value, 'create');
    });
  }
});

// ===========================================================================
// III-c. MODAL SỬA TÊN
// ===========================================================================
test.describe('AF400 - III. Modal sửa tên category', () => {
  test('[AF400-132] Click tên category mở modal sửa tên', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await app.openEditModal(name);
    await expect(app.modal).toBeVisible();
  });

  test('[AF400-133] Title modal sửa hiển thị カテゴリを編集します', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await app.openEditModal(name);
    await expect(app.modalTitle).toHaveText(labels.editModalTitle);
  });

  test('[AF400-134] Ô input prefill tên hiện tại (CMR09)', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await app.openEditModal(name);
    await expect(app.modalInput).toHaveValue(name);
  });

  test('[AF400-135] Nút 保存 hiển thị, enable', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await app.openEditModal(name);
    await expect(app.getModalButton(labels.saveButton)).toBeVisible();
    await expect(app.getModalButton(labels.saveButton)).toBeEnabled();
  });

  test('[AF400-136] Click icon 6 dots (không kéo) không mở modal sửa', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await app.getDragHandle(name).click();
    await expect(app.modal).toHaveCount(0);
  });

  test('[AF400-137] Click số gift không mở modal sửa', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await app.getGiftCount(name).click();
    await expect(app.modal).toHaveCount(0);
  });

  const dismissEdit = {
    [dismissActions.closeButton]: { id: 'AF400-138', run: (app) => app.modalClose.click() },
    [dismissActions.escape]: { id: 'AF400-139', run: (app) => app.pressEscape() },
    [dismissActions.backdrop]: { id: 'AF400-140', run: (app) => app.clickBackdrop() },
  };
  for (const [action, { id, run }] of Object.entries(dismissEdit)) {
    test(`[${id}] Đóng modal sửa bằng cách ${action}: tên giữ nguyên, không gọi API`, async ({ adminPage }) => {
      const [name] = await seed(2);
      const app = await openScreen(adminPage);
      await app.scrollUntilAllLoaded();
      const patches = collectRequests(adminPage, routes.itemApi, HTTP_METHODS.PATCH);
      const draft = factories.base('D');
      track(draft);
      await app.openEditModal(name);
      await app.fillModalName(draft);
      await run(app);
      await expect(app.modal).toBeHidden();
      await expect(app.getNameCell(name)).toBeVisible();
      expect(patches.length).toBe(0);
    });
  }

  test('[AF400-141] Mở lại modal sửa không giữ giá trị đã sửa dở', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await app.openEditModal(name);
    await app.fillModalName(factories.base('D'));
    await app.modalClose.click();
    await app.openEditModal(name);
    await expect(app.modalInput).toHaveValue(name);
  });

  test('[AF400-142] Xóa trắng ô input: nút 保存 vẫn enable, không lỗi realtime (CMR11)', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await app.openEditModal(name);
    await app.fillModalName('');
    await expect(app.getModalButton(labels.saveButton)).toBeEnabled();
    await expect(app.modalError.filter({ hasText: messages.CMMSG29 })).toHaveCount(0);
  });

  test('[AF400-143] Modal sửa dùng dữ liệu từ danh sách, không gọi GET detail', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const details = collectRequests(adminPage, routes.itemApi, HTTP_METHODS.GET);
    await app.openEditModal(name);
    await expect(app.modalInput).toHaveValue(name);
    expect(details.length).toBe(0);
  });

  test('[AF400-166] Lưu khi tên không đổi: gọi PATCH, toast CMMSG13, modal đóng', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const patches = collectRequests(adminPage, routes.itemApi, HTTP_METHODS.PATCH);
    await app.openEditModal(name);
    await app.clickModalButton(labels.saveButton);
    await expectToast(app, messages.CMMSG13);
    await expect(app.modal).toBeHidden();
    expect(patches.length).toBe(1);
  });

  test('[AF400-167] Đổi chỉ hoa/thường của chính tên đó: lưu thành công, không báo trùng', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const renamed = factories.swapCase(name);
    track(renamed);
    await app.submitEdit(name, renamed);
    await expectToast(app, messages.CMMSG13);
    await expect(app.modalError.filter({ hasText: messages.CMMSG57 })).toHaveCount(0);
  });

  test('[AF400-168] Sửa thành công: modal đóng, toast CMMSG13', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const renamed = factories.base('E1');
    track(renamed);
    await app.submitEdit(name, renamed);
    await expect(app.modal).toBeHidden();
    await expectToast(app, messages.CMMSG13);
  });

  test('[AF400-169] Sửa thành công: tên mới vẫn ở vị trí cũ', async ({ adminPage }) => {
    const names = await seed(3);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const renamed = factories.base('E2');
    track(renamed);
    await app.submitEdit(names[0], renamed);
    await expectToast(app, messages.CMMSG13);
    expect(namesAmong(await app.getNames(), [renamed, names[1], names[2]])).toEqual([renamed, names[1], names[2]]);
  });

  test('[AF400-170] Sửa thành công: gift_count không đổi', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const before = await app.getGiftCount(name).innerText();
    const renamed = factories.base('E3');
    track(renamed);
    await app.submitEdit(name, renamed);
    await expectToast(app, messages.CMMSG13);
    await expect(app.getGiftCount(renamed)).toHaveText(before);
  });

  test('[AF400-171] Sửa thành công: gọi PATCH /gift/category/{id} đúng 1 lần với name mới, HTTP 200', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const patches = collectRequests(adminPage, routes.itemApi, HTTP_METHODS.PATCH);
    const renamed = factories.base('E4');
    track(renamed);
    const [response] = await Promise.all([
      adminPage.waitForResponse((resp) => routes.itemApi.test(resp.url()) && resp.request().method() === HTTP_METHODS.PATCH),
      app.submitEdit(name, renamed),
    ]);
    expect(response.status()).toBe(STATUS.OK);
    expect(patches.length).toBe(1);
    expect(bodyOf(patches[0])).toMatchObject({ name: renamed });
  });

  test('[AF400-172] Sửa tên không reset sort_order về 0 (DB)', async ({ adminPage }) => {
    needDb();
    const names = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const db = new AF400Db();
    await db.connect();
    try {
      const [before] = await db.getCategoryByName(names[0]);
      const renamed = factories.base('E5');
      track(renamed);
      await app.submitEdit(names[0], renamed);
      await expectToast(app, messages.CMMSG13);
      const [after] = await db.getCategoryByName(renamed);
      expect(after.sort_order).toBe(before.sort_order);
      expect(after.sort_order).not.toBe(0);
    } finally {
      await db.close();
    }
  });

  test('[AF400-173] Sửa thành công: name được lưu trong DB', async ({ adminPage }) => {
    needDb();
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const created = await api.findByName(name);
    const renamed = factories.base('E6');
    track(renamed);
    await app.submitEdit(name, renamed);
    await expectToast(app, messages.CMMSG13);
    const db = new AF400Db();
    await db.connect();
    try {
      expect((await db.getCategory(created.id)).name).toBe(renamed);
    } finally {
      await db.close();
    }
  });

  test('[AF400-174] Double-click 保存 chỉ gọi 1 PATCH', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const patches = collectRequests(adminPage, routes.itemApi, HTTP_METHODS.PATCH);
    const renamed = factories.base('E7');
    track(renamed);
    await app.openEditModal(name);
    await app.fillModalName(renamed);
    await app.getModalButton(labels.saveButton).dblclick();
    await expectToast(app, messages.CMMSG13);
    expect(patches.length).toBe(1);
  });

  test('[AF400-175] Nút 保存 disable/loading trong lúc chờ PATCH chậm', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const renamed = factories.base('E8');
    track(renamed);
    await delayResponse(adminPage, routes.itemApi, HTTP_METHODS.PATCH);
    await app.openEditModal(name);
    await app.fillModalName(renamed);
    await app.clickModalButton(labels.saveButton);
    await expect(app.getModalButton(labels.saveButton).or(app.spinner.first()).first()).toBeVisible();
    await expect(app.getModalButton(labels.saveButton)).toBeDisabled({ timeout: delays.slowApi }).catch(async () => {
      await expect(app.spinner.first()).toBeVisible();
    });
  });

  test('[AF400-176] Lỗi 500 khi sửa: toast CMMSG21, modal vẫn mở, danh sách không đổi', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const renamed = factories.base('E9');
    await mockResponse(adminPage, routes.itemApi, HTTP_METHODS.PATCH, writeErrorCases.edit500.status);
    await app.submitEdit(name, renamed);
    await expectToast(app, writeErrorCases.edit500.message);
    await expect(app.modal).toBeVisible();
    await expect(app.modalInput).toHaveValue(renamed);
    await expect(app.getNameCell(name)).toBeVisible();
  });

  test('[AF400-177] Mất mạng khi sửa: hiển thị CMMSG8', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await mockAbort(adminPage, routes.itemApi, HTTP_METHODS.PATCH);
    await app.submitEdit(name, factories.base('EA'));
    await expectToast(app, messages.CMMSG8);
  });

  test('[AF400-178] Sửa category đã bị xóa ở tab khác: CMMSG3, danh sách tải lại không còn category', async ({ adminPage }) => {
    const names = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await api.removeByNames([names[1]]);
    await app.submitEdit(names[1], factories.base('EB'));
    await expectToast(app, messages.CMMSG3);
    await expect(app.getRow(names[1])).toHaveCount(0);
    expect(staleCases.edit.id).toBe('AF400-178');
  });

  test('[AF400-179] Tên mới hiển thị ở cột category của AF100 (category G có gift)', async ({ adminPage }) => {
    needPath(af400Env.af100Path, 'AF100_UI_PATH');
    needApi();
    // Vòng đời khép kín: tự tạo category + gift riêng (không đổi tên category G thật) -> sửa tên -> xác nhận AF100 -> dọn trong afterEach.
    const [original] = await seed(1);
    const category = await api.findByName(original);
    trackedCategoryIds.add(category.id);
    const giftName = lifecycleGiftName();
    trackedGifts.add(giftName);
    const asset = await giftApi.uploadAsset(files.png());
    test.skip(!asset.path, 'Không presign/upload được ảnh để tạo gift gắn category riêng');
    const payload = makePayloadFactory({ iconPath: asset.path, imagePath: asset.path, categoryId: category.id }).p1({ name: giftName });
    expect((await giftApi.createGift(payload)).ok()).toBeTruthy();
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const renamed = factories.base('E-');
    track(renamed);
    await app.submitEdit(original, renamed);
    await expectToast(app, messages.CMMSG13);
    const probe = new GiftListCategoryProbe(adminPage);
    await probe.goto(af400Env.af100Path);
    await expect(probe.getCategoryText(renamed)).toBeVisible();
  });

  test('[AF400-180] Tên mới hiển thị ở pulldown AF300, không còn tên cũ', async ({ adminPage }) => {
    needPath(af400Env.af300Path, 'AF300_UI_PATH');
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const renamed = factories.base('EC');
    track(renamed);
    await app.submitEdit(name, renamed);
    await expectToast(app, messages.CMMSG13);
    const probe = new GiftCategoryPulldownProbe(adminPage);
    await probe.open(af400Env.af300Path);
    await expect(probe.getOption(renamed)).toBeVisible();
    await expect(probe.getOption(name)).toHaveCount(0);
  });
});

test.describe('AF400 - III. Validate tên: modal sửa tên', () => {
  for (const c of nameValidationCases) {
    test(`[${c.editId}] Sửa tên - ${c.title}`, async ({ adminPage }) => {
      const [current, other] = await seed(2);
      const app = await openScreen(adminPage);
      await app.scrollUntilAllLoaded();
      const value = c.make({ existing: other });
      await app.submitEdit(current, value);
      await assertOutcome(app, c, value, 'edit', { other });
    });
  }
});

// ===========================================================================
// III-d. XÓA CATEGORY
// ===========================================================================
test.describe('AF400 - III. Xóa category và popup xác nhận', () => {
  test('[AF400-183] Mỗi dòng có icon xóa', async ({ adminPage }) => {
    const names = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    for (const name of names) await expect(app.getDeleteIcon(name)).toBeVisible();
  });

  test('[AF400-184] Click icon xóa mở popup xác nhận CMMSG28', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await app.openDeleteConfirm(name);
    await expect(app.modal).toContainText(messages.CMMSG28);
  });

  test('[AF400-185] Popup có icon ✕, nút hủy và nút xác nhận xóa (CMR25)', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await app.openDeleteConfirm(name);
    await expect(app.modalClose).toBeVisible();
    await expect(app.getModalButton(labels.cancelButton)).toBeVisible();
    await expect(app.getModalButton(labels.deleteConfirmButton)).toBeVisible();
  });

  const dismissDelete = {
    'nút hủy': { id: 'AF400-186', run: (app) => app.cancelDelete() },
    'icon ✕': { id: 'AF400-187', run: (app) => app.modalClose.click() },
    'phím Esc': { id: 'AF400-188', run: (app) => app.pressEscape() },
    'click backdrop': { id: 'AF400-189', run: (app) => app.clickBackdrop() },
  };
  for (const [action, { id, run }] of Object.entries(dismissDelete)) {
    test(`[${id}] Hủy xóa bằng ${action}: popup đóng, category vẫn còn, không gọi DELETE`, async ({ adminPage }) => {
      const [name] = await seed(2);
      const app = await openScreen(adminPage);
      await app.scrollUntilAllLoaded();
      const deletes = collectRequests(adminPage, routes.itemApi, HTTP_METHODS.DELETE);
      await app.openDeleteConfirm(name);
      await run(app);
      await expect(app.modal).toBeHidden();
      await expect(app.getNameCell(name)).toBeVisible();
      expect(deletes.length).toBe(0);
    });
  }

  test('[AF400-190] Xác nhận xóa gọi DELETE /gift/category/{id} đúng 1 lần, HTTP 200', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const deletes = collectRequests(adminPage, routes.itemApi, HTTP_METHODS.DELETE);
    const created = await api.findByName(name);
    const [response] = await Promise.all([
      adminPage.waitForResponse((resp) => routes.itemApi.test(resp.url()) && resp.request().method() === HTTP_METHODS.DELETE),
      app.deleteCategory(name),
    ]);
    expect(response.status()).toBe(STATUS.OK);
    expect(deletes.length).toBe(1);
    expect(deletes[0].url()).toContain(String(created.id));
  });

  test('[AF400-191] Xác nhận xóa: popup đóng, toast CMMSG14', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await app.deleteCategory(name);
    await expect(app.modal).toBeHidden();
    await expectToast(app, messages.CMMSG14);
  });

  test('[AF400-192] Xác nhận xóa: dòng biến mất, các dòng còn lại giữ thứ tự', async ({ adminPage }) => {
    const names = await seed(3);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await app.deleteCategory(names[0]);
    await expectToast(app, messages.CMMSG14);
    await expect(app.getRow(names[0])).toHaveCount(0);
    expect(namesAmong(await app.getNames(), names)).toEqual([names[1], names[2]]);
  });

  test('[AF400-193] Xóa category không có gift thành công', async ({ adminPage }) => {
    const names = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await expect(app.getGiftCount(names[1])).toHaveText('0');
    await app.deleteCategory(names[1]);
    await expectToast(app, messages.CMMSG14);
  });

  test('[AF400-194] Xóa category ở giữa: các dòng khác giữ thứ tự tương đối', async ({ adminPage }) => {
    const names = await seed(3);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await app.deleteCategory(names[1]);
    await expectToast(app, messages.CMMSG14);
    expect(namesAmong(await app.getNames(), names)).toEqual([names[0], names[2]]);
  });

  test('[AF400-195] Xóa category ở cuối: các dòng trước giữ nguyên', async ({ adminPage }) => {
    const names = await seed(3);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await app.deleteCategory(names[2]);
    await expectToast(app, messages.CMMSG14);
    expect(namesAmong(await app.getNames(), names)).toEqual([names[0], names[1]]);
  });

  test('[AF400-196] Double-click nút xác nhận chỉ gọi 1 DELETE', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const deletes = collectRequests(adminPage, routes.itemApi, HTTP_METHODS.DELETE);
    await app.openDeleteConfirm(name);
    await app.getModalButton(labels.deleteConfirmButton).dblclick();
    await expectToast(app, messages.CMMSG14);
    expect(deletes.length).toBe(1);
    await expect(app.getToast(messages.CMMSG3)).toHaveCount(0);
  });

  test('[AF400-197] Lỗi 500 khi xóa: toast CMMSG22, category vẫn còn', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await mockResponse(adminPage, routes.itemApi, HTTP_METHODS.DELETE, writeErrorCases.delete500.status);
    await app.deleteCategory(name);
    await expectToast(app, writeErrorCases.delete500.message);
    await expect(app.getNameCell(name)).toBeVisible();
  });

  test('[AF400-198] Mất mạng khi xóa: hiển thị CMMSG8', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await mockAbort(adminPage, routes.itemApi, HTTP_METHODS.DELETE);
    await app.deleteCategory(name);
    await expectToast(app, messages.CMMSG8);
  });

  test('[AF400-199] Xóa category đã bị xóa ở tab khác: CMMSG3, danh sách tải lại, không lỗi 500', async ({ adminPage }) => {
    const names = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await api.removeByNames([names[1]]);
    await app.deleteCategory(names[1]);
    await expectToast(app, messages.CMMSG3);
    await expect(app.getToast(messages.CMMSG1)).toHaveCount(0);
    await expect(app.getRow(names[1])).toHaveCount(0);
    expect(staleCases.delete.id).toBe('AF400-199');
  });

  test('[AF400-200] Gift của category bị xóa về 未設定 ở AF100', async () => {
    test.skip(true, 'Cần category có gift thật bị xóa (không thể rollback qua API) và gift fixture AF200 - ngoài phạm vi, làm thay đổi dữ liệu gift');
  });

  test('[AF400-201] Pulldown AF300 hiển thị 未設定 sau khi xóa category của gift', async () => {
    test.skip(true, 'Cần gift thật thuộc category bị xóa (không thể rollback qua API) - ngoài phạm vi, làm thay đổi dữ liệu gift');
  });

  test('[AF400-202] Sau khi xóa, pulldown AF200 không còn option category đó', async ({ adminPage }) => {
    needPath(af400Env.af200Path, 'AF200_UI_PATH');
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await app.deleteCategory(name);
    await expectToast(app, messages.CMMSG14);
    const probe = new GiftCategoryPulldownProbe(adminPage);
    await probe.open(af400Env.af200Path);
    await expect(probe.getOption(name)).toHaveCount(0);
  });

  test('[AF400-203] Đối soát DB sau khi xóa: không còn gift trỏ tới category đã xóa', async ({ adminPage }) => {
    needDb();
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const created = await api.findByName(name);
    await app.deleteCategory(name);
    await expectToast(app, messages.CMMSG14);
    const db = new AF400Db();
    await db.connect();
    try {
      expect(await db.countGiftsOfCategory(created.id)).toBe(0);
    } finally {
      await db.close();
    }
  });

  test('[AF400-204] Đối soát DB sau khi xóa: gift_category không còn bản ghi (xóa cứng)', async ({ adminPage }) => {
    needDb();
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    const created = await api.findByName(name);
    await app.deleteCategory(name);
    await expectToast(app, messages.CMMSG14);
    const db = new AF400Db();
    await db.connect();
    try {
      expect(await db.countCategoryById(created.id)).toBe(0);
    } finally {
      await db.close();
    }
  });

  test('[AF400-205] sort_order còn lại liên tục, không trùng sau khi xóa (DB)', async ({ adminPage }) => {
    needDb();
    const names = await seed(3);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await app.deleteCategory(names[1]);
    await expectToast(app, messages.CMMSG14);
    const db = new AF400Db();
    await db.connect();
    try {
      const rows = (await db.listCategories()).filter((row) => names.includes(row.name));
      expect(rows.map((row) => row.name)).toEqual([names[0], names[2]]);
      expect(rows[1].sort_order).toBe(rows[0].sort_order + 1);
    } finally {
      await db.close();
    }
  });

  test('[AF400-206] Tạo lại tên category đã xóa: không báo trùng', async ({ adminPage }) => {
    const [name] = await seed(2);
    const app = await openScreen(adminPage);
    await app.scrollUntilAllLoaded();
    await app.deleteCategory(name);
    await expectToast(app, messages.CMMSG14);
    await app.submitCreate(name);
    await expectToast(app, messages.CMMSG12);
    await expect(app.modalError.filter({ hasText: messages.CMMSG57 })).toHaveCount(0);
  });
});

// ===========================================================================
// IV. EMPTY STATE & ERROR HANDLING
// ===========================================================================
test.describe('AF400 - IV. Trạng thái tải và lỗi hệ thống', () => {
  test('[AF400-217] Không hiển thị trạng thái rỗng trong lúc đang tải', async ({ adminPage }) => {
    await delayResponse(adminPage, routes.listApi, HTTP_METHODS.GET);
    const app = new AF400Page(adminPage);
    await app.goto();
    await expect(adminPage.getByText(messages.CMMSG27).or(app.spinner.first()).first()).toBeVisible({ timeout: delays.slowApi });
    await expect(app.rows).toHaveCount(0);
  });

  for (const c of listErrorCases) {
    test(`[${c.id}] Tải danh sách ${c.title}`, async ({ adminPage }) => {
      await mockResponse(adminPage, routes.listApi, HTTP_METHODS.GET, c.status);
      const app = new AF400Page(adminPage);
      await app.goto();
      await expectToast(app, c.message);
      await expect(app.rows).toHaveCount(0);
    });
  }

  test('[AF400-221] Lỗi 401 khi tải danh sách: CMMSG4 và điều hướng về đăng nhập', async ({ adminPage }) => {
    await mockResponse(adminPage, routes.listApi, HTTP_METHODS.GET, STATUS.UNAUTHORIZED);
    const app = new AF400Page(adminPage);
    const seen = watchMessage(adminPage, messages.CMMSG4);
    await app.goto();
    await expect(adminPage).toHaveURL(routes.signInPattern, { timeout: timeouts.pageLoad });
    expect.soft(await seen, 'CMMSG4 được hiển thị trước khi điều hướng').toBe(true);
  });

  test('[AF400-222] Lỗi 403 khi thao tác thêm: hiển thị CMMSG5', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    await mockResponse(adminPage, routes.listApi, HTTP_METHODS.POST, STATUS.FORBIDDEN);
    await app.submitCreate(factories.base('X'));
    await expectToast(app, messages.CMMSG5);
  });

  test('[AF400-223] Mất mạng khi tải danh sách: hiển thị CMMSG8', async ({ adminPage }) => {
    await mockAbort(adminPage, routes.listApi, HTTP_METHODS.GET);
    const app = new AF400Page(adminPage);
    await app.goto();
    await expectToast(app, messages.CMMSG8);
  });

  test('[AF400-224] Phục hồi sau khi có mạng lại: danh sách tải bình thường', async ({ adminPage }) => {
    await mockAbort(adminPage, routes.listApi, HTTP_METHODS.GET);
    const app = new AF400Page(adminPage);
    await app.goto();
    await expectToast(app, messages.CMMSG8);
    await adminPage.unroute(routes.listApi);
    await Promise.all([app.waitListResponse(), adminPage.reload()]);
    await expect(app.rows.first()).toBeVisible({ timeout: waitUi.list });
  });

  test('[AF400-225] FE hiển thị đúng message do BE trả về (CMR06)', async ({ adminPage }) => {
    const app = await openScreen(adminPage);
    const backendError = af400Data.customBackendError();
    await mockResponse(adminPage, routes.listApi, HTTP_METHODS.POST, STATUS.UNPROCESSABLE, backendError);
    await app.submitCreate(factories.base('Y'));
    await expect(app.page.getByText(backendError.detail[0].msg).first()).toBeVisible({ timeout: waitUi.toast });
  });
});

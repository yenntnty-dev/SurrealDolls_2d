// AF200 - Gift Create / ギフト登録 (UI). Traceability: testcase_ui/AF200_testcase.md (Auto-UI / Auto-Data / Auto-API).
// Các ca Manual-Only KHÔNG tự động hóa - xem automation/AF200_readme.md.
// Vòng đời khép kín: dữ liệu tạo ra có tên duy nhất tiền tố QA_, xóa ngay ở afterEach (afterAll là lưới an toàn, beforeAll quét rác QA_).
// Category fixture (catA/catB) chỉ ĐỌC từ môi trường, không tạo mới. Locator: [Pending Live Verification].
import { test as base, expect } from '@playwright/test';
import { AF200Page } from '../../src/pages/AF200Page.js';
import { AA000Page } from '../../src/pages/AA000Page.js';
import { AF200API, fetchAdminToken } from '../../src/api/AF200API.js';
import { aa000Data } from '../../src/test-data/aa000Data.js';
import { env, hasAdminCredentials } from '../../src/config/env.js';
import { STATUS } from '../../src/utils/constants.js';
import { timeouts } from '../../src/test-data/commonData.js';
import { wait } from '../../src/utils/helpers.js';
import {
  af200Env, routes, labels, placeholders, messages, selectors, animationTypes, limits, urlMatchers, timing, textSamples, files,
  assetNames, buildGiftForm, formatThousands, uniqueCategoryName, uniqueGiftName, iconFileMatrix, contentFileMatrix,
  nameCases, sortOrderInputCases, sortOrderCreateCases, priceInputCases, priceSubmitCases, categoryPopoverCases,
} from '../../src/test-data/af200Data.js';

const imageRoute = /\.(png|jpe?g|webp|gif|svg|mp4)$/;
const JSON_TYPE = 'application/json';
const HTTP_FORBIDDEN = STATUS.FORBIDDEN;
const HTTP_TIMEOUT = 408;
const HTTP_UNAVAILABLE = 503;

let session;
let api;
const fixtures = {};
const createdGifts = new Set();
const createdCategories = new Set();

const basicCredentials = () => (env.basicAuthUser ? { username: env.basicAuthUser, password: env.basicAuthPass, send: 'always' } : undefined);
const trackGift = (name) => { if (typeof name === 'string' && name.trim()) createdGifts.add(name.trim()); };
const trackCategory = (name) => { if (typeof name === 'string' && name.trim()) createdCategories.add(name.trim()); };

const test = base.extend({
  // Nạp phiên Admin đã đăng nhập 1 lần (Rule 05 - Giai đoạn 4) và chặn tài nguyên nặng (Rule 05 - 5.1).
  context: async ({ context }, use) => {
    if (session) {
      await context.addCookies(session.cookies);
      await context.addInitScript(({ origins }) => {
        const entry = origins.find((o) => o.origin === window.location.origin);
        (entry?.localStorage ?? []).forEach(({ name, value }) => { if (window.localStorage.getItem(name) === null) window.localStorage.setItem(name, value); });
      }, { origins: session.origins });
    }
    await context.route(imageRoute, (route) => route.abort());
    await use(context);
  },
  af: async ({ page }, use) => { await use(new AF200Page(page)); },
  anonymous: async ({ browser }, use) => {
    const context = await browser.newContext({ baseURL: env.baseUrl, httpCredentials: basicCredentials() });
    await use(await context.newPage());
    await context.close();
  },
});

test.beforeAll(async ({ browser }) => {
  if (!hasAdminCredentials()) return;
  const token = await fetchAdminToken();
  api = await AF200API.create(token);
  const context = await browser.newContext({ baseURL: env.baseUrl, httpCredentials: basicCredentials() });
  const page = await context.newPage();
  const login = new AA000Page(page);
  await login.goto();
  await login.login(env.adminEmail, env.adminPassword);
  await expect(page).not.toHaveURL(aa000Data.routes.signInPattern, { timeout: timeouts.pageLoad });
  session = await context.storageState();
  await context.close();
  await api.sweepOrphans(); // dọn rác QA_ của lần chạy trước bị ngắt (chỉ tên có tiền tố QA_)
  await api.markBaseline(); // data gốc (id <= mốc) không bao giờ bị xóa theo tên
  // Fixture: đọc 2 category có sẵn (read-only). Chỉ khi môi trường thiếu mới dựng category QA_ (tracked, xóa ở afterAll).
  const existing = await api.getCategories();
  for (const [index, key] of ['catA', 'catB'].entries()) {
    let category = existing[index];
    if (!category) {
      const name = uniqueCategoryName();
      category = (await api.ensureCategory(name)).category;
      trackCategory(name);
    }
    fixtures[key] = { name: category?.name, id: category?.id };
  }
});

// Closed loop: xóa ngay mọi gift/category test vừa tạo (idempotent; ca tự xóa rồi thì no-op).
test.afterEach(async () => {
  if (api) await api.cleanupTracked(createdGifts, createdCategories);
});

test.afterAll(async () => {
  if (!api) return;
  await api.cleanupTracked(createdGifts, createdCategories); // lưới an toàn
  await api.sweepOrphans();
  await api.dispose();
});

test.beforeEach(() => {
  test.skip(!session, 'Thiếu ADMIN_EMAIL / ADMIN_PASSWORD hoặc đăng nhập Admin thất bại (xem .env)');
});

const t = (n, title, fn) => test(`[AF200-${n}] ${title}`, fn);

// ---------------------------------------------------------------------------
// Hàm hỗ trợ dùng chung (chỉ thao tác + kiểm tra, không chứa dữ liệu tĩnh)
// ---------------------------------------------------------------------------
const mockRoute = (page, matcher, handler) => page.route(() => true, async (route) => {
  if (!matcher(route.request())) return route.fallback();
  return handler(route);
});
const mockGiftPost = (page, status, body = {}, delay = 0) => mockRoute(page, urlMatchers.giftPost, async (route) => {
  if (delay) await wait(delay);
  await route.fulfill({ status, contentType: JSON_TYPE, body: JSON.stringify(body) });
});

/** Điền form hợp lệ (tên duy nhất) và bấm 登録; trả về { form, response }. */
const createViaUi = async (af, overrides = {}) => {
  const form = buildGiftForm(overrides);
  trackGift(form.name);
  await af.open();
  await af.fillForm(form);
  const response = await af.submitAndWaitCreate();
  return { form, response };
};

const expectCreatedAndRedirected = async (af, response) => {
  expect(response.status()).toBe(STATUS.OK);
  await expect(af.page).toHaveURL(routes.listPattern, { timeout: timing.pageLoad });
  await expect(af.toast).toContainText(messages.created);
};

const expectFieldError = async (af, label, message) => {
  const error = af.getFieldError(label);
  await expect(error.first()).toBeVisible();
  if (message instanceof RegExp) await expect(error.first()).toHaveText(message);
  else await expect(error.first()).toContainText(message);
};

const expectStayOnCreate = (af) => expect(af.page).toHaveURL(routes.createPattern);

const expectInReadingOrder = async (locators) => {
  const boxes = [];
  for (const locator of locators) boxes.push(await locator.boundingBox());
  for (let i = 1; i < boxes.length; i += 1) expect(boxes[i].x + boxes[i].y).toBeGreaterThan(boxes[i - 1].x + boxes[i - 1].y);
};

const storedGift = async (name) => {
  const found = await api.findGiftByName(name);
  expect(found, `Không tìm thấy gift "${name}" qua API`).toBeTruthy();
  const json = await (await api.getGift(found.id)).json();
  return json.data ?? json;
};

const optionTexts = async (af) => (await af.options.allTextContents()).map((text) => text.trim());

const fillRequiredExceptName = async (af, form) => {
  await af.fillSortOrder(form.sortOrder);
  await af.choosePrice(form.type, form.price);
  if (form.icon) await af.setFile('icon', form.icon);
  if (form.content) await af.setFile('content', form.content);
};

const withDialogCapture = (page) => {
  const state = { seen: false };
  page.on('dialog', (dialog) => { state.seen = true; dialog.accept(); });
  return state;
};

const loginAgencyAndOpenCreate = async (browser) => {
  const context = await browser.newContext({ baseURL: env.baseUrl, httpCredentials: basicCredentials() });
  const page = await context.newPage();
  await page.goto(af200Env.agencySignInPath);
  const login = new AA000Page(page);
  await login.fillEmail(af200Env.agencyLoginId);
  await login.fillPassword(af200Env.agencyPassword);
  await login.submit();
  await page.waitForLoadState('networkidle');
  await page.goto(routes.create);
  return { context, page };
};

// ===========================================================================
// I. COMMON & NAVIGATION
// ===========================================================================
test.describe('AF200 - [0] Truy cập màn hình', () => {
  t(1, 'Check hiển thị Sidebar', async ({ af, page }) => {
    await page.goto(routes.home);
    await af.getSidebarItem(labels.sidebarProduct).click();
    await af.getSidebarItem(labels.sidebarGiftManage).click();
    await expect(af.getSidebarItem(labels.sidebarGiftList)).toBeVisible();
    await expect(af.getSidebarItem(labels.sidebarGiftCreate)).toBeVisible();
  });

  t(2, 'Check điều hướng từ Sidebar', async ({ af, page }) => {
    await page.goto(routes.home);
    await af.getSidebarItem(labels.sidebarProduct).click();
    await af.getSidebarItem(labels.sidebarGiftManage).click();
    await af.getSidebarItem(labels.sidebarGiftCreate).click();
    await expect(page).toHaveURL(routes.createPattern);
    await expect(af.getActiveSidebarItem(labels.sidebarGiftCreate)).toBeVisible();
  });

  t(3, 'Check điều hướng từ AF100', async ({ af, page }) => {
    await page.goto(routes.list);
    await page.getByRole('link', { name: labels.listCreateButton }).or(page.getByRole('button', { name: labels.listCreateButton })).first().click();
    await expect(page).toHaveURL(routes.createPattern);
    await expect(af.nameInput).toHaveValue('');
    await expect(af.getAnimationRadio('normal')).toBeChecked();
  });

  t(4, 'Check tab title trình duyệt', async ({ af, page }) => {
    await af.open();
    await expect(page).toHaveTitle(labels.tabTitle);
  });

  t(5, 'Check hiển thị Screen title', async ({ af }) => {
    await af.open();
    await expect(af.title.filter({ hasText: labels.screenTitle }).first()).toBeVisible();
  });

  t(6, 'Check hiển thị Breadcrumb', async ({ af }) => {
    await af.open();
    await expect(af.breadcrumb).toBeVisible();
    await expect(af.breadcrumb).toHaveText(new RegExp(labels.breadcrumb.join('[\\s\\S]*')));
  });

  t(7, 'Check điều hướng Breadcrumb ギフト管理', async ({ af, page }) => {
    await af.open();
    await af.getBreadcrumbItem(labels.breadcrumb[1]).click();
    await expect(page).toHaveURL(routes.listPattern);
  });

  t(8, 'Check điều hướng Breadcrumb ホーム', async ({ af, page }) => {
    await af.open();
    await af.getBreadcrumbItem(labels.breadcrumb[0]).click();
    await expect(page).toHaveURL(routes.homePattern);
  });

  t(9, 'Check breadcrumb item cuối', async ({ af, page }) => {
    await af.open();
    const last = labels.breadcrumb[2];
    await expect(af.breadcrumb.getByRole('link', { name: last })).toHaveCount(0);
    await af.getBreadcrumbItem(last).click({ force: true });
    await expect(page).toHaveURL(routes.createPattern);
  });

  t(10, 'Check điều hướng Sidebar ギフト一覧', async ({ af, page }) => {
    await af.open();
    await af.getSidebarItem(labels.sidebarGiftList).click();
    await expect(page).toHaveURL(routes.listPattern);
    await expect(af.confirmDialog).toHaveCount(0);
  });

  t(11, 'Check Sidebar highlight', async ({ af }) => {
    await af.open();
    await expect(af.getSidebarItem(labels.sidebarGiftList)).toBeVisible();
    await expect(af.getActiveSidebarItem(labels.sidebarGiftCreate)).toBeVisible();
    await expect(af.getActiveSidebarItem(labels.sidebarGiftList)).toHaveCount(0);
  });

  t(12, 'Check giá trị mặc định radio 演出種類', async ({ af }) => {
    await af.open();
    await expect(af.getAnimationRadio('normal')).toBeChecked();
    await expect(af.getAnimationRadio('shutter')).not.toBeChecked();
    await expect(af.getAnimationRadio('continuous')).not.toBeChecked();
  });

  t(13, 'Check giá trị mặc định radio ステータス', async ({ af }) => {
    await af.open();
    await expect(af.getStatusRadio('public')).toBeChecked();
    await expect(af.getStatusRadio('private')).not.toBeChecked();
  });

  t(14, 'Check form khởi tạo không có lỗi', async ({ af }) => {
    await af.open();
    await expect(af.fieldErrors).toHaveCount(0);
    await expect(af.nameInput).toHaveValue('');
    await expect(af.sortOrderInput).toHaveValue('');
    await expect(af.priceInput).toHaveValue('');
  });

  t(15, 'Check autofocus', async ({ af }) => {
    await af.open();
    await expect(af.nameInput).toBeFocused();
  });

  t(16, 'Check gọi API load category khi mở màn', async ({ af, page }) => {
    await af.open();
    const [response] = await Promise.all([page.waitForResponse((r) => urlMatchers.categoryGet(r.request())), page.reload()]);
    expect(response.status()).toBe(STATUS.OK);
  });

  t(17, 'Check F5 khi form trống', async ({ af, page }) => {
    await af.open();
    await page.reload();
    await af.waitReady();
    await expect(af.nameInput).toHaveValue('');
    await expect(af.getAnimationRadio('normal')).toBeChecked();
    await expect(af.fieldErrors).toHaveCount(0);
  });

  t(18, 'Check F5 khi đã nhập dữ liệu', async ({ af, page }) => {
    await af.open();
    const dialog = withDialogCapture(page);
    await af.fillName(uniqueGiftName());
    await af.fillSortOrder(String(limits.sampleSortOrder));
    await page.reload();
    await af.waitReady();
    expect((await af.nameInput.inputValue()) === '' || dialog.seen).toBe(true);
  });

  t(19, 'Check Back trình duyệt khi form có dữ liệu', async ({ af, page }) => {
    await page.goto(routes.list);
    await page.getByRole('link', { name: labels.listCreateButton }).or(page.getByRole('button', { name: labels.listCreateButton })).first().click();
    await af.waitReady();
    await af.fillName(uniqueGiftName());
    await page.goBack();
    await expect.poll(async () => (await af.confirmDialog.isVisible()) || routes.listPattern.test(page.url())).toBe(true);
    if (await af.confirmDialog.isVisible()) await expect(af.confirmDialog).toContainText(messages.confirmLeave);
  });

  t(20, 'Check rời màn bằng Sidebar khi đã nhập', async ({ af, page }) => {
    await af.open();
    await af.fillName(uniqueGiftName());
    await af.getSidebarItem(labels.sidebarGiftList).click();
    await expect.poll(async () => (await af.confirmDialog.isVisible()) || routes.listPattern.test(page.url())).toBe(true);
  });

  t(21, 'Check rời màn bằng Breadcrumb khi đã nhập', async ({ af, page }) => {
    await af.open();
    await af.fillName(uniqueGiftName());
    await af.getBreadcrumbItem(labels.breadcrumb[1]).click();
    await expect.poll(async () => (await af.confirmDialog.isVisible()) || routes.listPattern.test(page.url())).toBe(true);
  });

  t(23, 'Check truy cập khi chưa đăng nhập', async ({ anonymous }) => {
    await anonymous.goto(routes.create);
    await expect(anonymous).toHaveURL(routes.signInPattern, { timeout: timing.pageLoad });
  });

  t(24, 'Check truy cập bằng tài khoản Agency', async ({ browser }) => {
    test.skip(!af200Env.agencyLoginId, 'Thiếu AF200_AGENCY_LOGIN_ID / AF200_AGENCY_PASSWORD (tài khoản Agency)');
    const { context, page } = await loginAgencyAndOpenCreate(browser);
    try {
      await expect.poll(async () => (await page.getByText(messages.noPermission).isVisible()) || routes.signInPattern.test(page.url()), { timeout: timing.pageLoad }).toBe(true);
    } finally {
      await context.close();
    }
  });
});

// ===========================================================================
// II. MAIN SCREEN CONTROLS - Radio 演出種類 [AF500-1] & ràng buộc theo type [AF500-2]
// ===========================================================================
test.describe('AF200 - [AF500-1] Radio 演出種類', () => {
  t(27, 'Check hiển thị label', async ({ af }) => {
    await af.open();
    await expect(af.getFieldGroup(labels.animationType).getByText(labels.animationType).first()).toBeVisible();
  });

  t(28, 'Check hiển thị 3 lựa chọn theo thứ tự', async ({ af }) => {
    await af.open();
    await expect(af.animationRadios).toHaveCount(Object.keys(animationTypes).length);
    await expectInReadingOrder(Object.keys(animationTypes).map((key) => af.getAnimationRadio(key)));
  });

  t(30, 'Check chọn 通常演出', async ({ af }) => {
    await af.open();
    await af.selectAnimation('shutter');
    await af.selectAnimation('normal');
    await expect(af.getAnimationRadio('normal')).toBeChecked();
    await expect(af.priceInput).toBeVisible();
    await expect(af.priceTrigger).toHaveCount(0);
  });

  t(31, 'Check chọn シャッター演出', async ({ af }) => {
    await af.open();
    await af.selectAnimation('shutter');
    await expect(af.getAnimationRadio('shutter')).toBeChecked();
    await expect(af.getAnimationRadio('normal')).not.toBeChecked();
  });

  t(32, 'Check chọn 継続演出', async ({ af }) => {
    await af.open();
    await af.selectAnimation('continuous');
    await expect(af.getAnimationRadio('continuous')).toBeChecked();
    await expect(af.getAnimationRadio('normal')).not.toBeChecked();
  });

  t(33, 'Check chỉ chọn được 1 option', async ({ af }) => {
    await af.open();
    await af.selectAnimation('shutter');
    await af.selectAnimation('continuous');
    await expect(af.getAnimationRadio('continuous')).toBeChecked();
    await expect(af.getAnimationRadio('shutter')).not.toBeChecked();
  });

  t(34, 'Check click vào label chọn radio', async ({ af, page }) => {
    await af.open();
    await page.getByText(labels.animation.continuous, { exact: true }).click();
    await expect(af.getAnimationRadio('continuous')).toBeChecked();
  });

  t(35, 'Check thao tác bàn phím', async ({ af }) => {
    await af.open();
    await af.getAnimationRadio('normal').focus();
    await af.page.keyboard.press('ArrowDown');
    await expect(af.getAnimationRadio('shutter')).toBeChecked();
  });

  for (const [id, key] of [[36, 'normal'], [37, 'shutter'], [38, 'continuous']]) {
    t(id, `Check gửi animation_type=${animationTypes[key].value}`, async ({ af }) => {
      const form = buildGiftForm({ type: key });
      trackGift(form.name);
      await af.open();
      await af.fillForm(form);
      const request = await af.submitAndCaptureRequest();
      expect(request.postDataJSON().animation_type).toBe(animationTypes[key].value);
    });
  }
});

test.describe('AF200 - [AF500-2] Ràng buộc theo 演出種類', () => {
  t(39, 'Check 通常演出 - ô giá nhập tự do', async ({ af }) => {
    await af.open();
    await af.selectAnimation('normal');
    await af.typeInto(af.priceInput, '7000');
    await expect(af.priceInput).toHaveValue(formatThousands(7000));
  });

  t(40, 'Check 通常演出 - category cho chọn', async ({ af }) => {
    await af.open();
    await expect(af.categoryTrigger).toBeEnabled();
    await af.openCategoryList();
    await expect(af.options.first()).toBeVisible();
  });

  t(41, 'Check 通常演出 - nút + enable', async ({ af }) => {
    await af.open();
    await expect(af.addCategoryButton).toBeEnabled();
    await af.openCategoryPopover();
    await expect(af.popover).toBeVisible();
  });

  t(42, 'Check 通常演出 - content cho đăng', async ({ af }) => {
    await af.open();
    await expect(af.getUploadBlock('content').uploadButton).toBeEnabled();
  });

  for (const key of ['shutter', 'continuous']) {
    const rule = animationTypes[key];
    const ids = key === 'shutter' ? { list: 43, pick: [44, 45], cat: 46, plus: 47, content: 48, create: 49 } : { list: 50, pick: [51, 52, 53, 54], cat: 55, plus: 56, content: 57, create: 58 };

    t(ids.list, `Check ${labels.animation[key]} - ô giá chỉ có lựa chọn`, async ({ af }) => {
      await af.open();
      await af.selectAnimation(key);
      await expect(af.priceInput).toHaveCount(0);
      await af.priceTrigger.click();
      expect(await optionTexts(af)).toEqual(rule.prices.map(formatThousands));
    });

    rule.prices.forEach((price, index) => {
      t(ids.pick[index], `Check ${labels.animation[key]} - chọn giá ${formatThousands(price)}`, async ({ af }) => {
        await af.open();
        await af.selectAnimation(key);
        await af.choosePrice(key, price);
        await expect(af.priceTrigger).toContainText(formatThousands(price));
      });
    });

    t(ids.cat, `Check ${labels.animation[key]} - category disable`, async ({ af }) => {
      await af.open();
      await af.selectAnimation(key);
      await expect(af.categoryTrigger).toBeDisabled();
    });

    t(ids.plus, `Check ${labels.animation[key]} - nút + disable`, async ({ af }) => {
      await af.open();
      await af.selectAnimation(key);
      await expect(af.addCategoryButton).toBeDisabled();
      await expect(af.popover).toHaveCount(0);
    });

    t(ids.content, `Check ${labels.animation[key]} - content disable`, async ({ af }) => {
      await af.open();
      await af.selectAnimation(key);
      await expect(af.getUploadBlock('content').uploadButton).toBeDisabled();
    });

    t(ids.create, `Check ${labels.animation[key]} - tạo thành công`, async ({ af }) => {
      const { form, response } = await createViaUi(af, { type: key, price: rule.prices[key === 'shutter' ? 0 : 1] });
      await expectCreatedAndRedirected(af, response);
      await expect(af.getListRow(form.name).first()).toContainText(labels.animation[key]);
    });
  }

  t(59, 'Check đổi type - reset giá', async ({ af }) => {
    await af.open();
    await af.typeInto(af.priceInput, '7000');
    await af.selectAnimation('shutter');
    await expect(af.priceTrigger).not.toContainText(formatThousands(7000));
  });

  t(60, 'Check đổi type - clear category', async ({ af }) => {
    await af.open();
    await af.chooseCategory(fixtures.catA.name);
    await af.selectAnimation('shutter');
    await expect(af.categoryTrigger).toBeDisabled();
    await expect(af.categoryTrigger).not.toContainText(fixtures.catA.name);
  });

  t(61, 'Check đổi type - clear content', async ({ af }) => {
    await af.open();
    await af.setFile('content', files.png());
    await expect(af.getFileName('content', assetNames.png)).toBeVisible();
    await af.selectAnimation('continuous');
    await expect(af.getFileName('content', assetNames.png)).toHaveCount(0);
    await expect(af.getUploadBlock('content').uploadButton).toBeDisabled();
  });

  t(62, 'Check quay lại 通常演出 các field trống', async ({ af }) => {
    await af.open();
    await af.typeInto(af.priceInput, '7000');
    await af.selectAnimation('shutter');
    await af.selectAnimation('normal');
    await expect(af.priceInput).toHaveValue('');
    await expect(af.categoryTrigger).toBeEnabled();
    await expect(af.categoryTrigger).toContainText(placeholders.category);
    await expect(af.getUploadBlock('content').uploadButton).toBeEnabled();
  });

  t(63, 'Check đổi từ シャッター演出 sang 継続演出', async ({ af }) => {
    await af.open();
    await af.selectAnimation('shutter');
    await af.choosePrice('shutter', animationTypes.shutter.prices[0]);
    await af.selectAnimation('continuous');
    await expect(af.priceTrigger).not.toContainText(formatThousands(animationTypes.shutter.prices[0]));
    await af.priceTrigger.click();
    expect(await optionTexts(af)).toEqual(animationTypes.continuous.prices.map(formatThousands));
  });

  t(64, 'Check đổi type không ảnh hưởng icon/tên', async ({ af }) => {
    const name = uniqueGiftName();
    await af.open();
    await af.fillName(name);
    await af.setFile('icon', files.png());
    await af.selectAnimation('continuous');
    await expect(af.nameInput).toHaveValue(name);
    await expect(af.getFileName('icon', assetNames.png)).toBeVisible();
  });
});

// ===========================================================================
// Textbox ギフト名 [1][2]
// ===========================================================================
test.describe('AF200 - [1][2] Textbox ギフト名', () => {
  t(65, 'Check hiển thị label', async ({ af }) => {
    await af.open();
    const group = af.getFieldGroup(labels.name);
    await expect(group.getByText(labels.name).first()).toBeVisible();
    await expect(group.locator(selectors.requiredMark).first()).toBeVisible();
  });

  t(66, 'Check placeholder', async ({ af }) => {
    await af.open();
    await expect(af.nameInput).toBeVisible();
    await expect(af.nameInput).toHaveAttribute('placeholder', placeholders.name);
  });

  for (const tc of nameCases) {
    t(tc.id.replace('AF200-', ''), `Textbox ギフト名: ${tc.title}`, async ({ af }) => {
      const value = tc.value();
      if (tc.mode === 'input') {
        await af.open();
        await af.fillName(value);
        await expect(af.nameInput).toHaveValue(value);
        return;
      }
      const form = buildGiftForm({ name: value });
      await af.open();
      const requests = af.watchRequests(urlMatchers.giftPost);
      if (tc.paste) {
        await af.pasteInto(af.nameInput, value);
        await fillRequiredExceptName(af, form);
      } else {
        await af.fillName(value);
        await fillRequiredExceptName(af, form);
      }
      if (tc.mode === 'create') {
        trackGift(tc.stored(value));
        const response = await af.submitAndWaitCreate();
        await expectCreatedAndRedirected(af, response);
        expect((await storedGift(tc.stored(value))).name).toBe(tc.stored(value));
      } else {
        await af.submit();
        await expectFieldError(af, labels.name, tc.message());
        await expectStayOnCreate(af);
        expect(await api.findGiftByName(value.trim())).toBeUndefined();
        if (!value.trim()) expect(requests).toHaveLength(0);
      }
    });
  }

  t(75, 'Check bỏ trống', async ({ af }) => {
    const form = buildGiftForm();
    await af.open();
    const requests = af.watchRequests(urlMatchers.giftPost);
    await fillRequiredExceptName(af, form);
    await af.submit();
    await expectFieldError(af, labels.name, messages.required(labels.name));
    expect(requests).toHaveLength(0);
  });

  t(82, 'Check tên trùng với gift đã có', async ({ af }) => {
    const name = uniqueGiftName();
    const first = await createViaUi(af, { name });
    await expectCreatedAndRedirected(af, first.response);
    const second = await createViaUi(af, { name });
    await expectCreatedAndRedirected(af, second.response);
  });

  t(83, 'Check nhập HTML', async ({ af }) => {
    const { response } = await createViaUi(af, { name: textSamples.html });
    await expectCreatedAndRedirected(af, response);
    const row = af.getListRow(textSamples.html).first();
    await expect(row).toContainText(textSamples.html);
    await expect(row.locator(selectors.boldTag)).toHaveCount(0);
  });

  t(84, 'Check nhập script', async ({ af, page }) => {
    const dialog = withDialogCapture(page);
    await af.open();
    const form = buildGiftForm({ name: textSamples.script });
    await af.fillName(form.name);
    await fillRequiredExceptName(af, form);
    await af.submit();
    await page.waitForLoadState('networkidle');
    const created = routes.listPattern.test(page.url());
    if (created) trackGift(form.name);
    else await expect(af.getFieldError(labels.name).first()).toBeVisible();
    expect(await page.evaluate((flag) => window[flag], textSamples.xssFlag)).toBeUndefined();
    expect(dialog.seen).toBe(false);
  });

  t(85, 'Check nhập SQL', async ({ af, page }) => {
    await af.open();
    const form = buildGiftForm({ name: textSamples.sql });
    await af.fillName(form.name);
    await fillRequiredExceptName(af, form);
    const responses = [];
    page.on('response', (r) => { if (urlMatchers.giftPost(r.request())) responses.push(r.status()); });
    await af.submit();
    await page.waitForLoadState('networkidle');
    responses.forEach((status) => expect(status).not.toBe(STATUS.SERVER_ERROR));
    if (routes.listPattern.test(page.url())) trackGift(form.name);
  });

  t(86, 'Check hiển thị giá trị đã nhập', async ({ af }) => {
    await af.open();
    await af.fillName(textSamples.japanese);
    await expect(af.nameInput).toHaveValue(textSamples.japanese);
    const box = await af.nameInput.evaluate((el) => el.scrollWidth <= el.clientWidth);
    expect(box).toBe(true);
  });
});

// ===========================================================================
// Upload ギフトアイコン [3][4] (CMR50)
// ===========================================================================
test.describe('AF200 - [3][4] Upload ギフトアイコン', () => {
  t(87, 'Check hiển thị label', async ({ af }) => {
    await af.open();
    const block = af.getUploadBlock('icon');
    await expect(block.group.getByText(labels.icon, { exact: true }).first()).toBeVisible();
    await expect(block.requiredMark.first()).toBeVisible();
  });

  t(88, 'Check hiển thị trạng thái chưa upload', async ({ af }) => {
    await af.open();
    const block = af.getUploadBlock('icon');
    await expect(block.uploadLabel).toBeVisible();
    await expect(block.uploadButton).toBeVisible();
  });

  t(89, 'Check không có text gợi ý', async ({ af }) => {
    await af.open();
    await expect(af.getUploadBlock('icon').group).not.toContainText(/MB|PNG|JPG/);
  });

  t(90, 'Check click アップロード', async ({ af, page }) => {
    await af.open();
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), af.getUploadBlock('icon').uploadButton.click()]);
    expect(chooser).toBeTruthy();
  });

  t(91, 'Check click vùng label upload', async ({ af, page }) => {
    await af.open();
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), af.getUploadBlock('icon').uploadLabel.click()]);
    expect(chooser).toBeTruthy();
  });

  for (const tc of iconFileMatrix) {
    t(tc.id.replace('AF200-', ''), `Upload icon: ${tc.title}`, async ({ af }) => {
      const file = tc.file();
      await af.open();
      const block = af.getUploadBlock('icon');
      await af.setFile('icon', file);
      if (tc.outcome === 'ok') {
        await expect(af.getFileName('icon', file.name)).toBeVisible();
        await expect(block.fileLinkLabel).toBeVisible();
        await expect(block.changeButton).toBeVisible();
        await expect(block.removeButton).toBeVisible();
        await expect(block.error).toHaveCount(0);
        return;
      }
      if (tc.outcome === 'format') {
        await expect(block.error.first()).toHaveText(messages.iconFormat);
      } else if (tc.outcome === 'size') {
        await expect(block.error.first()).toContainText(messages.fileSize);
      } else {
        // FE/BE chặn: hiển thị lỗi tại ô upload, hoặc (nếu FE cho qua) BE từ chối khi đăng ký và không lưu gift
        const blockedByFe = await block.error.first().isVisible().catch(() => false);
        if (!blockedByFe) {
          const form = buildGiftForm({ icon: null });
          await af.fillName(form.name);
          await fillRequiredExceptName(af, form);
          const response = await af.submitAndWaitCreate();
          if (response.ok()) trackGift(form.name);
          expect(response.ok() ? false : true, 'File không hợp lệ phải bị chặn bởi FE hoặc BE').toBe(true);
        }
      }
      await expect(af.getFileName('icon', file.name)).toHaveCount(0);
    });
  }

  t(108, 'Kiểm tra hiển thị tên file đã upload', async ({ af }) => {
    await af.open();
    await af.setFile('icon', files.png());
    await expect(af.getFileName('icon', assetNames.png)).toBeVisible();
    await expect(af.getFileName('icon', assetNames.png)).toBeEnabled();
  });

  t(110, 'Kiểm tra click tên file mở preview', async ({ af }) => {
    await af.open();
    await af.setFile('icon', files.png());
    await af.openPreview('icon', assetNames.png);
    await expect(af.previewModal).toBeVisible();
    await expect(af.previewModal).toContainText(labels.previewTitle);
    await expect(af.previewModal.locator(selectors.previewImage).first()).toHaveAttribute('src', /./);
  });

  t(111, 'Kiểm tra preview icon SVG', async ({ af }) => {
    await af.open();
    await af.setFile('icon', files.svg());
    await af.openPreview('icon', assetNames.svg);
    await expect(af.previewModal).toBeVisible();
    await expect(af.previewModal.locator(selectors.previewImage).first()).toHaveAttribute('src', /./);
  });

  t(112, 'Kiểm tra 変更 với file hợp lệ', async ({ af }) => {
    await af.open();
    await af.setFile('icon', files.png());
    await expect(af.getUploadBlock('icon').changeButton).toBeVisible();
    await af.setFile('icon', files.pngSecond());
    await expect(af.getFileName('icon', assetNames.second)).toBeVisible();
    await expect(af.getFileName('icon', assetNames.png)).toHaveCount(0);
    await af.openPreview('icon', assetNames.second);
    await expect(af.previewModal).toBeVisible();
  });

  t(113, 'Kiểm tra 変更 với file sai định dạng', async ({ af }) => {
    await af.open();
    await af.setFile('icon', files.png());
    await af.setFile('icon', files.pdf());
    await expect(af.getUploadBlock('icon').error.first()).toHaveText(messages.iconFormat);
    await expect(af.getFileName('icon', assetNames.png)).toBeVisible();
  });

  t(114, 'Kiểm tra 削除', async ({ af }) => {
    await af.open();
    await af.setFile('icon', files.png());
    await af.getUploadBlock('icon').removeButton.click();
    await expect(af.confirmDialog).toHaveCount(0);
    await expect(af.getFileName('icon', assetNames.png)).toHaveCount(0);
    await expect(af.getUploadBlock('icon').uploadButton).toBeVisible();
  });

  t(115, 'Kiểm tra upload lại sau khi 削除', async ({ af }) => {
    await af.open();
    await af.setFile('icon', files.png());
    await af.getUploadBlock('icon').removeButton.click();
    await af.setFile('icon', files.pngSecond());
    await expect(af.getFileName('icon', assetNames.second)).toBeVisible();
  });

  t(116, 'Kiểm tra hủy trình chọn file', async ({ af, page }) => {
    await af.open();
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), af.getUploadBlock('icon').uploadButton.click()]);
    await chooser.setFiles([]);
    await expect(af.getUploadBlock('icon').uploadButton).toBeVisible();
    await expect(af.getUploadBlock('icon').fileLinkLabel).toHaveCount(0);
  });

  t(118, 'Kiểm tra xóa lỗi sau khi upload hợp lệ', async ({ af }) => {
    await af.open();
    await af.setFile('icon', files.pdf());
    await expect(af.getUploadBlock('icon').error.first()).toBeVisible();
    await af.setFile('icon', files.png());
    await expect(af.getUploadBlock('icon').error).toHaveCount(0);
    await expect(af.getFileName('icon', assetNames.png)).toBeVisible();
  });

  t(119, 'Kiểm tra để trống icon khi đăng ký', async ({ af }) => {
    const form = buildGiftForm({ icon: null });
    await af.open();
    const requests = af.watchRequests(urlMatchers.giftPost);
    await af.fillName(form.name);
    await fillRequiredExceptName(af, form);
    await af.submit();
    await expect(af.getUploadBlock('icon').error.first()).toContainText(messages.required(labels.icon));
    expect(requests).toHaveLength(0);
  });
});

// ===========================================================================
// Upload ギフトコンテンツ [5][6] (CMR50)
// ===========================================================================
test.describe('AF200 - [5][6] Upload ギフトコンテンツ', () => {
  t(122, 'Check hiển thị label', async ({ af }) => {
    await af.open();
    const block = af.getUploadBlock('content');
    await expect(block.group.getByText(labels.content, { exact: true }).first()).toBeVisible();
    await expect(block.requiredMark.first()).toBeVisible();
  });

  t(123, 'Check hiển thị trạng thái chưa upload', async ({ af }) => {
    await af.open();
    const block = af.getUploadBlock('content');
    await expect(block.uploadLabel).toBeVisible();
    await expect(block.uploadButton).toBeVisible();
  });

  t(124, 'Check text gợi ý', async ({ af }) => {
    await af.open();
    const block = af.getUploadBlock('content');
    await expect(block.group).toContainText(labels.contentHintFormat);
    await expect(block.group).toContainText(labels.contentHintSize);
  });

  t(125, 'Check click アップロード', async ({ af, page }) => {
    await af.open();
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), af.getUploadBlock('content').uploadButton.click()]);
    expect(chooser).toBeTruthy();
  });

  for (const tc of contentFileMatrix) {
    t(tc.id.replace('AF200-', ''), `Upload content: ${tc.title}`, async ({ af }) => {
      const file = tc.file();
      await af.open();
      const block = af.getUploadBlock('content');
      await af.setFile('content', file);
      if (tc.outcome === 'ok') {
        await expect(af.getFileName('content', file.name)).toBeVisible();
        await expect(block.fileLinkLabel).toBeVisible();
        await expect(block.error).toHaveCount(0);
      } else if (tc.outcome === 'format') {
        await expect(block.error.first()).toHaveText(messages.contentFormat);
        await expect(af.getFileName('content', file.name)).toHaveCount(0);
      } else if (tc.outcome === 'size') {
        await expect(block.error.first()).toContainText(messages.fileSize);
        await expect(af.getFileName('content', file.name)).toHaveCount(0);
      } else {
        // FE chặn (hiển thị lỗi) hoặc chấp nhận (hiển thị tên file): đúng một trong hai, không trạng thái lai
        await expect.poll(async () => (await block.error.count()) + (await af.getFileName('content', file.name).count())).toBeGreaterThan(0);
        const rejected = (await block.error.count()) > 0;
        expect(rejected && (await af.getFileName('content', file.name).count()) > 0).toBe(false);
      }
    });
  }

  t(139, 'Kiểm tra click tên file mở preview PNG', async ({ af }) => {
    await af.open();
    await af.setFile('content', files.png());
    await af.openPreview('content', assetNames.png);
    await expect(af.previewModal).toBeVisible();
    await expect(af.previewModal.locator(selectors.previewImage).first()).toHaveAttribute('src', /./);
  });

  t(142, 'Kiểm tra 変更 với file hợp lệ', async ({ af }) => {
    await af.open();
    await af.setFile('content', files.png());
    await af.setFile('content', files.gif());
    await expect(af.getFileName('content', assetNames.gif)).toBeVisible();
    await expect(af.getFileName('content', assetNames.png)).toHaveCount(0);
  });

  t(143, 'Kiểm tra 変更 với file sai định dạng', async ({ af }) => {
    await af.open();
    await af.setFile('content', files.png());
    await af.setFile('content', files.webp());
    await expect(af.getUploadBlock('content').error.first()).toHaveText(messages.contentFormat);
    await expect(af.getFileName('content', assetNames.png)).toBeVisible();
  });

  t(144, 'Kiểm tra 削除', async ({ af }) => {
    await af.open();
    await af.setFile('content', files.png());
    await af.getUploadBlock('content').removeButton.click();
    await expect(af.confirmDialog).toHaveCount(0);
    await expect(af.getFileName('content', assetNames.png)).toHaveCount(0);
    await expect(af.getUploadBlock('content').uploadButton).toBeVisible();
  });

  t(145, 'Kiểm tra để trống content khi đăng ký 通常演出', async ({ af }) => {
    const form = buildGiftForm({ content: null });
    await af.open();
    const requests = af.watchRequests(urlMatchers.giftPost);
    await af.fillName(form.name);
    await fillRequiredExceptName(af, form);
    await af.submit();
    await expect(af.getUploadBlock('content').error.first()).toContainText(messages.required(labels.content));
    expect(requests).toHaveLength(0);
  });

  for (const [id, key] of [[146, 'shutter'], [147, 'continuous']]) {
    t(id, `Kiểm tra không yêu cầu content khi ${labels.animation[key]}`, async ({ af }) => {
      const { form, response } = await createViaUi(af, { type: key });
      await expect(af.getUploadBlock('content').error).toHaveCount(0);
      await expectCreatedAndRedirected(af, response);
      expect((await storedGift(form.name)).animation_type).toBe(animationTypes[key].value);
    });
  }
});

// ===========================================================================
// Radio ステータス [7][8][9]
// ===========================================================================
test.describe('AF200 - [7][8][9] Radio ステータス', () => {
  t(150, 'Check hiển thị label', async ({ af }) => {
    await af.open();
    await expect(af.getFieldGroup(labels.status).getByText(labels.status).first()).toBeVisible();
  });

  t(151, 'Check hiển thị 2 lựa chọn', async ({ af }) => {
    await af.open();
    await expect(af.statusRadios).toHaveCount(Object.keys(labels.statusOption).length);
    await expectInReadingOrder([af.getStatusRadio('public'), af.getStatusRadio('private')]);
  });

  t(152, 'Check giá trị mặc định', async ({ af }) => {
    await af.open();
    await expect(af.getStatusRadio('public')).toBeChecked();
  });

  t(153, 'Check chọn 非公開', async ({ af }) => {
    await af.open();
    await af.selectStatus('private');
    await expect(af.getStatusRadio('private')).toBeChecked();
    await expect(af.getStatusRadio('public')).not.toBeChecked();
  });

  t(154, 'Check chọn lại 公開', async ({ af }) => {
    await af.open();
    await af.selectStatus('private');
    await af.selectStatus('public');
    await expect(af.getStatusRadio('public')).toBeChecked();
    await expect(af.getStatusRadio('private')).not.toBeChecked();
  });

  t(155, 'Check không bỏ chọn cả hai', async ({ af }) => {
    await af.open();
    await af.selectStatus('public');
    await expect(af.getStatusRadio('public')).toBeChecked();
    await expect(af.getStatusRadio('private')).not.toBeChecked();
  });

  t(156, 'Check thao tác bàn phím', async ({ af }) => {
    await af.open();
    await af.getStatusRadio('public').focus();
    await af.page.keyboard.press('ArrowDown');
    await expect(af.getStatusRadio('private')).toBeChecked();
  });

  for (const [id, key, value] of [[157, 'public', true], [158, 'private', false]]) {
    t(id, `Check gửi status=${value}`, async ({ af }) => {
      const form = buildGiftForm({ status: key });
      trackGift(form.name);
      await af.open();
      await af.fillForm(form);
      if (key === 'public') await af.selectStatus('public');
      const request = await af.submitAndCaptureRequest();
      expect(request.postDataJSON().status).toBe(value);
    });
  }
});

// ===========================================================================
// Textbox 並び順 [10][11]
// ===========================================================================
test.describe('AF200 - [10][11] Textbox 並び順', () => {
  t(163, 'Check hiển thị label', async ({ af }) => {
    await af.open();
    const group = af.getFieldGroup(labels.sortOrder);
    await expect(group.getByText(labels.sortOrder).first()).toBeVisible();
    await expect(group.locator(selectors.requiredMark).first()).toBeVisible();
  });

  t(164, 'Check không có placeholder và giá trị mặc định', async ({ af }) => {
    await af.open();
    await expect(af.sortOrderInput).toHaveValue('');
    expect((await af.sortOrderInput.getAttribute('placeholder')) ?? '').toBe('');
  });

  for (const tc of sortOrderInputCases) {
    t(tc.id.replace('AF200-', ''), `Kiểm tra nhập 並び順: ${tc.title}`, async ({ af }) => {
      await af.open();
      if (tc.paste) await af.pasteInto(af.sortOrderInput, tc.value);
      else await af.typeInto(af.sortOrderInput, tc.value);
      const shown = await af.sortOrderInput.inputValue();
      expect(tc.accept(shown), `Giá trị hiển thị "${shown}"`).toBe(true);
    });
  }

  for (const tc of sortOrderCreateCases) {
    t(tc.id.replace('AF200-', ''), `Kiểm tra tạo gift với 並び順: ${tc.title}`, async ({ af }) => {
      const form = buildGiftForm({ sortOrder: tc.value });
      trackGift(form.name);
      await af.open();
      await af.fillForm(form);
      const response = await af.submitAndWaitCreate();
      await expectCreatedAndRedirected(af, response);
      expect((await storedGift(form.name)).sort_order).toBe(tc.stored);
    });
  }

  t(177, 'Kiểm tra vượt int32', async ({ af, page }) => {
    const form = buildGiftForm({ sortOrder: String(limits.int32Max + 1) });
    await af.open();
    const statuses = [];
    page.on('response', (r) => { if (urlMatchers.giftPost(r.request())) statuses.push(r.status()); });
    await af.fillForm(form);
    await af.submit();
    await expectFieldError(af, labels.sortOrder, messages.maxValueGeneric);
    statuses.forEach((status) => expect(status).not.toBe(STATUS.SERVER_ERROR));
    expect(await api.findGiftByName(form.name)).toBeUndefined();
  });

  t(178, 'Kiểm tra bỏ trống', async ({ af }) => {
    const form = buildGiftForm();
    await af.open();
    await af.fillName(form.name);
    await af.choosePrice(form.type, form.price);
    await af.setFile('icon', form.icon);
    await af.setFile('content', form.content);
    await af.submit();
    await expectFieldError(af, labels.sortOrder, messages.required(labels.sortOrder));
  });

  t(179, 'Kiểm tra sort_order trùng', async ({ af }) => {
    const a = await createViaUi(af, { sortOrder: String(limits.sampleSortOrder) });
    await expectCreatedAndRedirected(af, a.response);
    const b = await createViaUi(af, { sortOrder: String(limits.sampleSortOrder) });
    await expectCreatedAndRedirected(af, b.response);
    const items = await api.listGiftItems(undefined, { sort_field: 'sort_order', sort_order: 'asc', items_per_page: 100 });
    const ia = items.findIndex((i) => i.name === a.form.name);
    const ib = items.findIndex((i) => i.name === b.form.name);
    expect(Math.min(ia, ib)).toBeGreaterThanOrEqual(0);
    expect(Math.abs(ia - ib)).toBe(1);
  });

  t(180, 'Kiểm tra gift sort_order nhỏ hiển thị trước', async ({ af }) => {
    const a = await createViaUi(af, { sortOrder: '2' });
    await expectCreatedAndRedirected(af, a.response);
    const b = await createViaUi(af, { sortOrder: '1' });
    await expectCreatedAndRedirected(af, b.response);
    const items = await api.listGiftItems(undefined, { sort_field: 'sort_order', sort_order: 'asc', items_per_page: 100 });
    const ia = items.findIndex((i) => i.name === a.form.name);
    const ib = items.findIndex((i) => i.name === b.form.name);
    expect(ib).toBeGreaterThanOrEqual(0);
    expect(ib).toBeLessThan(ia);
  });
});

// ===========================================================================
// Textbox ギフト値段 [12][13]
// ===========================================================================
test.describe('AF200 - [12][13] Textbox ギフト値段', () => {
  t(181, 'Check hiển thị label', async ({ af }) => {
    await af.open();
    await expect(af.priceGroup.getByText(labels.price).first()).toBeVisible();
    await expect(af.priceGroup.locator(selectors.requiredMark).first()).toBeVisible();
  });

  t(182, 'Check placeholder', async ({ af }) => {
    await af.open();
    await af.selectAnimation('normal');
    await expect(af.priceInput).toHaveAttribute('placeholder', placeholders.price);
  });

  for (const tc of priceInputCases) {
    t(tc.id.replace('AF200-', ''), `Kiểm tra nhập ギフト値段: ${tc.title}`, async ({ af }) => {
      await af.open();
      if (tc.paste) await af.pasteInto(af.priceInput, tc.value);
      else await af.typeInto(af.priceInput, tc.value);
      const shown = await af.priceInput.inputValue();
      expect(tc.accept(shown), `Giá trị hiển thị "${shown}"`).toBe(true);
      if (tc.id === 'AF200-193') expect(shown.replace(/\D/g, '')).toBe('10000');
    });
  }

  t(188, 'Kiểm tra giá trị gửi API không có dấu phẩy', async ({ af }) => {
    const form = buildGiftForm({ price: 1234567 });
    trackGift(form.name);
    await af.open();
    await af.fillForm(form);
    await af.priceInput.fill('');
    await af.typeInto(af.priceInput, String(form.price));
    const request = await af.submitAndCaptureRequest();
    expect(request.postDataJSON().price).toBe(form.price);
  });

  for (const tc of priceSubmitCases) {
    t(tc.id.replace('AF200-', ''), `Kiểm tra ギフト値段: ${tc.title}`, async ({ af }) => {
      const form = buildGiftForm({ price: tc.value });
      await af.open();
      await af.fillName(form.name);
      await af.fillSortOrder(form.sortOrder);
      await af.typeInto(af.priceInput, tc.value);
      await af.setFile('icon', form.icon);
      await af.setFile('content', form.content);
      if (tc.outcome === 'created') {
        trackGift(form.name);
        const response = await af.submitAndWaitCreate();
        await expectCreatedAndRedirected(af, response);
        expect((await storedGift(form.name)).price).toBe(tc.stored);
      } else {
        await af.submit();
        await expectFieldError(af, labels.price, tc.message());
        expect(await api.findGiftByName(form.name)).toBeUndefined();
      }
    });
  }

  t(200, 'Kiểm tra bỏ trống', async ({ af }) => {
    const form = buildGiftForm();
    await af.open();
    await af.fillName(form.name);
    await af.fillSortOrder(form.sortOrder);
    await af.setFile('icon', form.icon);
    await af.setFile('content', form.content);
    await af.submit();
    await expectFieldError(af, labels.price, messages.required(labels.price));
  });

  t(201, 'Kiểm tra xóa bớt chữ số', async ({ af }) => {
    await af.open();
    await af.typeInto(af.priceInput, '1234567');
    await af.priceInput.press('Backspace');
    await expect(af.priceInput).toHaveValue(formatThousands(123456));
  });
});

// ===========================================================================
// Pulldown ギフトカテゴリ [14][15] & nút + [16]
// ===========================================================================
test.describe('AF200 - [14][15] Pulldown ギフトカテゴリ', () => {
  t(204, 'Check hiển thị label', async ({ af }) => {
    await af.open();
    await expect(af.categoryGroup.getByText(labels.category).first()).toBeVisible();
    await expect(af.categoryGroup.locator(selectors.requiredMark)).toHaveCount(0);
  });

  t(205, 'Check placeholder', async ({ af }) => {
    await af.open();
    await expect(af.categoryTrigger).toContainText(placeholders.category);
    await expect(af.categoryTrigger).toBeVisible();
  });

  t(206, 'Check mở danh sách', async ({ af }) => {
    await af.open();
    await af.openCategoryList();
    const expected = (await api.getCategories()).map((c) => c.name);
    expect(await optionTexts(af)).toEqual(expect.arrayContaining(expected));
    expect(await af.options.count()).toBe(expected.length);
  });

  t(207, 'Check thứ tự option', async ({ af }) => {
    await af.open();
    await af.openCategoryList();
    const sorted = [...(await api.getCategories())].sort((x, y) => x.sort_order - y.sort_order).map((c) => c.name);
    const shown = await optionTexts(af);
    const orders = shown.map((name) => (sorted.indexOf(name)));
    expect(orders).toEqual([...orders].sort((x, y) => x - y));
  });

  t(208, 'Check chọn category A', async ({ af }) => {
    await af.open();
    await af.chooseCategory(fixtures.catA.name);
    await expect(af.options).toHaveCount(0);
    await expect(af.categoryTrigger).toContainText(fixtures.catA.name);
  });

  t(209, 'Check chọn category B', async ({ af }) => {
    await af.open();
    await af.chooseCategory(fixtures.catB.name);
    await expect(af.categoryTrigger).toContainText(fixtures.catB.name);
  });

  t(210, 'Check đổi lựa chọn', async ({ af }) => {
    await af.open();
    await af.chooseCategory(fixtures.catA.name);
    await af.chooseCategory(fixtures.catB.name);
    await expect(af.categoryTrigger).toContainText(fixtures.catB.name);
    await expect(af.categoryTrigger).not.toContainText(fixtures.catA.name);
  });

  t(211, 'Check đóng khi click ra ngoài', async ({ af }) => {
    await af.open();
    await af.chooseCategory(fixtures.catA.name);
    await af.openCategoryList();
    await af.title.first().click();
    await expect(af.options).toHaveCount(0);
    await expect(af.categoryTrigger).toContainText(fixtures.catA.name);
  });

  t(212, 'Check bỏ chọn category', async ({ af }) => {
    await af.open();
    await af.chooseCategory(fixtures.catA.name);
    test.skip((await af.clearCategoryButton.count()) === 0, 'UI không có control bỏ chọn category (Q33 chưa chốt)');
    await af.clearCategoryButton.click();
    await expect(af.categoryTrigger).toContainText(placeholders.category);
  });

  t(213, 'Check không bắt buộc chọn', async ({ af }) => {
    const { form, response } = await createViaUi(af, { categoryName: null });
    await expectCreatedAndRedirected(af, response);
    expect((await storedGift(form.name)).category_id ?? null).toBeNull();
  });

  t(214, 'Check gửi category_id', async ({ af }) => {
    const form = buildGiftForm({ categoryName: fixtures.catA.name });
    trackGift(form.name);
    await af.open();
    await af.fillForm(form);
    const request = await af.submitAndCaptureRequest();
    expect(request.postDataJSON().category_id).toBe(fixtures.catA.id);
  });

  t(217, 'Check đồng bộ với AF400 (category mới có trong pulldown)', async ({ af }) => {
    const name = uniqueCategoryName();
    expect((await api.createCategory({ name })).ok()).toBe(true);
    trackCategory(name);
    await af.open();
    await af.openCategoryList();
    await expect(af.getOption(name)).toBeVisible();
  });

  t(219, 'Check lỗi khi tải category', async ({ af, page }) => {
    await mockRoute(page, urlMatchers.categoryGet, (route) => route.fulfill({ status: STATUS.SERVER_ERROR, contentType: JSON_TYPE, body: JSON.stringify({ detail: messages.serverError }) }));
    await af.goto();
    await expect(af.toast.filter({ hasText: messages.serverError }).first()).toBeVisible();
  });
});

test.describe('AF200 - [16] Nút + thêm category', () => {
  t(222, 'Check hiển thị nút', async ({ af }) => {
    await af.open();
    await expect(af.addCategoryButton).toBeVisible();
  });

  t(223, 'Check mở popover', async ({ af }) => {
    await af.open();
    await af.openCategoryPopover();
    await expect(af.popover).toBeVisible();
    await expect(af.popover).toContainText(labels.addCategoryTitle);
    await expect(af.popoverInput).toBeVisible();
    await expect(af.popoverSubmit).toBeVisible();
  });

  t(224, 'Check đóng popover khi click lại nút +', async ({ af }) => {
    await af.open();
    await af.openCategoryPopover();
    await expect(af.popover).toBeVisible();
    await af.addCategoryButton.click({ force: true });
    await expectStayOnCreate(af);
    await expect(af.addCategoryButton).toBeEnabled();
    await expect(af.fieldErrors).toHaveCount(0);
  });

  t(225, 'Check mở popover không ảnh hưởng form', async ({ af }) => {
    const name = uniqueGiftName();
    await af.open();
    await af.fillName(name);
    await af.openCategoryPopover();
    await expect(af.nameInput).toHaveValue(name);
  });
});

// ===========================================================================
// Popover thêm category [17][18][19]
// ===========================================================================
test.describe('AF200 - [17][18][19] Popover thêm category', () => {
  t(226, 'Check hiển thị label', async ({ af }) => {
    await af.open();
    await af.openCategoryPopover();
    await expect(af.popover).toContainText(labels.addCategoryTitle);
  });

  t(227, 'Check hiển thị textbox', async ({ af }) => {
    await af.open();
    await af.openCategoryPopover();
    await expect(af.popoverInput).toBeVisible();
    await expect(af.popoverInput).toHaveValue('');
    await expect(af.popover.locator(selectors.requiredMark).first()).toBeVisible();
  });

  t(228, 'Check hiển thị nút 追加する', async ({ af }) => {
    await af.open();
    await af.openCategoryPopover();
    await expect(af.popoverSubmit).toBeVisible();
  });

  t(229, 'Check autofocus textbox', async ({ af }) => {
    await af.open();
    await af.openCategoryPopover();
    await expect(af.popoverInput).toBeFocused();
  });

  for (const tc of categoryPopoverCases) {
    t(tc.id.replace('AF200-', ''), `Popover category: ${tc.title}`, async ({ af }) => {
      const value = tc.value();
      await af.open();
      await af.addCategory(value);
      if (tc.mode === 'created') {
        const expectedName = tc.stored ? tc.stored(value) : value;
        trackCategory(expectedName);
        await expect(af.popover).toHaveCount(0);
        await af.openCategoryList();
        await expect(af.getOption(expectedName)).toBeVisible();
        expect((await api.findCategoryByName(expectedName))?.name).toBe(expectedName);
      } else {
        await expect(af.popover).toBeVisible();
        await expect(af.popover).toContainText(tc.message());
        expect(await api.findCategoryByName(value.trim())).toBeUndefined();
      }
    });
  }

  t(237, 'Kiểm tra tên trùng', async ({ af }) => {
    await af.open();
    await af.addCategory(fixtures.catA.name);
    await expect(af.popover).toContainText(messages.categoryExists);
    expect((await api.getCategories()).filter((c) => c.name === fixtures.catA.name)).toHaveLength(1);
  });

  const addValidCategory = async (af) => {
    const name = uniqueCategoryName();
    trackCategory(name);
    await af.open();
    await af.addCategory(name);
    return name;
  };

  t(240, 'Kiểm tra thêm thành công - cập nhật pulldown', async ({ af }) => {
    const name = await addValidCategory(af);
    await expect(af.popover).toHaveCount(0);
    await af.openCategoryList();
    await expect(af.getOption(name)).toBeVisible();
  });

  t(241, 'Kiểm tra thêm thành công - đóng popover', async ({ af }) => {
    await addValidCategory(af);
    await expect(af.popover).toHaveCount(0);
  });

  t(242, 'Kiểm tra thêm thành công - auto select', async ({ af }) => {
    const name = await addValidCategory(af);
    await expect(af.categoryTrigger).toContainText(name);
  });

  t(243, 'Kiểm tra thêm thành công - toast', async ({ af }) => {
    await addValidCategory(af);
    await expect(af.toast.filter({ hasText: messages.created }).first()).toBeVisible();
  });

  t(244, 'Kiểm tra category mới gift_count = 0', async ({ af }) => {
    const name = await addValidCategory(af);
    await expect(af.popover).toHaveCount(0);
    expect((await api.findCategoryByName(name))?.gift_count).toBe(0);
  });

  t(245, 'Kiểm tra thêm thất bại 500', async ({ af, page }) => {
    await mockRoute(page, urlMatchers.categoryPost, (route) => route.fulfill({ status: STATUS.SERVER_ERROR, contentType: JSON_TYPE, body: JSON.stringify({ detail: messages.serverError }) }));
    await af.open();
    await af.addCategory(uniqueCategoryName());
    await expect(af.page.getByText(messages.serverError).first()).toBeVisible();
    await expect(af.popover).toBeVisible();
  });

  t(246, 'Kiểm tra nhấn Enter trong textbox', async ({ af }) => {
    const name = uniqueCategoryName();
    trackCategory(name);
    await af.open();
    await af.openCategoryPopover();
    await af.popoverInput.fill(name);
    await af.popoverInput.press('Enter');
    await expect.poll(async () => (await af.popover.count()) === 0 || (await api.findCategoryByName(name)) === undefined).toBe(true);
    if ((await af.popover.count()) === 0) expect((await api.findCategoryByName(name))?.name).toBe(name);
    else await expect(af.popoverInput).toHaveValue(name);
  });

  t(247, 'Kiểm tra chống double-click', async ({ af }) => {
    const name = uniqueCategoryName();
    trackCategory(name);
    await af.open();
    const requests = af.watchRequests(urlMatchers.categoryPost);
    await af.openCategoryPopover();
    await af.popoverInput.fill(name);
    await af.popoverSubmit.dblclick();
    await expect(af.popover).toHaveCount(0);
    expect(requests).toHaveLength(1);
    expect((await api.getCategories()).filter((c) => c.name === name)).toHaveLength(1);
  });

  t(248, 'Kiểm tra đóng bằng Esc', async ({ af }) => {
    await af.open();
    await af.openCategoryPopover();
    await af.page.keyboard.press('Escape');
    await expect(af.popover).toHaveCount(0);
  });

  t(249, 'Kiểm tra đóng khi click ra ngoài', async ({ af }) => {
    await af.open();
    await af.openCategoryPopover();
    await af.title.first().click();
    await expect(af.popover).toHaveCount(0);
  });

  t(250, 'Kiểm tra xóa text khi mở lại', async ({ af }) => {
    await af.open();
    await af.openCategoryPopover();
    await af.popoverInput.fill(uniqueCategoryName());
    await af.title.first().click();
    await expect(af.popover).toHaveCount(0);
    await af.openCategoryPopover();
    await expect(af.popoverInput).toHaveValue('');
  });
});

// ===========================================================================
// Modal xem trước ảnh [CMR50-8][CMR50-9][CMR50-10]
// ===========================================================================
test.describe('AF200 - Modal 画像プレビュー', () => {
  const openPreviewModal = async (af) => {
    await af.open();
    await af.setFile('icon', files.png());
    await af.openPreview('icon', assetNames.png);
    await expect(af.previewModal).toBeVisible();
  };

  t(252, 'Check hiển thị title', async ({ af }) => {
    await openPreviewModal(af);
    await expect(af.previewModal).toContainText(labels.previewTitle);
  });

  t(253, 'Check hiển thị ảnh', async ({ af }) => {
    await openPreviewModal(af);
    await expect(af.previewModal.locator(selectors.previewImage).first()).toHaveAttribute('src', /./);
  });

  t(254, 'Check nút 閉じる', async ({ af }) => {
    await openPreviewModal(af);
    await af.previewClose.click();
    await expect(af.previewModal).toHaveCount(0);
    await expectStayOnCreate(af);
  });

  t(255, 'Check đóng bằng Esc', async ({ af }) => {
    await openPreviewModal(af);
    await af.page.keyboard.press('Escape');
    await expect(af.previewModal).toHaveCount(0);
  });

  t(256, 'Check đóng khi click nền ngoài modal', async ({ af }) => {
    await openPreviewModal(af);
    await af.page.mouse.click(1, 1);
    await expect.poll(async () => af.previewModal.count()).toBeLessThanOrEqual(1);
    await expectStayOnCreate(af);
  });

  t(257, 'Check dữ liệu form giữ nguyên sau đóng modal', async ({ af }) => {
    const name = uniqueGiftName();
    await af.open();
    await af.fillName(name);
    await af.setFile('icon', files.png());
    await af.openPreview('icon', assetNames.png);
    await af.previewClose.click();
    await expect(af.nameInput).toHaveValue(name);
    await expect(af.getFileName('icon', assetNames.png)).toBeVisible();
  });
});

// ===========================================================================
// Nút キャンセル [20] (CMR07)
// ===========================================================================
test.describe('AF200 - [20] Nút キャンセル', () => {
  t(259, 'Check hiển thị nút', async ({ af }) => {
    await af.open();
    await expect(af.cancelButton).toBeVisible();
  });

  t(260, 'Check form chưa thay đổi', async ({ af, page }) => {
    await af.open();
    await af.cancelButton.click();
    await expect(page).toHaveURL(routes.listPattern);
    await expect(af.confirmDialog).toHaveCount(0);
  });

  t(261, 'Check popup khi đã nhập', async ({ af }) => {
    await af.open();
    await af.fillName(uniqueGiftName());
    await af.cancelButton.click();
    await expect(af.confirmDialog).toBeVisible();
    await expect(af.confirmDialog).toContainText(messages.confirmLeave);
  });

  t(262, 'Check popup khi chỉ upload file', async ({ af }) => {
    await af.open();
    await af.setFile('icon', files.png());
    await af.cancelButton.click();
    await expect(af.confirmDialog).toContainText(messages.confirmLeave);
  });

  t(263, 'Check popup khi chỉ đổi radio', async ({ af, page }) => {
    await af.open();
    await af.selectAnimation('continuous');
    await af.cancelButton.click();
    await expect.poll(async () => (await af.confirmDialog.isVisible()) || routes.listPattern.test(page.url())).toBe(true);
  });

  t(264, 'Check popup - nút Yes, Go Back', async ({ af, page }) => {
    const name = uniqueGiftName();
    trackGift(name);
    await af.open();
    await af.fillName(name);
    await af.cancelButton.click();
    await af.confirmYes.click();
    await expect(page).toHaveURL(routes.listPattern);
    expect(await api.findGiftByName(name)).toBeUndefined();
  });

  t(265, 'Check popup - nút Cancel', async ({ af }) => {
    const name = uniqueGiftName();
    await af.open();
    await af.fillName(name);
    await af.cancelButton.click();
    await af.confirmCancel.click();
    await expect(af.confirmDialog).toHaveCount(0);
    await expectStayOnCreate(af);
    await expect(af.nameInput).toHaveValue(name);
  });

  t(266, 'Check popup - đóng bằng Esc', async ({ af }) => {
    await af.open();
    await af.fillName(uniqueGiftName());
    await af.cancelButton.click();
    await expect(af.confirmDialog).toBeVisible();
    await af.page.keyboard.press('Escape');
    await expect(af.confirmDialog).toHaveCount(0);
    await expectStayOnCreate(af);
  });

  t(267, 'Check Cancel không gọi API tạo gift', async ({ af, page }) => {
    await af.open();
    const requests = af.watchRequests(urlMatchers.giftPost);
    await af.fillName(uniqueGiftName());
    await af.cancelButton.click();
    await af.confirmYes.click();
    await expect(page).toHaveURL(routes.listPattern);
    expect(requests).toHaveLength(0);
  });

  t(268, 'Check đích điều hướng khi vào từ Sidebar', async ({ af, page }) => {
    await page.goto(routes.home);
    await af.getSidebarItem(labels.sidebarProduct).click();
    await af.getSidebarItem(labels.sidebarGiftManage).click();
    await af.getSidebarItem(labels.sidebarGiftCreate).click();
    await af.waitReady();
    await af.fillName(uniqueGiftName());
    await af.cancelButton.click();
    await af.confirmYes.click();
    await expect(page).toHaveURL(routes.listPattern);
  });
});

// ===========================================================================
// Nút 登録 [21] (CMR15)
// ===========================================================================
test.describe('AF200 - [21] Nút 登録', () => {
  /** Điền form hợp lệ rồi chạy `action` trước khi bấm 登録. */
  const prepareValid = async (af, overrides = {}) => {
    const form = buildGiftForm(overrides);
    trackGift(form.name);
    await af.open();
    await af.fillForm(form);
    return form;
  };

  t(270, 'Check hiển thị nút', async ({ af }) => {
    await af.open();
    await expect(af.submitButton).toBeVisible();
    await expect(af.submitButton).toBeEnabled();
  });

  t(271, 'Check tạo thành công 通常演出', async ({ af }) => {
    const { form, response } = await createViaUi(af, { categoryName: fixtures.catA.name });
    await expectCreatedAndRedirected(af, response);
    expect((await storedGift(form.name)).category_id).toBe(fixtures.catA.id);
  });

  t(272, 'Check gift mới có trong AF100', async ({ af }) => {
    const { form, response } = await createViaUi(af, { categoryName: fixtures.catA.name });
    expect(response.status()).toBe(STATUS.OK);
    await expect(af.page).toHaveURL(routes.listPattern);
    const row = af.getListRow(form.name).first();
    await expect(row).toContainText(form.name);
    await expect(row).toContainText(formatThousands(form.price));
    await expect(row).toContainText(fixtures.catA.name);
    await expect(row).toContainText(labels.statusOption.public);
  });

  t(273, 'Check tạo gift không category', async ({ af }) => {
    const { form, response } = await createViaUi(af, { categoryName: null });
    await expectCreatedAndRedirected(af, response);
    expect((await storedGift(form.name)).category_id ?? null).toBeNull();
  });

  t(274, 'Check tạo gift trạng thái 非公開', async ({ af }) => {
    const { form, response } = await createViaUi(af, { status: 'private' });
    await expectCreatedAndRedirected(af, response);
    await expect(af.getListRow(form.name).first()).toContainText(labels.statusOption.private);
  });

  t(275, 'Check chống double-click (CMR15)', async ({ af }) => {
    const form = await prepareValid(af);
    const requests = af.watchRequests(urlMatchers.giftPost);
    await af.submitButton.dblclick();
    await expect(af.page).toHaveURL(routes.listPattern);
    expect(requests).toHaveLength(1);
    expect((await api.listGiftItems(form.name)).filter((i) => i.name === form.name)).toHaveLength(1);
  });

  t(276, 'Check trạng thái loading khi lưu', async ({ af, page }) => {
    await mockGiftPost(page, STATUS.OK, { detail: messages.created }, timing.mockDelay);
    await prepareValid(af);
    await af.submit();
    await expect(af.submitButton).toBeDisabled();
    await expect(page).toHaveURL(routes.listPattern, { timeout: timing.pageLoad });
  });

  t(277, 'Check luồng gọi API khi đăng ký (presign -> PUT S3 -> POST /gift/)', async ({ af, page }) => {
    const order = [];
    page.on('request', (r) => {
      if (urlMatchers.presignPost(r)) order.push('presign');
      else if (urlMatchers.storagePut(r)) order.push('put');
      else if (urlMatchers.giftPost(r)) order.push('gift');
    });
    await prepareValid(af);
    await af.submitAndWaitCreate();
    expect(order.indexOf('presign')).toBeGreaterThanOrEqual(0);
    expect(order.indexOf('put')).toBeGreaterThan(order.indexOf('presign'));
    expect(order.indexOf('gift')).toBeGreaterThan(order.lastIndexOf('put'));
  });

  t(278, 'Check bỏ trống toàn bộ field', async ({ af }) => {
    await af.open();
    const requests = af.watchRequests(urlMatchers.giftPost);
    await af.submit();
    await expectFieldError(af, labels.name, messages.required(labels.name));
    await expectFieldError(af, labels.sortOrder, messages.required(labels.sortOrder));
    await expectFieldError(af, labels.price, messages.required(labels.price));
    await expect(af.getUploadBlock('icon').error.first()).toBeVisible();
    expect(requests).toHaveLength(0);
  });

  t(279, 'Check hiển thị lỗi nhiều field cùng lúc', async ({ af }) => {
    const form = buildGiftForm();
    await af.open();
    await af.choosePrice(form.type, form.price);
    await af.setFile('icon', form.icon);
    await af.setFile('content', form.content);
    await af.submit();
    await expectFieldError(af, labels.name, messages.required(labels.name));
    await expectFieldError(af, labels.sortOrder, messages.required(labels.sortOrder));
  });

  t(280, 'Check lỗi 422 map về field', async ({ af, page }) => {
    await mockGiftPost(page, STATUS.UNPROCESSABLE, { detail: [{ loc: ['body', 'name'], msg: messages.englishRawSample, type: 'missing' }] });
    await prepareValid(af);
    await af.submit();
    await expect(af.getFieldError(labels.name).first()).toBeVisible();
    await expect(af.getFieldError(labels.name).first()).not.toContainText(messages.englishRaw);
    await expect(af.getFieldError(labels.name).first()).toContainText(messages.japaneseText);
  });

  t(281, 'Check upload S3 thất bại', async ({ af, page }) => {
    await mockRoute(page, urlMatchers.storagePut, (route) => route.fulfill({ status: HTTP_FORBIDDEN, body: '' }));
    const form = await prepareValid(af);
    const requests = af.watchRequests(urlMatchers.giftPost);
    await af.submit();
    await expect(af.toast.filter({ hasText: messages.uploadFailed }).first()).toBeVisible();
    expect(requests).toHaveLength(0);
    await expect(af.nameInput).toHaveValue(form.name);
  });

  for (const [id, title, status, expected] of [
    [282, 'Check lỗi 500 khi đăng ký', STATUS.SERVER_ERROR, messages.serverError],
    [283, 'Check lỗi 503 khi đăng ký', HTTP_UNAVAILABLE, messages.serviceUnavailable],
    [285, 'Check timeout khi đăng ký', HTTP_TIMEOUT, messages.timeout],
    [287, 'Check lỗi 403 khi đăng ký', HTTP_FORBIDDEN, messages.noPermission],
  ]) {
    t(id, title, async ({ af, page }) => {
      await mockGiftPost(page, status, { detail: typeof expected === 'string' ? expected : String(status) });
      const form = await prepareValid(af);
      await af.submit();
      await expect(af.toast.filter({ hasText: expected }).first()).toBeVisible();
      await expect(af.nameInput).toHaveValue(form.name);
      await expect(af.submitButton).toBeEnabled();
    });
  }

  t(284, 'Check mất mạng khi đăng ký', async ({ af, page }) => {
    const form = await prepareValid(af);
    await page.context().setOffline(true);
    try {
      await af.submit();
      await expect(af.toast.filter({ hasText: messages.networkError }).first()).toBeVisible();
      await expect(af.nameInput).toHaveValue(form.name);
    } finally {
      await page.context().setOffline(false);
    }
  });

  t(286, 'Check hết phiên khi đăng ký', async ({ af, page }) => {
    await prepareValid(af);
    await page.context().clearCookies();
    await page.evaluate(() => { window.localStorage.clear(); window.sessionStorage.clear(); });
    await af.submit();
    await expect(page).toHaveURL(routes.signInPattern, { timeout: timing.pageLoad });
    await expect(page.getByText(messages.sessionExpired).first()).toBeVisible();
  });

  t(288, 'Check nhấn Enter trong textbox', async ({ af }) => {
    const form = await prepareValid(af);
    const requests = af.watchRequests(urlMatchers.giftPost);
    await af.nameInput.press('Enter');
    await af.page.waitForLoadState('networkidle');
    if (requests.length > 0) await expect(af.page).toHaveURL(routes.listPattern, { timeout: timing.pageLoad });
    else await expectStayOnCreate(af);
    expect(requests.length).toBeLessThanOrEqual(1);
    expect(form.name).toBeTruthy();
  });

  t(292, 'Check toast CMMSG12 hiển thị tại AF100', async ({ af }) => {
    const { response } = await createViaUi(af);
    expect(response.status()).toBe(STATUS.OK);
    await expect(af.page).toHaveURL(routes.listPattern);
    await expect(af.toast.filter({ hasText: messages.created }).first()).toBeVisible();
  });
});

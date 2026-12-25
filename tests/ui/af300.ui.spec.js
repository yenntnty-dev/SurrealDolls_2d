// AF300 - Gift Update / Delete (UI). Traceability: testcase_ui/AF300_testcase.md (184 ca Auto-UI / Auto-Data).
// Ca Manual-Only (AF300-16..20, 22, 36, 54, 72..76, 90, 92, 101, 117, 134, 135, 146, 160, 179, 192..194, 196..201, 206, 214, 216, 217, 219, 220, 222..234)
// KHÔNG tự động hóa - xem automation/AF300_readme.md. Vòng đời khép kín: mỗi ca tự tạo gift tên `QA_<token>` qua API, thao tác
// (sửa/xóa) đúng gift đó rồi dọn ngay (finally + afterEach/afterAll); beforeAll quét rác `QA_` của lần chạy bị ngắt. Category chỉ đọc;
// category tạo qua popover (AF300-150..159) được xóa ngay sau ca nếu BE hỗ trợ DELETE category.
// Kịch bản mỗi ca khai báo dạng dữ liệu trong src/test-data/af300Data.js (uiCases); spec này là bộ thực thi + assertion.
import { test, expect } from '@playwright/test';
import { AF300Page } from '../../src/pages/AF300Page.js';
import { AF300API } from '../../src/api/AF300API.js';
import { env, hasAdminCredentials } from '../../src/config/env.js';
import { timeouts } from '../../src/test-data/commonData.js';
import { aa000Data } from '../../src/test-data/aa000Data.js';
import {
  uiCases, uiGroups, labels, messages, routes, selectors, fileDefaults, stripComma, uniqueCategoryName, limits,
} from '../../src/test-data/af300Data.js';
import { HTTP } from '../../src/test-data/apiAf300Data.js';

test.describe.configure({ mode: 'serial' });

const needAdmin = () => test.skip(!hasAdminCredentials(), 'Thiếu ADMIN_EMAIL / ADMIN_PASSWORD trong .env');

let api;
let cat;
let sessionState;

const resolve = (value, c) => (typeof value === 'function' ? value(c) : value);
const fieldLabel = (field) => labels[field];

test.beforeAll(async ({ browser }) => {
  if (!hasAdminCredentials()) return;
  api = await AF300API.create();
  await api.sweepOrphans();
  cat = await api.ensureCategories();
  const context = await browser.newContext({
    baseURL: env.baseUrl,
    httpCredentials: env.basicAuthUser ? { username: env.basicAuthUser, password: env.basicAuthPass, send: 'always' } : undefined,
  });
  const page = await context.newPage();
  await new AF300Page(page).login(env.adminEmail, env.adminPassword);
  await page.waitForURL((url) => !aa000Data.routes.signInPattern.test(url.toString()), { timeout: timeouts.pageLoad });
  sessionState = await context.storageState();
  await context.close();
});

test.afterEach(async () => {
  if (api) await api.cleanup(); // idempotent: no-op nếu ca đã tự xóa gift (AF300 delete tests)
});

test.afterAll(async () => {
  if (!api) return;
  await api.finalCleanup();
  await api.dispose();
});

// ---------------------------------------------------------------------------
// Thực thi thao tác (step)
// ---------------------------------------------------------------------------
const currentGift = (c) => c.fx[c.current];
const matcherOf = (c, kind) => routes.requestMatcher(kind, currentGift(c)?.id);

const perform = async (c, [op, ...rawArgs]) => {
  const { af, page } = c;
  const args = rawArgs.map((arg) => resolve(arg, c));
  const gift = currentGift(c);
  switch (op) {
    case 'name': c.pendingName = args[0]; await af.fillText('name', args[0]); break;
    case 'nameClear': await af.clearField('name'); break;
    case 'namePaste': await af.pasteText('name', args[0]); break;
    case 'sort': await af.fillText('sort', args[0]); break;
    case 'sortType': await af.typeText('sort', args[0]); break;
    case 'sortClear': await af.clearField('sort'); break;
    case 'sortPaste': await af.pasteText('sort', args[0]); break;
    case 'price': await af.fillText('price', args[0]); break;
    case 'priceType': await af.typeText('price', args[0]); break;
    case 'priceClear': await af.clearField('price'); break;
    case 'pricePaste': await af.pasteText('price', args[0]); break;
    case 'priceChoice': await af.choosePrice(args[0]); break;
    case 'save':
      await af.save(matcherOf(c, 'gift'));
      if (c.pendingName) c.currentName = c.pendingName;
      break;
    case 'saveNoWait': await af.clickSave(); break;
    case 'saveDouble':
      await Promise.all([page.waitForResponse((r) => r.request().method() === 'PATCH', { timeout: timeouts.action }).catch(() => undefined), af.doubleClickSave()]);
      await page.waitForLoadState('networkidle');
      break;
    case 'cancel': await af.cancelButton.click(); break;
    case 'delete': await af.clickDelete(); break;
    case 'deleteConfirm': await af.confirmDelete(matcherOf(c, 'gift')); break;
    case 'deleteConfirmDouble':
      await Promise.all([page.waitForResponse((r) => r.request().method() === 'DELETE', { timeout: timeouts.action }).catch(() => undefined), af.doubleConfirmDelete()]);
      await page.waitForLoadState('networkidle');
      break;
    case 'dialogCancel': await af.dialogCancelButton.click(); break;
    case 'dialogYes': await af.getDialogButton(labels.dialogYes).click(); break;
    case 'dialogClose': await af.getControl('dialogClose').click(); break;
    case 'pressEscape': await page.keyboard.press('Escape'); break;
    case 'iconChange': await af.chooseFile('icon', args[0]); break;
    case 'iconRemove': await af.removeFile('icon'); break;
    case 'iconPreview': await af.previewFile('icon', fileDefaults.iconName); break;
    case 'contentChange': await af.chooseFile('content', args[0]); break;
    case 'contentRemove': await af.removeFile('content'); break;
    case 'contentPreview': await af.previewFile('content', fileDefaults.imageName); break;
    case 'closeModal': await af.closeModal(); break;
    case 'status': await af.chooseStatus(args[0]); break;
    case 'statusArrowDown': await af.pressArrowDownOnPublic(); break;
    case 'anim': await af.chooseAnimation(args[0]); break;
    case 'categoryOpen': await af.openCategory(); break;
    case 'categoryPick': await af.pickCategory(args[0]); break;
    case 'categoryClear': await af.clearCategory(); break;
    case 'outsideClick': await af.clickOutside(); break;
    case 'plus': await af.openPopover(); break;
    case 'plusName': await af.fillPopover(args[0]); break;
    case 'plusAdd': await af.addCategory(matcherOf(c, 'category')); break;
    case 'plusAddDouble':
      await Promise.all([page.waitForResponse((r) => r.request().method() === 'POST', { timeout: timeouts.action }).catch(() => undefined), af.doubleClickAddCategory()]);
      await page.waitForLoadState('networkidle');
      break;
    case 'reload': await page.reload(); await af.waitReady().catch(() => undefined); break;
    case 'back': await page.goBack(); break;
    case 'menu': await af.clickMenu(args[0]); break;
    case 'crumb': await af.clickBreadcrumb(args[0]); break;
    case 'expireToken': await af.expireToken(); break;
    case 'logout': await af.logout(); break;
    case 'slow': await af.slowDownWrites(); break;
    case 'openGift': c.current = args[0]; c.currentName = c.fx[c.current].name; await af.openDetail(c.fx[c.current].id); break;
    case 'reopen': await af.openDetail(gift.id); break;
    case 'gotoDetail': c.current = args[0]; await af.gotoDetail(c.fx[c.current].id); break;
    case 'gotoRaw': await af.gotoDetail(args[0]); break;
    case 'gotoList': await af.gotoList(c.currentName); break;
    case 'openFromList': c.current = args[0]; await af.openFromList(c.fx[c.current].name); break;
    case 'openFromListFiltered': c.current = args[0]; await af.openFromList(c.fx[c.current].name, c.fx[c.current].name); break;
    default: throw new Error(`Thao tác không hỗ trợ: ${op}`);
  }
};

// ---------------------------------------------------------------------------
// Kiểm tra (assert) - op bắt đầu bằng '?'
// ---------------------------------------------------------------------------
const urlPattern = (c, kind, giftKey) => ({
  detail: () => routes.detailPattern(c.fx[giftKey ?? c.current].id),
  list: () => routes.listPattern,
  login: () => aa000Data.routes.signInPattern,
  home: () => routes.homePattern,
  register: () => routes.registerPattern,
}[kind]());

const ensureOnList = async (c) => {
  if (!routes.listPattern.test(c.page.url())) await c.af.gotoList(c.currentName);
};

const messageText = (key) => messages[key] ?? key;

const assertCheck = async (c, [rawOp, ...rawArgs]) => {
  const { af, page } = c;
  const args = rawArgs.map((arg) => resolve(arg, c));
  const timeout = timeouts.action;
  switch (rawOp.slice(1)) {
    case 'toast': await expect(af.getToast(messageText(args[0])).first()).toBeVisible({ timeout }); break;
    case 'msg': await expect(af.getMessage(args[0])).toBeVisible({ timeout }); break;
    case 'noMsg': await expect(af.getMessage(args[0])).toHaveCount(0); break;
    case 'noSuccessToast': await expect(af.getMessage(messages.updated)).toHaveCount(0); break;
    case 'toastCount': await expect(af.getToast(messageText(args[0]))).toHaveCount(args[1], { timeout }); break;
    case 'fieldError': await expect(af.getFieldError(fieldLabel(args[0])).first()).toContainText(args[1], { timeout }); break;
    case 'noFieldError': await expect(af.getFieldError(fieldLabel(args[0])).filter({ hasText: /\S/ })).toHaveCount(0); break;
    case 'value': await expect(af.getTextInput(args[0])).toHaveValue(args[1]); break;
    case 'valueNoComma': await expect.poll(async () => stripComma(await af.getFieldValue(args[0])), { timeout }).toBe(args[1]); break;
    case 'valueNoCommaIn': {
      const actual = stripComma(await af.getFieldValue(args[0]));
      expect(args[1]).toContain(actual);
      break;
    }
    case 'valueOrMsg': {
      const actual = stripComma(await af.getFieldValue(args[0]));
      if (actual !== args[1]) await expect(af.getMessage(args[2])).toBeVisible({ timeout });
      break;
    }
    case 'placeholder': await expect(af.getTextInput(args[0])).toHaveAttribute('placeholder', args[1]); break;
    case 'radio': {
      const radio = args[0] === 'status' ? af.getStatusRadio(args[1]) : af.getAnimationRadio(args[1]);
      await expect(radio).toBeChecked({ checked: args[2] });
      break;
    }
    case 'url': await expect(page).toHaveURL(urlPattern(c, args[0], args[1]), { timeout: timeouts.pageLoad }); break;
    case 'urlHasKeyword': expect(page.url()).toContain(new URLSearchParams({ keyword: args[0] }).toString()); break;
    case 'tabTitle': await expect(page).toHaveTitle(args[0]); break;
    case 'heading': await expect(page.getByRole('heading', { name: args[0] })).toBeVisible(); break;
    case 'crumbItems': await expect.poll(async () => (await af.getBreadcrumbTexts()).map((t) => t.trim()).filter(Boolean)).toEqual(args[0]); break;
    case 'sidebarHas': await expect(af.getSidebarItem(args[0])).toBeVisible(); break;
    case 'sidebarActive': {
      const active = af.getSidebarItem(args[0]).locator(selectors.activeAncestor);
      if (args[1]) await expect(active.first()).toBeAttached();
      else await expect(active).toHaveCount(0);
      break;
    }
    case 'dialog': await expect(af.dialog).toContainText(args[0], { timeout }); break;
    case 'noDialog': await expect(page.locator(selectors.dialog)).toHaveCount(0); break;
    case 'dialogButtons': for (const name of args[0]) await expect(af.getDialogButton(name)).toBeVisible(); break;
    case 'noBrowserDialog': expect(c.dialogs).toHaveLength(0); break;
    case 'visible': await expect(af.getControl(args[0])).toBeVisible({ timeout }); break;
    case 'hidden': await expect(af.getControl(args[0])).toBeHidden({ timeout }); break;
    case 'enabled': await expect(af.getControl(args[0])).toBeEnabled(); break;
    case 'disabled': await expect(af.getControl(args[0])).toBeDisabled(); break;
    case 'fileLink': await expect(af.getFileLink(args[0], args[1])).toBeVisible({ timeout }); break;
    case 'noFileLink': await expect(af.getUploadGroup(args[0])).not.toContainText(fileDefaults.imageName); break;
    case 'fileButton': await expect(af.getFileButton(args[0], args[1])).toBeVisible(); break;
    case 'modal': await expect(page.locator(selectors.dialog).first()).toContainText(args[0], { timeout }); break;
    case 'focused': await expect(af.getTextInput(args[0])).toBeFocused(); break;
    case 'options': for (const text of args[0]) await expect(af.getOption(text)).toBeVisible({ timeout }); break;
    case 'pulldownText': await expect(af.categoryPulldown).toContainText(args[0], { timeout }); break;
    case 'popoverHas': await expect(af.popover).toContainText(args[0], { timeout }); break;
    case 'priceOptions':
      await af.priceInput.click();
      for (const text of args[0]) await expect(af.getOption(text)).toBeVisible({ timeout });
      await page.keyboard.press('Escape');
      break;
    case 'priceEmpty': await expect(af.priceInput).toBeEmpty(); break;
    case 'requested': expect(c.requests.some((r) => r.method === args[0] && matcherOf(c, args[1]).test(r.url))).toBe(true); break;
    case 'noRequest': expect(c.requests.some((r) => r.method === args[0] && matcherOf(c, args[1]).test(r.url))).toBe(false); break;
    case 'requestCount':
      await page.waitForLoadState('networkidle');
      expect(c.requests.filter((r) => r.method === args[0] && matcherOf(c, args[1]).test(r.url))).toHaveLength(args[2]);
      break;
    case 'serverGift': expect((await api.getGiftJson(c.fx[args[0]].id))[args[1]]).toBe(args[2]); break;
    case 'serverGiftGone': expect((await api.getGift(c.fx[args[0]].id)).status()).toBe(HTTP.NOT_FOUND); break;
    case 'serverGiftExists': expect((await api.getGift(c.fx[args[0]].id)).status()).toBe(HTTP.OK); break;
    case 'listRowHas':
      await ensureOnList(c);
      await expect(af.getListRow(c.currentName)).toContainText(args[0], { timeout: timeouts.pageLoad });
      break;
    case 'listRowMatches':
      await ensureOnList(c);
      await expect(af.getListRow(c.currentName)).toContainText(args[0], { timeout: timeouts.pageLoad });
      break;
    case 'listRowAbsent':
      await ensureOnList(c);
      await expect(af.getListRow(args[0])).toHaveCount(0);
      break;
    default: throw new Error(`Kiểm tra không hỗ trợ: ${rawOp}`);
  }
};

// ---------------------------------------------------------------------------
// Chạy 1 ca: seed gift -> mở context đã đăng nhập -> thực thi flow
// ---------------------------------------------------------------------------
const runCase = async (browser, tc) => {
  needAdmin();
  test.skip(!sessionState, 'Không đăng nhập được Admin để tạo phiên');
  const keys = tc.gifts ?? ['G1'];
  const fx = {};
  const fresh = { cat1: uniqueCategoryName(), cat20: uniqueCategoryName(limits.categoryNameMax) };
  let context;
  try {
    for (const key of keys) fx[key] = await api.seedGift(key, cat);
    context = await browser.newContext({
      baseURL: env.baseUrl,
      storageState: sessionState,
      httpCredentials: env.basicAuthUser ? { username: env.basicAuthUser, password: env.basicAuthPass, send: 'always' } : undefined,
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    const c = {
      page,
      af: new AF300Page(page),
      fx,
      cat,
      current: tc.open === undefined ? keys[0] : tc.open ?? keys[0],
      currentName: fx[keys[0]].name,
      requests: [],
      dialogs: [],
      fresh,
    };
    page.on('request', (request) => c.requests.push({ method: request.method(), url: request.url() }));
    page.on('dialog', async (dialog) => { c.dialogs.push(dialog.message()); await dialog.accept(); });
    if (tc.open !== null) await c.af.openDetail(fx[c.current].id);
    for (const step of tc.flow) {
      if (step[0].startsWith('?')) await assertCheck(c, step);
      else await perform(c, step);
    }
  } finally {
    await context?.close();
    // Category tạo qua popover UI mang tên QA_ (cat1/cat20): theo dõi để xóa ngay; xóa theo tên nên no-op nếu chưa được tạo.
    api.trackCategory(fresh.cat1);
    api.trackCategory(fresh.cat20);
    await api.cleanup();
  }
};

const groupOrder = Object.keys(uiGroups);
for (const group of groupOrder) {
  test.describe(`AF300 - ${uiGroups[group]}`, () => {
    for (const tc of uiCases.filter((item) => item.group === group)) {
      test(`[${tc.id}] ${tc.title}`, async ({ browser }) => {
        await runCase(browser, tc);
      });
    }
  });
}

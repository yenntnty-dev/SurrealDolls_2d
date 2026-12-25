// AF100/AF200/AF300 - Vòng đời khép kín 1 gift (E2E): TẠO (AF200) -> TÌM (AF100) -> SỬA (AF300) -> XÓA (AF300) -> XÁC NHẬN ĐÃ MẤT.
// Nguyên tắc: chỉ động tới đúng 1 bản ghi do chính test tạo (tên duy nhất tiền tố QA_), không đụng data gốc.
// Lưới an toàn: nếu giữa chừng bị lỗi, afterAll xóa bản ghi theo tên (cả tên cũ lẫn tên mới) qua API của ứng dụng,
// và dọn nốt mọi gift còn sót tiền tố QA_ do các lần chạy bị ngắt trước đó. Không tạo category mới (dùng category có sẵn, chỉ đọc).
// [Pending Live Verification] Locator/route kế thừa từ AF100Page/AF200Page/AF300Page.
import { test, expect } from '@playwright/test';
import { AA000Page } from '../../src/pages/AA000Page.js';
import { AF100Page } from '../../src/pages/AF100Page.js';
import { AF200Page } from '../../src/pages/AF200Page.js';
import { AF300Page } from '../../src/pages/AF300Page.js';
import { AF200API, fetchAdminToken, AF200Db, hasAf200Db } from '../../src/api/AF200API.js';
import { aa000Data } from '../../src/test-data/aa000Data.js';
import { buildGiftForm, uniqueToken } from '../../src/test-data/af200Data.js';
import { routes as af300Routes, selectors as af300Selectors } from '../../src/test-data/af300Data.js';
import { env, hasAdminCredentials } from '../../src/config/env.js';
import { timeouts } from '../../src/test-data/commonData.js';

const LIFECYCLE_PREFIX = 'QA_';
const NAME_MAX = 10; // giới hạn tên gift (Q&A AF200 Q1)

/** Tên duy nhất, có tiền tố nhận diện để lưới an toàn dọn được, vẫn trong giới hạn độ dài. */
const lifecycleName = (suffix) => `${LIFECYCLE_PREFIX}${suffix}${uniqueToken(NAME_MAX - LIFECYCLE_PREFIX.length - suffix.length, '')}`.slice(0, NAME_MAX);

const basicCredentials = () => (env.basicAuthUser
  ? { username: env.basicAuthUser, password: env.basicAuthPass, send: 'always' }
  : undefined);

test.describe.configure({ mode: 'serial' });

let api;
let context;
let page;
let category;
let giftId;
const createdName = lifecycleName('c');
const updatedName = lifecycleName('u');

test.beforeAll(async ({ browser }) => {
  test.skip(!hasAdminCredentials(), 'Thiếu ADMIN_EMAIL / ADMIN_PASSWORD trong .env');
  api = await AF200API.create(await fetchAdminToken());

  // Chỉ ĐỌC category có sẵn, không tạo mới (AF300 không có endpoint xóa category -> tránh sinh rác).
  const categories = await api.getCategories();
  category = categories[0];
  test.skip(!category, 'Môi trường chưa có category nào để gắn gift test');

  // Dọn rác của lần chạy trước bị ngắt giữa chừng (chỉ gift có tiền tố QA_ do bộ test này đặt).
  for (const item of await api.listGiftItems(LIFECYCLE_PREFIX)) {
    if (item.name?.startsWith(LIFECYCLE_PREFIX)) await api.deleteGiftByName(item.name).catch(() => false);
  }

  context = await browser.newContext({ baseURL: env.baseUrl, httpCredentials: basicCredentials() });
  page = await context.newPage();
  const login = new AA000Page(page);
  await login.goto();
  await login.login(env.adminEmail, env.adminPassword);
  await expect(page).not.toHaveURL(aa000Data.routes.signInPattern, { timeout: timeouts.pageLoad });
});

test.afterAll(async () => {
  // Lưới an toàn: xóa theo cả 2 tên (nếu bước Update/Delete trên UI không chạy tới). Xóa rồi thì findGiftByName trả undefined -> bỏ qua.
  if (api) {
    for (const name of [createdName, updatedName]) await api.deleteGiftByName(name).catch(() => false);
    await api.dispose();
  }
  await context?.close();
});

test('[AF-LC-1] TẠO gift mới ở AF200 (không đụng data gốc)', async () => {
  const af200 = new AF200Page(page);
  const form = buildGiftForm({ name: createdName, categoryName: category.name });
  await af200.open();
  await af200.fillForm(form);
  const response = await af200.submitAndWaitCreate();
  expect(response.ok(), `POST /gift/ trả ${response.status()}`).toBeTruthy();

  const gift = await api.findGiftByName(createdName);
  expect(gift, 'API phải thấy gift vừa tạo').toBeTruthy();
  giftId = gift.id;
  expect(gift.name).toBe(createdName);
});

test('[AF-LC-2] TÌM đúng gift vừa tạo ở AF100 (chỉ ra 1 dòng, khớp tên)', async () => {
  test.skip(!giftId, 'Bước tạo chưa thành công');
  const af100 = new AF100Page(page);
  await af100.gotoAndWaitList();
  await af100.searchWith({ keyword: createdName });
  await expect(af100.getRowByText(createdName)).toHaveCount(1);
});

test('[AF-LC-3] SỬA gift vừa tìm ở AF300 (đổi tên) và kiểm tra đã lưu', async () => {
  test.skip(!giftId, 'Bước tạo chưa thành công');
  const af300 = new AF300Page(page);
  const af100e = new AF100Page(page);
  await af100e.gotoAndWaitList();
  await af100e.searchWith({ keyword: createdName });
  await af100e.getRowByText(createdName).locator(af300Selectors.rowEdit).first().click();
  await af300.waitReady();
  await af300.fillText('name', updatedName);
  const response = await af300.save(af300Routes.requestMatcher('gift', giftId));
  expect(response?.ok(), 'PATCH /gift/{id}/ phải thành công').toBeTruthy();

  const saved = await api.getGift(giftId).then((r) => r.json());
  expect(saved.name).toBe(updatedName);
  expect(await api.findGiftByName(createdName), 'Tên cũ không còn tồn tại').toBeUndefined();
});

test('[AF-LC-4] XÓA gift vừa sửa ở AF300', async () => {
  test.skip(!giftId, 'Bước tạo chưa thành công');
  const af300 = new AF300Page(page);
  const af100d = new AF100Page(page);
  await af100d.gotoAndWaitList();
  await af100d.searchWith({ keyword: updatedName });
  await af100d.getRowByText(updatedName).locator(af300Selectors.rowEdit).first().click();
  await af300.waitReady();
  await af300.clickDelete();
  const response = await af300.confirmDelete(af300Routes.requestMatcher('gift', giftId));
  expect(response?.ok(), 'DELETE /gift/{id}/ phải thành công').toBeTruthy();
});

test('[AF-LC-5] XÁC NHẬN đã xóa sạch: UI, API và DB không còn bản ghi', async () => {
  test.skip(!giftId, 'Bước tạo chưa thành công');
  const af100 = new AF100Page(page);
  await af100.gotoAndWaitList();
  await af100.searchWith({ keyword: updatedName });
  await expect(af100.getRowByText(updatedName)).toHaveCount(0);

  expect(await api.findGiftByName(updatedName), 'API không còn thấy gift').toBeUndefined();
  expect(await api.findGiftByName(createdName), 'Không còn bản ghi tên cũ').toBeUndefined();

  if (hasAf200Db()) { // read-only SELECT (Guardrail 8)
    const db = new AF200Db();
    const dbReachable = await db.connect().then(() => true, () => false);
    if (!dbReachable) {
      // Tunnel/DB Dev không kết nối được: tầng DB CHƯA được xác minh (UI + API ở trên vẫn đã kiểm tra), ghi chú để báo cáo không báo Pass suông.
      test.info().annotations.push({ type: 'DB-not-verified', description: 'Không kết nối được DB (kiểm tra tunnel DB_HOST/DB_PORT)' });
      return;
    }
    try {
      const row = await db.findGiftByName(updatedName);
      const stillActive = Boolean(row) && !row.deleted_at; // bản ghi xóa mềm (deleted_at) vẫn được coi là đã xóa
      expect(stillActive, 'DB không còn bản ghi chưa xóa mềm').toBeFalsy();
    } finally {
      await db.close();
    }
  }
});

// AF500 - GIFT Animation Type 演出種類 (UI trên AF200 tạo / AF300 sửa / AF100 filter + cột). Traceability: testcase_ui/AF500_testcase.md.
// Các ca Manual-Only (AF500-7, 26, 80, 86..94) KHÔNG tự động hóa - xem automation/AF500_readme.md.
// SAFETY (shared Dev): test tạo gift tên duy nhất rồi xóa ở afterAll qua API; ca lỗi hệ thống dùng mock request (page.route).
// [Pending Live Verification] locator/route suy luận từ label trong testcase, chưa kiểm chứng trên DOM thực tế.
import { test, expect } from '@playwright/test';
import { AF500Page } from '../../src/pages/AF500Page.js';
import { AF500API, AF500Db, createApiContext, loginForToken, extractId } from '../../src/api/AF500API.js';
import { hasAdminCredentials } from '../../src/config/env.js';
import {
  animationTypes, animationLabelByValue, labels, messages, routes, columns, priceChoices, radioOrder, filterOptionOrder,
  normalPriceSample, normalPriceAlt, normalPriceLimits, nonNumericPriceText, seedPrefix, seedSuffixes, uniqueGiftName, uniqueSortOrder, pngFile,
  priceCellPattern, parsePrice, hasAf500Db, isGiftCollectionUrl,
  radioSelectMatrix, disabledControlMatrix, priceListMatrix, shutterPickMatrix, freeTypingMatrix, createByPriceMatrix,
  normalBoundaryMatrix, requiredPriceMatrix, filterByTypeMatrix, columnValueMatrix, prefillMatrix,
} from '../../src/test-data/af500Data.js';
import { typedBody, normalExtras, randomKeyword, HTTP } from '../../src/test-data/apiAf500Data.js';
import { safeJson } from '../../src/utils/helpers.js';
import { STATUS } from '../../src/utils/constants.js';
import { timeouts } from '../../src/test-data/commonData.js';

test.describe.configure({ mode: 'serial' });

const imageRoute = /\.(png|jpe?g|webp|gif|svg|mp4)$/;
const [shutterLow, shutterHigh] = priceChoices.shutter;
const [contLow, contMid] = priceChoices.continuous;

let apiContext;
let api;
let db;
let af;
let ready = false;
const ctx = { categoryId: undefined };
const seeds = {};
const created = { names: [], ids: [] }; // gift do từng test tạo (dọn ở afterEach)
const seedTrack = { names: [], ids: [] }; // seed dùng chung (dọn ở afterAll)
let prefix;

const needAdmin = () => test.skip(!ready, 'Thiếu ADMIN_EMAIL / ADMIN_PASSWORD hoặc đăng nhập Admin thất bại');
const needDb = () => test.skip(!db, 'Thiếu cấu hình DB read-only (DB_* và AF500_DB_GIFT_TABLE)');

const seedByApi = async (key, type, price, extras = {}) => {
  const payload = typedBody(type, price, { name: `${prefix}${seedSuffixes[key]}`, ...extras });
  const response = await api.createGift(payload);
  expect(response.status(), `Precondition: tạo seed ${key}`).toBe(HTTP.CREATED);
  const id = extractId(await safeJson(response)) ?? (await api.findByName(payload.name))[0]?.id;
  seedTrack.ids.push(id);
  seedTrack.names.push(payload.name);
  seeds[key] = { id, name: payload.name, price };
};

test.beforeAll(async ({ browser }) => {
  if (!hasAdminCredentials()) return;
  apiContext = await createApiContext();
  const token = await loginForToken(apiContext);
  if (!token) return;
  api = new AF500API(apiContext, token);
  if (hasAf500Db()) {
    db = new AF500Db();
    await db.connect().catch(() => { db = undefined; });
  }
  ctx.categoryId = await api.firstCategoryId();
  prefix = seedPrefix();
  await api.sweepOrphans(); // rác QA_ của lần chạy bị ngắt trước đó
  await seedByApi('normalView', animationTypes.normal, normalPriceSample, normalExtras(ctx));
  await seedByApi('normalEdit', animationTypes.normal, normalPriceSample, normalExtras(ctx));
  await seedByApi('shutterView', animationTypes.shutter, shutterLow.value);
  await seedByApi('shutterEdit', animationTypes.shutter, shutterLow.value);
  await seedByApi('continuousView', animationTypes.continuous, contMid.value);
  await seedByApi('continuousEdit', animationTypes.continuous, contMid.value);
  af = await AF500Page.openSession(browser);
  await af.page.route(imageRoute, (route) => route.abort()); // Rule 05 - 5.1: chặn tài nguyên nặng
  await af.login();
  ready = true;
});

test.afterEach(async () => {
  if (!api) return;
  const batch = { ids: created.ids.splice(0), names: created.names.splice(0) };
  await api.cleanup(batch).catch(() => undefined); // idempotent: bỏ qua gift đã xóa
});

test.afterAll(async () => {
  try {
    if (api) {
      await api.cleanup({ ids: [...created.ids, ...seedTrack.ids], names: [...created.names, ...seedTrack.names] });
    }
  } finally {
    if (af) await af.close();
    if (db) await db.close().catch(() => {});
    if (apiContext) await apiContext.dispose();
  }
});

// ---------------------------------------------------------------------------
// Hàm hỗ trợ
// ---------------------------------------------------------------------------
/** Điền form tạo gift; trả về tên gift (đã ghi nhận để dọn dẹp). */
const fillCreateForm = async ({ type, price, category = false, content = false }) => {
  const name = uniqueGiftName();
  created.names.push(name);
  await af.fillBasics({ name, sortOrder: uniqueSortOrder(), icon: pngFile('icon') });
  await af.chooseType(type);
  if (type === labels.normal) {
    if (price !== undefined) await af.fillPrice(price);
    if (category) await af.chooseFirstCategory();
    if (content) await af.uploadContent(pngFile('content'));
  } else if (price) {
    await af.choosePrice(price.label);
  }
  return name;
};

/** Submit tạo gift và kiểm tra thành công: API ok, CMMSG12, về AF100. Trả về { id }. */
const submitCreateExpectSuccess = async (name) => {
  const response = await af.submitCreate();
  expect(response.ok(), `POST /gift/ -> ${response.status()}`).toBe(true);
  await expect(af.getMessage(messages.CMMSG12)).toBeVisible();
  await expect(af.page).toHaveURL(routes.listPattern);
  const id = extractId(await safeJson(response)) ?? (await api.findByName(name))[0]?.id;
  return { id };
};

const expectNotCreated = async (name) => {
  expect(await api.findByName(name)).toHaveLength(0);
};

/** Mock response của collection /gift/ theo method; trả về hàm gỡ mock. */
const mockGiftCollection = async (method, handlerFn) => {
  const matcher = (url) => isGiftCollectionUrl(url.toString());
  const handler = (route) => (route.request().method() === method ? handlerFn(route) : route.fallback());
  await af.page.route(matcher, handler);
  return () => af.page.unroute(matcher, handler);
};

const fulfillJson = (status, body) => (route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const priceLabelOf = (type, value) => priceChoices[type].find((choice) => choice.value === value).label;

const expectOnlyChecked = async (target) => {
  for (const label of radioOrder) {
    if (label === target) await expect(af.getRadio(label)).toBeChecked();
    else await expect(af.getRadio(label)).not.toBeChecked();
  }
};

const expectAllDisabled = async () => {
  for (const control of ['category', 'categoryPlus', 'content']) expect(await af.isControlDisabled(control), control).toBe(true);
};

const expectColumnAll = async (columnName, expectedText) => {
  const texts = await af.getColumnTexts(columnName);
  expect(texts.length).toBeGreaterThan(0);
  for (const text of texts) expect(text).toContain(expectedText);
};

// ===========================================================================
// I. RADIO 演出種類 TRÊN AF200 (TẠO GIFT)
// ===========================================================================
test.describe('AF500 - [I] Radio 演出種類 trên AF200', () => {
  test.beforeEach(async () => { if (ready) await af.gotoCreate(); });

  test('[AF500-1] Hiển thị đủ 3 lựa chọn radio theo thứ tự', async () => {
    needAdmin();
    await expect(af.animationTypeLabel).toBeVisible();
    await expect(af.radios).toHaveCount(radioOrder.length);
    expect(await af.getRadioLabels()).toEqual(radioOrder);
  });

  test('[AF500-2] Mặc định chọn 通常演出', async () => {
    needAdmin();
    await expectOnlyChecked(labels.normal);
  });

  for (const row of radioSelectMatrix) {
    test(`[${row.id}] ${row.title}`, async () => {
      needAdmin();
      await af.chooseType(row.target);
      await expectOnlyChecked(row.target);
    });
  }

  test('[AF500-5] Click vào text label của radio cũng chọn được', async () => {
    needAdmin();
    await af.clickTypeText(labels.shutter);
    await expect(af.getRadio(labels.shutter)).toBeChecked();
  });

  test('[AF500-6] Đổi radio bằng phím mũi tên', async () => {
    needAdmin();
    await af.getRadio(labels.normal).focus();
    await af.page.keyboard.press('ArrowRight');
    await expect(af.getRadio(labels.shutter)).toBeChecked();
    await expect(af.priceSelect).toBeVisible();
  });
});

// ===========================================================================
// II. 通常演出 - GIÁ TỰ DO, CATEGORY & CONTENT BẬT
// ===========================================================================
test.describe('AF500 - [II] 通常演出 (mặc định)', () => {
  test.beforeEach(async () => { if (ready) await af.gotoCreate(); });

  test('[AF500-8] Ô giá là textbox nhập tự do', async () => {
    needAdmin();
    expect(await af.isPriceFreeText()).toBe(true);
  });

  test('[AF500-9] Nhập giá hợp lệ 350 (không thuộc mức 5,000/10,000)', async () => {
    needAdmin();
    await af.fillPrice(normalPriceSample);
    await expect(af.priceInput).toHaveValue(String(normalPriceSample));
    await expect(af.priceError).toBeHidden();
  });

  for (const row of normalBoundaryMatrix) {
    test(`[${row.id}] Giá biên ${row.price} tạo thành công (CMMSG12)`, async () => {
      needAdmin();
      const name = await fillCreateForm({ type: labels.normal, price: row.price, content: true });
      const { id } = await submitCreateExpectSuccess(name);
      const body = await (await api.getGift(id)).json();
      expect((body.data ?? body).price).toBe(row.price);
    });
  }

  test('[AF500-12] Nhập giá 100000001 -> không tạo gift, lỗi gần field giá', async () => {
    needAdmin();
    const name = await fillCreateForm({ type: labels.normal, price: normalPriceLimits.max + 1, content: true });
    await af.clickRegister();
    await expect(af.priceError).toBeVisible();
    await expectNotCreated(name);
  });

  test('[AF500-13] Nhập ký tự chữ vào ô giá bị chặn', async () => {
    needAdmin();
    await af.typePrice(nonNumericPriceText);
    await expect(af.priceInput).toHaveValue('');
  });

  test('[AF500-14] Category được phép chọn, nút + click được', async () => {
    needAdmin();
    await expect(af.categoryPulldown).toBeEnabled();
    const options = await af.readCategoryOptions();
    test.skip(options.length === 0, 'Chưa có category nào (GET /gift/category/ rỗng)');
    const chosen = await af.chooseFirstCategory();
    await expect(af.categoryPulldown).toContainText(chosen);
    await expect(af.categoryPlus).toBeEnabled();
  });

  test('[AF500-15] ギフトコンテンツ được phép upload', async () => {
    needAdmin();
    expect(await af.isContentDisabled()).toBe(false);
    await af.uploadContent(pngFile('content'));
    await expect(af.contentFileName.first()).toBeVisible();
  });

  test('[AF500-16] Tạo gift 通常演出 đầy đủ thông tin', async () => {
    needAdmin();
    test.skip(!ctx.categoryId, 'Chưa có category nào để chọn');
    const name = await fillCreateForm({ type: labels.normal, price: normalPriceSample, category: true, content: true });
    const { id } = await submitCreateExpectSuccess(name);
    await af.search({ keyword: name });
    expect(await af.getCellText(af.getRowByText(name), columns.animationType)).toBe(labels.normal);
    if (db) expect((await db.getGiftById(id)).animation_type).toBe(animationTypes.normal);
  });

  test('[AF500-17] Tạo 通常演出 thiếu ギフトコンテンツ -> lỗi required', async () => {
    needAdmin();
    const name = await fillCreateForm({ type: labels.normal, price: normalPriceSample });
    await af.clickRegister();
    await expect(af.getMessage(messages.requiredContent)).toBeVisible();
    await expectNotCreated(name);
  });
});

// ===========================================================================
// III + IV. シャッター演出 / 継続演出
// ===========================================================================
test.describe('AF500 - [III/IV] シャッター演出 & 継続演出', () => {
  test.beforeEach(async () => { if (ready) await af.gotoCreate(); });

  for (const row of freeTypingMatrix) {
    test(`[${row.id}] ${row.type}: ô giá chỉ cho chọn, không nhập tự do`, async () => {
      needAdmin();
      await af.chooseType(row.type);
      await expect(af.priceSelect).toBeVisible();
      expect(await af.isPriceFreeText()).toBe(false);
      await expect(af.priceInput).toHaveCount(0);
    });
  }

  for (const row of priceListMatrix) {
    test(`[${row.id}] ${row.title}`, async () => {
      needAdmin();
      await af.chooseType(row.type);
      expect(await af.readPriceOptions()).toEqual(row.expected);
    });
  }

  test('[AF500-20] Mặc định ô giá khi vừa chọn Shutter là chưa chọn', async () => {
    needAdmin();
    await af.chooseType(labels.shutter);
    for (const choice of priceChoices.shutter) await expect(af.priceSelect).not.toContainText(choice.label);
  });

  for (const row of shutterPickMatrix) {
    test(`[${row.id}] Shutter chọn giá ${row.choice.label}`, async () => {
      needAdmin();
      await af.chooseType(labels.shutter);
      await af.choosePrice(row.choice.label);
      await expect(af.priceSelect).toContainText(row.choice.label);
    });
  }

  for (const row of disabledControlMatrix) {
    test(`[${row.id}] ${row.title}`, async () => {
      needAdmin();
      await af.chooseType(row.type);
      expect(await af.isControlDisabled(row.control)).toBe(true);
    });
  }

  test('[AF500-33] Danh sách giá Continuous khác Shutter', async () => {
    needAdmin();
    await af.chooseType(labels.shutter);
    const shutterOptions = await af.readPriceOptions();
    await af.chooseType(labels.continuous);
    const continuousOptions = await af.readPriceOptions();
    expect(shutterOptions).toHaveLength(priceChoices.shutter.length);
    expect(continuousOptions).toHaveLength(priceChoices.continuous.length);
    expect(continuousOptions.length).toBeGreaterThan(shutterOptions.length);
  });

  for (const row of createByPriceMatrix) {
    test(`[${row.id}] Tạo ${row.type} giá ${row.choice.label}`, async () => {
      needAdmin();
      const name = await fillCreateForm({ type: row.type, price: row.choice });
      await submitCreateExpectSuccess(name);
      await af.search({ keyword: name });
      const rowLocator = af.getRowByText(name);
      expect(await af.getCellText(rowLocator, columns.animationType)).toBe(row.type);
      expect(await af.getCellText(rowLocator, columns.price)).toMatch(priceCellPattern(row.choice.value));
    });
  }

  test('[AF500-29] DB lưu animation_type=2, category_id và image null (Shutter)', async () => {
    needAdmin();
    needDb();
    const name = await fillCreateForm({ type: labels.shutter, price: shutterLow });
    const { id } = await submitCreateExpectSuccess(name);
    const row = await db.getGiftById(id);
    expect(row.animation_type).toBe(animationTypes.shutter);
    expect(row.price).toBe(shutterLow.value);
    expect(row.category_id ?? null).toBeNull();
    expect(row.image ?? null).toBeNull();
  });

  test('[AF500-41] DB lưu animation_type=3, category_id và image null (Continuous)', async () => {
    needAdmin();
    needDb();
    const name = await fillCreateForm({ type: labels.continuous, price: contMid });
    const { id } = await submitCreateExpectSuccess(name);
    const row = await db.getGiftById(id);
    expect(row.animation_type).toBe(animationTypes.continuous);
    expect(row.price).toBe(contMid.value);
    expect(row.category_id ?? null).toBeNull();
    expect(row.image ?? null).toBeNull();
  });

  for (const row of requiredPriceMatrix) {
    test(`[${row.id}] Tạo ${row.type} khi chưa chọn giá -> lỗi required`, async () => {
      needAdmin();
      const name = await fillCreateForm({ type: row.type });
      await af.clickRegister();
      await expect(af.getMessage(messages.requiredPrice)).toBeVisible();
      await expectNotCreated(name);
    });
  }
});

// ===========================================================================
// V. CHUYỂN ĐỔI QUA LẠI GIỮA CÁC RADIO (Q1 = Option A)
// ===========================================================================
test.describe('AF500 - [V] Chuyển đổi radio', () => {
  test.beforeEach(async () => { if (ready) await af.gotoCreate(); });

  test('[AF500-43] 通常演出 -> シャッター演出: giá tự do bị reset', async () => {
    needAdmin();
    await af.fillPrice(normalPriceAlt);
    await af.chooseType(labels.shutter);
    await expect(af.priceSelect).toBeVisible();
    expect(await af.isPriceFreeText()).toBe(false);
    await expect(af.priceSelect).not.toContainText(String(normalPriceAlt));
  });

  test('[AF500-44] 通常演出 -> シャッター演出: category đã chọn bị clear (Q1)', async () => {
    needAdmin();
    const chosen = await af.chooseFirstCategory();
    test.skip(!chosen, 'Chưa có category nào để chọn');
    await af.chooseType(labels.shutter);
    expect(await af.isControlDisabled('category')).toBe(true);
    await expect(af.categoryPulldown).not.toContainText(chosen);
  });

  test('[AF500-45] 通常演出 -> シャッター演出: content đã upload bị clear (Q1)', async () => {
    needAdmin();
    await af.uploadContent(pngFile('content'));
    await af.chooseType(labels.shutter);
    expect(await af.isContentDisabled()).toBe(true);
    await expect(af.contentFileName).toHaveCount(0);
  });

  test('[AF500-46] シャッター演出 -> 通常演出: dữ liệu cũ không khôi phục (Q1)', async () => {
    needAdmin();
    await af.fillPrice(normalPriceAlt);
    const chosen = await af.chooseFirstCategory();
    await af.uploadContent(pngFile('content'));
    await af.chooseType(labels.shutter);
    await af.chooseType(labels.normal);
    await expect(af.priceInput).toHaveValue('');
    expect(await af.isContentDisabled()).toBe(false);
    await expect(af.categoryPulldown).toBeEnabled();
    if (chosen) await expect(af.categoryPulldown).not.toContainText(chosen);
    await expect(af.contentFileName).toHaveCount(0);
  });

  test('[AF500-47] シャッター演出 -> 通常演出: ô giá về textbox tự do', async () => {
    needAdmin();
    await af.chooseType(labels.shutter);
    await af.choosePrice(shutterLow.label);
    await af.chooseType(labels.normal);
    expect(await af.isPriceFreeText()).toBe(true);
    await expect(af.priceInput).toHaveValue('');
  });

  test('[AF500-48] シャッター演出 -> 継続演出: danh sách giá mở rộng thành 4 mức', async () => {
    needAdmin();
    await af.chooseType(labels.shutter);
    await af.choosePrice(shutterLow.label);
    await af.chooseType(labels.continuous);
    expect(await af.readPriceOptions()).toEqual(priceChoices.continuous.map((choice) => choice.label));
    test.info().annotations.push({ type: 'behavior', description: `Giá sau khi đổi: ${(await af.priceSelect.innerText()).trim()}` });
  });

  test('[AF500-49] 継続演出 -> シャッター演出: giá 1000pt bị reset, 登録 không gửi giá không hợp lệ', async () => {
    needAdmin();
    await af.chooseType(labels.continuous);
    await af.choosePrice(contLow.label);
    await af.chooseType(labels.shutter);
    await expect(af.priceSelect).not.toContainText(contLow.label);
    const sent = [];
    const unmock = await mockGiftCollection('POST', (route) => {
      sent.push(route.request().postDataJSON());
      return fulfillJson(STATUS.UNPROCESSABLE, { detail: [] })(route);
    });
    try {
      const name = uniqueGiftName();
      await af.fillBasics({ name, sortOrder: uniqueSortOrder(), icon: pngFile('icon') });
      await af.clickRegister();
      await expect(af.getMessage(messages.requiredPrice)).toBeVisible();
    } finally {
      await unmock();
    }
    expect(sent.filter((body) => body.price === contLow.value)).toHaveLength(0);
  });

  test('[AF500-50] Category & content vẫn disable khi chuyển Shutter <-> Continuous', async () => {
    needAdmin();
    await af.chooseType(labels.shutter);
    await af.chooseType(labels.continuous);
    await expectAllDisabled();
  });

  test('[AF500-51] Payload sau khi đổi radio không chứa category_id/image cũ', async () => {
    needAdmin();
    await af.chooseFirstCategory();
    await af.uploadContent(pngFile('content'));
    await af.chooseType(labels.shutter);
    await af.choosePrice(shutterLow.label);
    await af.fillBasics({ name: uniqueGiftName(), sortOrder: uniqueSortOrder(), icon: pngFile('icon') });
    const unmock = await mockGiftCollection('POST', fulfillJson(HTTP.CREATED, { id: 0 })); // mock: không tạo gift thật
    try {
      const [request] = await Promise.all([
        af.page.waitForRequest((req) => req.method() === 'POST' && isGiftCollectionUrl(req.url())),
        af.clickRegister(),
      ]);
      const payload = request.postDataJSON();
      expect(payload.animation_type).toBe(animationTypes.shutter);
      expect(payload.price).toBe(shutterLow.value);
      expect(payload.category_id ?? null).toBeNull();
      expect(payload.image ?? null).toBeNull();
    } finally {
      await unmock();
    }
  });
});

// ===========================================================================
// VI. ĐỒNG BỘ TRÊN AF300 (SỬA GIFT)
// ===========================================================================
test.describe('AF500 - [VI] AF300 sửa gift', () => {
  for (const row of prefillMatrix) {
    test(`[${row.id}] Mở gift ${row.radio} trên AF300 -> pre-fill đúng`, async () => {
      needAdmin();
      const seed = seeds[row.seed];
      await af.gotoEditByName(seed.name);
      await expect(af.getRadio(row.radio)).toBeChecked();
      if (row.radio === labels.normal) {
        await expect(af.priceInput).toHaveValue(String(seed.price));
        await expect(af.categoryPulldown).toBeEnabled();
        expect(await af.isContentDisabled()).toBe(false);
      } else {
        const priceType = row.radio === labels.shutter ? 'shutter' : 'continuous';
        await expect(af.priceSelect).toContainText(priceLabelOf(priceType, seed.price));
        await expectAllDisabled();
      }
    });
  }

  test('[AF500-55] Đổi giá Shutter từ 5,000 sang 10,000', async () => {
    needAdmin();
    const seed = seeds.shutterEdit;
    await af.gotoEditByName(seed.name);
    await af.choosePrice(shutterHigh.label);
    const response = await af.submitUpdate();
    expect(response.ok()).toBe(true);
    await expect(af.getMessage(messages.CMMSG13)).toBeVisible();
    await af.gotoList();
    await af.search({ keyword: seed.name });
    expect(await af.getCellText(af.getRowByText(seed.name), columns.price)).toMatch(priceCellPattern(shutterHigh.value));
  });

  test('[AF500-56] Đổi giá Continuous từ 3000pt sang 1000pt', async () => {
    needAdmin();
    const seed = seeds.continuousEdit;
    await af.gotoEditByName(seed.name);
    await af.choosePrice(contLow.label);
    const response = await af.submitUpdate();
    expect(response.ok()).toBe(true);
    await expect(af.getMessage(messages.CMMSG13)).toBeVisible();
    const gift = await (await api.getGift(seed.id)).json();
    expect((gift.data ?? gift).price).toBe(contLow.value);
  });

  test('[AF500-57] Đổi 通常演出 -> シャッター演出 rồi lưu (category/image = null)', async () => {
    needAdmin();
    const seed = seeds.normalEdit;
    await af.gotoEditByName(seed.name);
    await af.chooseType(labels.shutter);
    await af.choosePrice(shutterLow.label);
    const response = await af.submitUpdate();
    expect(response.ok()).toBe(true);
    await expect(af.getMessage(messages.CMMSG13)).toBeVisible();
    const gift = (await (await api.getGift(seed.id)).json());
    const data = gift.data ?? gift;
    expect(data.animation_type).toBe(animationTypes.shutter);
    expect(data.category_id ?? null).toBeNull();
    expect(data.image ?? null).toBeNull();
    await af.gotoList();
    await af.search({ keyword: seed.name });
    expect(await af.getCellText(af.getRowByText(seed.name), columns.animationType)).toBe(labels.shutter);
  });

  test('[AF500-58] Đổi シャッター演出 -> 通常演出 chưa nhập giá/content -> lỗi required', async () => {
    needAdmin();
    const seed = seeds.shutterView;
    await af.gotoEditByName(seed.name);
    await af.chooseType(labels.normal);
    await af.clickUpdate();
    await expect(af.getMessage(messages.requiredPrice)).toBeVisible();
    const gift = await (await api.getGift(seed.id)).json();
    expect((gift.data ?? gift).animation_type).toBe(animationTypes.shutter);
  });

  test('[AF500-59] Category & content disable trên AF300 khi chọn Continuous', async () => {
    needAdmin();
    await af.gotoEditByName(seeds.normalView.name);
    await af.chooseType(labels.continuous);
    await expectAllDisabled();
  });
});

// ===========================================================================
// VII. FILTER 演出種類 TRÊN AF100
// ===========================================================================
test.describe('AF500 - [VII] Filter 演出種類 trên AF100', () => {
  test.beforeEach(async () => { if (ready) await af.gotoList(); });

  test('[AF500-60] Pulldown hiển thị đủ 4 option theo thứ tự', async () => {
    needAdmin();
    expect(await af.readFilterOptions()).toEqual(filterOptionOrder);
  });

  test('[AF500-61] Mặc định 全て演出種類, bảng hiển thị cả 3 loại gift', async () => {
    needAdmin();
    await expect(af.animationFilter).toContainText(labels.allTypes);
    await af.search({ keyword: prefix });
    const types = new Set(await af.getColumnTexts(columns.animationType));
    for (const label of radioOrder) expect(types.has(label), label).toBe(true);
  });

  for (const row of filterByTypeMatrix) {
    test(`[${row.id}] Lọc ${row.type}`, async () => {
      needAdmin();
      await af.search({ type: row.type });
      await expectColumnAll(columns.animationType, row.type);
    });
  }

  test('[AF500-65] Chọn lại 全て演出種類 hiển thị toàn bộ', async () => {
    needAdmin();
    await af.search({ keyword: prefix, type: labels.shutter });
    await expectColumnAll(columns.animationType, labels.shutter);
    await af.search({ type: labels.allTypes });
    const types = new Set(await af.getColumnTexts(columns.animationType));
    for (const label of radioOrder) expect(types.has(label), label).toBe(true);
  });

  test('[AF500-66] Kết hợp với keyword (AND)', async () => {
    needAdmin();
    await af.search({ keyword: seeds.shutterView.name, type: labels.shutter });
    await expectColumnAll(columns.animationType, labels.shutter);
    await expectColumnAll(columns.name, seeds.shutterView.name);
  });

  test('[AF500-67] Kết hợp với status 公開 và 継続演出', async () => {
    needAdmin();
    await af.search({ status: labels.statusPublic, type: labels.continuous });
    await expectColumnAll(columns.animationType, labels.continuous);
    await expectColumnAll(columns.status, labels.statusPublic);
  });

  test('[AF500-68] Shutter + category bất kỳ trả rỗng', async () => {
    needAdmin();
    test.skip(!ctx.categoryId, 'Chưa có category nào để lọc');
    await af.search({ categoryFirst: true, type: labels.shutter });
    await expect(af.emptyState).toBeVisible();
  });

  test('[AF500-69] Lọc ra kết quả rỗng hiển thị thông báo không có dữ liệu', async () => {
    needAdmin();
    await af.search({ keyword: randomKeyword(), type: labels.continuous });
    await expect(af.emptyState).toBeVisible();
  });

  test('[AF500-70] Nút クリア reset pulldown 演出種類', async () => {
    needAdmin();
    await af.search({ type: labels.shutter });
    await Promise.all([af.waitListResponse(), af.clearFilters()]);
    await expect(af.animationFilter).toContainText(labels.allTypes);
  });

  test('[AF500-71] Filter giữ nguyên khi chuyển trang', async () => {
    needAdmin();
    await af.search({ type: labels.normal });
    test.skip(!(await af.hasNextPage()), 'Không đủ > 10 gift 通常演出 để có trang 2');
    await af.goNextPage();
    await expectColumnAll(columns.animationType, labels.normal);
  });

  test('[AF500-72] Filter giữ nguyên khi sort cột 値段', async () => {
    needAdmin();
    await af.search({ keyword: prefix, type: labels.continuous });
    await af.sortByColumn(columns.price);
    await expectColumnAll(columns.animationType, labels.continuous);
    const prices = (await af.getColumnTexts(columns.price)).map(parsePrice);
    expect(prices.length).toBeGreaterThanOrEqual(2);
    const ascending = [...prices].sort((a, b) => a - b);
    expect([ascending, [...ascending].reverse()]).toContainEqual(prices);
  });

  test('[AF500-73] Request GET /gift/ gửi đúng animation_type theo option', async () => {
    needAdmin();
    const isListGet = (req) => req.method() === 'GET' && isGiftCollectionUrl(req.url());
    await af.chooseFilterOption(af.animationFilter, labels.shutter);
    const [filtered] = await Promise.all([af.page.waitForRequest(isListGet), af.searchButton.click()]);
    expect(new URL(filtered.url()).searchParams.get('animation_type')).toBe(String(animationTypes.shutter));
    await af.chooseFilterOption(af.animationFilter, labels.allTypes);
    const [unfiltered] = await Promise.all([af.page.waitForRequest(isListGet), af.searchButton.click()]);
    expect(new URL(unfiltered.url()).searchParams.has('animation_type')).toBe(false);
  });
});

// ===========================================================================
// VIII. CỘT 演出種類 TRÊN BẢNG AF100
// ===========================================================================
test.describe('AF500 - [VIII] Cột 演出種類 trên AF100', () => {
  test.beforeEach(async () => { if (ready) await af.gotoList(); });

  test('[AF500-74] Header cột 演出種類 hiển thị trên bảng', async () => {
    needAdmin();
    expect(await af.hasColumn(columns.animationType)).toBe(true);
  });

  for (const row of columnValueMatrix) {
    test(`[${row.id}] Gift ${row.expected} hiển thị đúng ở cột 演出種類`, async () => {
      needAdmin();
      const seed = seeds[row.seed];
      await af.search({ keyword: seed.name });
      expect(await af.getCellText(af.getRowByText(seed.name), columns.animationType)).toBe(row.expected);
    });
  }

  test('[AF500-78] Giá trị cột khớp với DB animation_type', async () => {
    needAdmin();
    needDb();
    await af.search({ keyword: prefix });
    for (const key of ['normalView', 'shutterView', 'continuousView']) {
      const seed = seeds[key];
      const uiText = await af.getCellText(af.getRowByText(seed.name), columns.animationType);
      const dbRow = await db.getGiftById(seed.id);
      expect(uiText, key).toBe(animationLabelByValue[dbRow.animation_type]);
    }
  });

  test('[AF500-79] Gift Shutter/Continuous không category hiển thị trống hoặc 未設定', async () => {
    needAdmin();
    await af.search({ keyword: prefix });
    for (const key of ['shutterView', 'continuousView']) {
      const text = await af.getCellText(af.getRowByText(seeds[key].name), columns.category);
      expect(text, key).toMatch(new RegExp(`^(${labels.unsetCategory})?$`));
    }
  });

  test('[AF500-81] Gift vừa tạo ở AF200 xuất hiện đúng type trên AF100', async () => {
    needAdmin();
    await af.gotoCreate();
    const name = await fillCreateForm({ type: labels.continuous, price: contMid });
    await submitCreateExpectSuccess(name);
    await af.search({ keyword: name });
    expect(await af.getCellText(af.getRowByText(name), columns.animationType)).toBe(labels.continuous);
  });
});

// ===========================================================================
// IX. XỬ LÝ LỖI HỆ THỐNG
// ===========================================================================
test.describe('AF500 - [IX] Xử lý lỗi hệ thống', () => {
  test('[AF500-82] Mất mạng khi tạo gift (CMMSG8)', async () => {
    needAdmin();
    await af.gotoCreate();
    const name = await fillCreateForm({ type: labels.shutter, price: shutterLow });
    const context = af.page.context();
    await context.setOffline(true);
    try {
      await af.clickRegister();
      await expect(af.getMessage(messages.CMMSG8)).toBeVisible();
    } finally {
      await context.setOffline(false);
    }
    await expectNotCreated(name);
  });

  test('[AF500-83] Lỗi server 500 khi tạo gift (CMMSG1)', async () => {
    needAdmin();
    await af.gotoCreate();
    await fillCreateForm({ type: labels.shutter, price: shutterLow });
    const unmock = await mockGiftCollection('POST', fulfillJson(STATUS.SERVER_ERROR, { detail: 'error' }));
    try {
      await af.clickRegister();
      await expect(af.getMessage(messages.CMMSG1)).toBeVisible();
    } finally {
      await unmock();
    }
  });

  test('[AF500-84] Hết phiên khi tạo gift (CMMSG10/CMMSG4) -> chuyển về Login', async () => {
    needAdmin();
    await af.gotoCreate();
    await fillCreateForm({ type: labels.shutter, price: shutterLow });
    const unmock = await mockGiftCollection('POST', fulfillJson(STATUS.UNAUTHORIZED, { detail: messages.CMMSG10 }));
    try {
      await af.clickRegister();
      await expect.soft(af.getMessage(messages.sessionExpiredPattern)).toBeVisible();
      await expect(af.page).toHaveURL(routes.signInPattern, { timeout: timeouts.pageLoad });
    } finally {
      await unmock();
    }
  });

  test('[AF500-85] Lỗi server 500 khi lọc 演出種類 (CMMSG1), bảng giữ trạng thái trước đó', async () => {
    needAdmin();
    await af.gotoList();
    const rowsBefore = await af.getRowCount();
    const unmock = await mockGiftCollection('GET', fulfillJson(STATUS.SERVER_ERROR, { detail: 'error' }));
    try {
      await af.search({ type: labels.shutter });
      await expect(af.getMessage(messages.CMMSG1)).toBeVisible();
    } finally {
      await unmock();
    }
    expect(await af.getRowCount()).toBe(rowsBefore);
  });
});

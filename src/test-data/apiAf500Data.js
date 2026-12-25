// API test data cho AF500: animation_type trên POST /gift/, GET /gift/, GET /gift/{id}/, PATCH /gift/{id}/.
// Ma trận Data-Driven (Rule 05 - 5.5): mỗi dòng = 1 test, ID nằm trong tiêu đề. Payload sinh động qua factory.
import { STATUS } from '../utils/constants.js';
import { shortId } from '../utils/helpers.js';
import {
  animationTypes, iconValue, imageValue, uniqueGiftName, uniqueSortOrder, normalPriceLimits, normalPriceSample, priceChoices,
} from './af500Data.js';

export const HTTP = { ...STATUS, CREATED: 201, NOT_FOUND: 404 };
export const REJECT = [HTTP.BAD_REQUEST, HTTP.UNPROCESSABLE]; // rule A5: spec ghi 400, Swagger thực tế 422
export const REJECT_OR_NOT_FOUND = [HTTP.BAD_REQUEST, HTTP.NOT_FOUND, HTTP.UNPROCESSABLE];
export const CREATED_OR_REJECT = [HTTP.CREATED, ...REJECT];

export const fields = { type: 'animation_type', price: 'price', category: 'category_id', image: 'image', imageName: 'image_name' };
export const nonexistentId = 999999; // A11: id không tồn tại
export const invalidPathId = () => `abc${shortId(3)}`;
export const filterKeys = { type: 'animation_type', keyword: 'keyword', status: 'status', category: 'category', page: 'page', perPage: 'items_per_page' };

export const [shutterLow, shutterHigh] = priceChoices.shutter.map((c) => c.value);
export const [contLow, contMid, contHigh, contTop] = priceChoices.continuous.map((c) => c.value);

/** Body gift hợp lệ mặc định (通常演出, giá tự do), ghi đè theo từng ca. */
export const giftBody = (overrides = {}) => ({
  name: uniqueGiftName(),
  icon: iconValue(),
  icon_name: `icon_${shortId(6)}.png`,
  sort_order: uniqueSortOrder(),
  status: true,
  animation_type: animationTypes.normal,
  price: normalPriceSample,
  ...overrides,
});

export const typedBody = (type, price, extra = {}) => giftBody({ animation_type: type, price, ...extra });

/** Field chỉ dành cho 通常演出: category (nếu có) + image. */
export const normalExtras = (ctx) => ({
  ...(ctx.categoryId ? { category_id: ctx.categoryId } : {}),
  image: imageValue(),
  image_name: `image_${shortId(6)}.png`,
});

export const without = (body, ...keys) => {
  const copy = { ...body };
  keys.forEach((key) => delete copy[key]);
  return copy;
};

/** Access token giả đã hết hạn (exp trong quá khứ, chữ ký ngẫu nhiên) -> luôn bị từ chối 401. */
export const expiredToken = () => {
  const encode = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const past = Math.floor(Date.now() / 1000) - 3600;
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: shortId(6), exp: past })}.${shortId(16)}`;
};
export const garbageToken = () => `abc${shortId(3)}`;

// ---------------------------------------------------------------------------
// POST /gift/ - ca tạo thành công (kiểm tra GET /gift/{id}/ sau khi tạo)
// category/image: 'set' | 'null' | 'any'
// ---------------------------------------------------------------------------
export const createPositiveCases = [
  { id: 'AF500-API-08', title: 'Tạo 通常演出 giá tự do 350 + category + image', build: (c) => typedBody(1, 350, normalExtras(c)), want: { type: 1, price: 350, category: 'ctx', image: 'set' } },
  { id: 'AF500-API-09', title: 'Tạo シャッター演出 giá 5000', build: () => typedBody(2, shutterLow), want: { type: 2, price: 5000, category: 'null', image: 'null' } },
  { id: 'AF500-API-10', title: 'Tạo 継続演出 giá 1000', build: () => typedBody(3, contLow), want: { type: 3, price: 1000, category: 'null', image: 'any' } },
  { id: 'AF500-API-23', title: 'Shutter giá 5000', build: () => typedBody(2, shutterLow), want: { type: 2, price: 5000, category: 'any', image: 'any' } },
  { id: 'AF500-API-24', title: 'Shutter giá 10000', build: () => typedBody(2, shutterHigh), want: { type: 2, price: 10000, category: 'any', image: 'any' } },
  { id: 'AF500-API-35', title: 'Continuous giá 1000', build: () => typedBody(3, contLow), want: { type: 3, price: 1000, category: 'any', image: 'any' } },
  { id: 'AF500-API-36', title: 'Continuous giá 3000', build: () => typedBody(3, contMid), want: { type: 3, price: 3000, category: 'any', image: 'any' } },
  { id: 'AF500-API-37', title: 'Continuous giá 5000', build: () => typedBody(3, contHigh), want: { type: 3, price: 5000, category: 'any', image: 'any' } },
  { id: 'AF500-API-38', title: 'Continuous giá 10000', build: () => typedBody(3, contTop), want: { type: 3, price: 10000, category: 'any', image: 'any' } },
  { id: 'AF500-API-48', title: 'Normal giá biên dưới 1', build: (c) => typedBody(1, normalPriceLimits.min, normalExtras(c)), want: { type: 1, price: 1, category: 'any', image: 'any' } },
  { id: 'AF500-API-49', title: 'Normal giá biên trên 100000000', build: (c) => typedBody(1, normalPriceLimits.max, normalExtras(c)), want: { type: 1, price: 100000000, category: 'any', image: 'any' } },
  { id: 'AF500-API-59', title: 'Normal không gửi category_id -> category null', build: (c) => typedBody(1, 350, without(normalExtras(c), 'category_id')), want: { type: 1, price: 350, category: 'null', image: 'any' } },
  { id: 'AF500-API-63', title: 'Gift tạo xong lưu đúng animation_type (GET /gift/{id}/)', build: () => typedBody(2, shutterHigh), want: { type: 2, price: 10000, category: 'any', image: 'any' } },
];

// ---------------------------------------------------------------------------
// POST /gift/ - ca bị từ chối (400/422, không tạo gift). `named: false` = body không có name để tra cứu.
// ---------------------------------------------------------------------------
const rejectRow = (id, title, build, extra = {}) => ({ id, title, build, expected: REJECT, ...extra });
const withType = (type, price = 350) => giftBody({ animation_type: type, price });

export const createRejectCases = [
  rejectRow('AF500-API-11', 'Không gửi animation_type', () => without(giftBody(), 'animation_type')),
  rejectRow('AF500-API-12', 'animation_type = ""', () => withType('')),
  rejectRow('AF500-API-13', 'animation_type = null', () => withType(null)),
  rejectRow('AF500-API-14', 'animation_type = 0', () => withType(0)),
  rejectRow('AF500-API-15', 'animation_type = 4', () => withType(4)),
  rejectRow('AF500-API-16', 'animation_type = -1', () => withType(-1)),
  rejectRow('AF500-API-17', 'animation_type = 1.5', () => withType(1.5)),
  rejectRow('AF500-API-18', 'animation_type = "abc"', () => withType('abc')),
  rejectRow('AF500-API-19', 'animation_type = "shutter" (tên thay vì số)', () => withType('shutter', shutterLow)),
  rejectRow('AF500-API-20', 'animation_type = "@#$"', () => withType('@#$')),
  rejectRow('AF500-API-21', 'animation_type = [2] (mảng)', () => withType([2], shutterLow)),
  // Shutter: giá ngoài 5000/10000
  ...[[25, 4999], [26, 5001], [27, 9999], [28, 10001], [29, 1000], [30, 3000], [31, 0], [32, -5000]].map(([n, price]) =>
    rejectRow(`AF500-API-${n}`, `Shutter giá ${price} (ngoài 5000/10000)`, () => withType(2, price))),
  rejectRow('AF500-API-33', 'Shutter giá null', () => withType(2, null)),
  // Continuous: giá ngoài 1000/3000/5000/10000
  ...[[39, 999], [40, 1001], [41, 2000], [42, 4000], [43, 10001], [44, 500], [45, 0], [46, -1000]].map(([n, price]) =>
    rejectRow(`AF500-API-${n}`, `Continuous giá ${price} (ngoài danh sách)`, () => withType(3, price))),
  rejectRow('AF500-API-47', 'Continuous giá null', () => withType(3, null)),
  // Normal: giá ngoài 1..100000000 / sai kiểu
  rejectRow('AF500-API-50', 'Normal giá 0', () => withType(1, 0)),
  rejectRow('AF500-API-51', 'Normal giá 100000001', () => withType(1, normalPriceLimits.max + 1)),
  rejectRow('AF500-API-52', 'Normal giá thập phân 350.5', () => withType(1, 350.5)),
  rejectRow('AF500-API-53', 'Normal giá chuỗi "abc"', () => withType(1, 'abc')),
];

/** category_id không tồn tại (A11): 400/404/422. */
createRejectCases.forEach((row) => {
  const n = Number(row.id.split('-').pop());
  if (n >= 11 && n <= 21) row.field = fields.type;
  if ([33, 47, 50, 51, 52, 53].includes(n)) row.field = fields.price;
});

export const paging = { page: 2, perPage: 10 };
export const randomKeyword = () => `zz${shortId(8)}`;

export const missingCategoryCase = {
  id: 'AF500-API-60',
  title: 'Normal với category_id không tồn tại',
  build: (c) => typedBody(1, 350, { category_id: nonexistentId, image: normalExtras(c).image }),
  expected: REJECT_OR_NOT_FOUND,
};

/** Body rỗng / {} - không thể tra cứu theo name. */
export const emptyBodyCases = [
  { id: 'AF500-API-61', title: 'Body rỗng', raw: true, requiredFields: [fields.type] },
  { id: 'AF500-API-62', title: 'Body {}', raw: false, requiredFields: [fields.type, fields.price] },
];

// ---------------------------------------------------------------------------
// POST /gift/ - ca "ghi nhận hành vi" (201 hoặc 400/422). `created` = kiểm tra khi BE nhận (201).
// ---------------------------------------------------------------------------
export const createFlexibleCases = [
  { id: 'AF500-API-22', title: 'animation_type="2" (coerce)', build: () => withType('2', shutterLow), created: { type: 2, price: 5000 } },
  { id: 'AF500-API-34', title: 'Shutter giá chuỗi "5000" (coerce)', build: () => withType(2, String(shutterLow)), created: { type: 2, price: 5000 } },
  { id: 'AF500-API-54', title: 'Shutter kèm category_id', build: (c) => typedBody(2, shutterLow, { category_id: c.categoryId ?? nonexistentId }), created: { type: 2, category: 'null' }, needsCategory: true },
  { id: 'AF500-API-55', title: 'Shutter kèm image + image_name', build: () => typedBody(2, shutterLow, { image: imageValue(), image_name: `image_${shortId(6)}.png` }), created: { type: 2, image: 'null' } },
  { id: 'AF500-API-56', title: 'Continuous kèm category_id', build: (c) => typedBody(3, contMid, { category_id: c.categoryId ?? nonexistentId }), created: { type: 3, category: 'null' }, needsCategory: true },
  { id: 'AF500-API-57', title: 'Continuous kèm image + image_name', build: () => typedBody(3, contMid, { image: imageValue(), image_name: `image_${shortId(6)}.png` }), created: { type: 3, image: 'null' } },
  { id: 'AF500-API-58', title: 'Normal không gửi image (Q27 AF200)', build: (c) => typedBody(1, 350, without(normalExtras(c), 'image', 'image_name')), created: { type: 1 } },
  { id: 'AF500-API-64', title: 'name chứa script XSS (Shutter)', build: () => giftBody({ name: '<script>alert(1)</script>', animation_type: 2, price: shutterLow }), created: { type: 2 }, noLookup: true },
];

// ---------------------------------------------------------------------------
// GET /gift/ - bộ lọc animation_type
// ---------------------------------------------------------------------------
export const typeFilterCases = [
  { id: 'AF500-API-65', type: 1 },
  { id: 'AF500-API-66', type: 2 },
  { id: 'AF500-API-67', type: 3 },
];

export const invalidFilterCases = [
  { id: 'AF500-API-70', value: '0' },
  { id: 'AF500-API-71', value: '4' },
  { id: 'AF500-API-72', value: 'abc' },
  { id: 'AF500-API-73', value: '-1' },
  { id: 'AF500-API-74', value: '1.5' },
];

/** Query string có thể lặp key (multi-value), giữ nguyên giá trị rỗng. */
export const buildQuery = (params = []) => {
  const entries = Array.isArray(params) ? params : Object.entries(params);
  const search = new URLSearchParams();
  entries.forEach(([key, value]) => search.append(key, String(value)));
  const text = search.toString();
  return text ? `?${text}` : '';
};

// ---------------------------------------------------------------------------
// PATCH /gift/{id}/
// source: gift tạo trước khi PATCH; patch: (srcBody, ctx) => body gửi đi; after: trạng thái mong đợi sau đó
// ---------------------------------------------------------------------------
const patchRow = (id, title, source, patch, expected, after) => ({ id, title, source, patch, expected, after });
const OK = [HTTP.OK];
const keep = (src) => without(src, 'category_id', 'image', 'image_name');

export const patchCases = [
  patchRow('AF500-API-84', 'Shutter đổi giá 5000 -> 10000', { type: 2, price: shutterLow }, (s) => ({ ...s, price: shutterHigh }), OK, { type: 2, price: 10000 }),
  patchRow('AF500-API-85', 'Continuous đổi giá 3000 -> 1000', { type: 3, price: contMid }, (s) => ({ ...s, price: contLow }), OK, { type: 3, price: 1000 }),
  patchRow('AF500-API-86', 'Đổi type 1 -> 2 (giá 5000, bỏ category/image)', { type: 1, price: 350, extras: true }, (s) => ({ ...keep(s), animation_type: 2, price: shutterLow }), OK, { type: 2, price: 5000, category: 'null', image: 'null' }),
  patchRow('AF500-API-87', 'Đổi type 1 -> 3 (giá 3000)', { type: 1, price: 350, extras: true }, (s) => ({ ...keep(s), animation_type: 3, price: contMid }), OK, { type: 3, price: 3000 }),
  patchRow('AF500-API-88', 'Đổi type 2 -> 1 (giá 350, category, image)', { type: 2, price: shutterLow }, (s, c) => ({ ...s, animation_type: 1, price: 350, ...normalExtras(c) }), OK, { type: 1, price: 350, image: 'set' }),
  patchRow('AF500-API-89', 'Đổi type 2 -> 3 (giá 5000)', { type: 2, price: shutterLow }, (s) => ({ ...s, animation_type: 3, price: contHigh }), OK, { type: 3, price: 5000 }),
  patchRow('AF500-API-90', 'Đổi type 3 -> 2 giữ giá 1000 (không hợp lệ)', { type: 3, price: contLow }, (s) => ({ ...s, animation_type: 2, price: contLow }), REJECT, { type: 3, price: 1000 }),
  patchRow('AF500-API-91', 'Shutter đổi giá 3000', { type: 2, price: shutterLow }, (s) => ({ ...s, price: 3000 }), REJECT, { type: 2, price: 5000 }),
  patchRow('AF500-API-92', 'Shutter đổi giá 0', { type: 2, price: shutterLow }, (s) => ({ ...s, price: 0 }), REJECT, { type: 2, price: 5000 }),
  patchRow('AF500-API-93', 'Continuous đổi giá 2000', { type: 3, price: contMid }, (s) => ({ ...s, price: 2000 }), REJECT, { type: 3, price: 3000 }),
  patchRow('AF500-API-94', 'Continuous đổi giá 10001', { type: 3, price: contMid }, (s) => ({ ...s, price: 10001 }), REJECT, { type: 3, price: 3000 }),
  patchRow('AF500-API-95', 'PATCH animation_type=0', { type: 1, price: 350 }, (s) => ({ ...s, animation_type: 0 }), REJECT, { type: 1, price: 350 }),
  patchRow('AF500-API-96', 'PATCH animation_type=4', { type: 1, price: 350 }, (s) => ({ ...s, animation_type: 4 }), REJECT, { type: 1, price: 350 }),
  patchRow('AF500-API-97', 'PATCH animation_type="abc"', { type: 1, price: 350 }, (s) => ({ ...s, animation_type: 'abc' }), REJECT, { type: 1, price: 350 }),
  patchRow('AF500-API-98', 'PATCH animation_type=null', { type: 1, price: 350 }, (s) => ({ ...s, animation_type: null }), REJECT, { type: 1, price: 350 }),
  patchRow('AF500-API-99', 'PATCH bỏ animation_type', { type: 1, price: 350 }, (s) => without(s, 'animation_type'), REJECT, { type: 1, price: 350 }),
];

/** Ca 100/101: PATCH vào id không tồn tại / sai kiểu path. */
export const patchPathCases = [
  { id: 'AF500-API-100', title: 'PATCH gift_id không tồn tại', pathId: () => nonexistentId, expected: [HTTP.NOT_FOUND] },
  { id: 'AF500-API-101', title: 'PATCH gift_id không phải số', pathId: () => invalidPathId(), expected: [HTTP.UNPROCESSABLE] },
];

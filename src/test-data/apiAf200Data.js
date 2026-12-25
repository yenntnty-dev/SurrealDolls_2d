// API test data AF200 (Gift Create): ma trận Data-Driven cho POST /gift/, /gift/category/, GET /gift/category/, presigned URL.
// Mỗi dòng ma trận = 1 testcase `testcase_api/AF200_api.md` (ID `AF200-API-NNN`). Rule 05 - 5.5.
import { STATUS, CONTENT_TYPES } from '../utils/constants.js';
import { shortId, repeatChar } from '../utils/helpers.js';
import { limits, uniqueGiftName, uniqueCategoryName, textSamples, animationTypes, randomLetter } from './af200Data.js';

const S = STATUS;
const NOT_FOUND = 404;
const CONFLICT = 409;
const BAD_REQUEST = S.BAD_REQUEST;
const nonexistentId = 999999999;
const bigInteger = 1e20;
const tenMegabytes = 10 * 1024 * 1024;
const longNameLength = 1000;
const longFileNameLength = 300;
const MS_PER_DAY = 86400000;

export const fields = {
  required: ['name', 'icon', 'icon_name', 'sort_order', 'price', 'animation_type'],
  defaultIconName: 'icon.png',
  defaultImageName: 'anim.png',
};

/** Dựng payload P1/P2/P3 (Data Factory). `assets` = { iconPath, imagePath, categoryId }. */
export const makePayloadFactory = (assets) => {
  const base = (type, over) => ({
    name: uniqueGiftName(),
    icon: assets.iconPath,
    icon_name: fields.defaultIconName,
    image: type === 1 ? assets.imagePath : null,
    image_name: type === 1 ? fields.defaultImageName : null,
    status: true,
    sort_order: 1,
    price: animationTypes[{ 1: 'normal', 2: 'shutter', 3: 'continuous' }[type]].prices?.[0] ?? 1000,
    category_id: type === 1 ? assets.categoryId : null,
    animation_type: type,
    ...over,
  });
  const factory = {
    name: uniqueGiftName,
    p1: (over = {}) => base(1, over),
    p2: (over = {}) => base(2, over),
    p3: (over = {}) => base(3, over),
    /** Lấy payload gốc (p1|p2|p3) rồi bỏ các key chỉ định. */
    omit: (kind, keys, over = {}) => {
      const payload = factory[kind](over);
      keys.forEach((key) => delete payload[key]);
      return payload;
    },
    category: (over = {}) => ({ name: uniqueCategoryName(), ...over }),
  };
  return factory;
};

const row = (id, vp, title, build, status, extra = {}) => ({ id: `AF200-API-${id}`, vp, title, build, status, ...extra });
const OK = [S.OK];
const R422 = [S.UNPROCESSABLE];
const REJECT = [BAD_REQUEST, S.UNPROCESSABLE];
const ok4xx = [S.OK, S.UNPROCESSABLE];

const missing = (field) => ({ loc: ['body', field], type: 'missing' });

/** Ma trận payload cho POST /gift/ (đã chốt Expected theo testcase_api). `stored` = subset phải khớp GET /gift/{id}/. */
export const giftPayloadCases = [
  // D. Required / null / empty
  ...fields.required.map((field, i) => row(String(59 + i).padStart(3, '0'), 'REQ-001', `thiếu field bắt buộc ${field}`, (f) => f.omit('p1', [field]), R422, { error: missing(field) })),
  ...fields.required.map((field, i) => row(String(65 + i).padStart(3, '0'), 'REQ-003', `${field} = null`, (f) => f.p1({ [field]: null }), R422, { locContains: field })),
  ...['name', 'icon', 'icon_name'].map((field, i) => row(String(71 + i).padStart(3, '0'), 'REQ-005', `${field} = chuỗi rỗng`, (f) => f.p1({ [field]: '' }), R422, { locContains: field })),
  row('074', 'REQ-007', 'name chỉ có space', (f) => f.p1({ name: textSamples.spacesHalf }), [S.UNPROCESSABLE, BAD_REQUEST]),
  row('075', 'REQ-007', 'name chỉ có space 全角', (f) => f.p1({ name: textSamples.spacesFull }), [S.UNPROCESSABLE, BAD_REQUEST]),
  row('076', 'REQ-004', 'category_id = null (optional)', (f) => f.p1({ category_id: null }), OK, { stored: { category_id: null } }),
  row('077', 'REQ-004', 'image = null với type 1', (f) => f.p1({ image: null, image_name: null }), R422),
  row('078', 'REQ-002', 'thiếu image_name khi có image', (f) => f.omit('p1', ['image_name']), OK, { stored: { image_name: null } }),
  row('079', 'REQ-009', 'tất cả field thiếu', () => ({}), R422, { missingAll: true }),
  row('080', 'REQ-010', 'tất cả field = null', () => Object.fromEntries(fields.required.map((k) => [k, null])), R422),
  // E. name
  row('081', 'STR-001', 'name tiếng Nhật hợp lệ', (f) => f.p1({ name: textSamples.japanese }), OK, { stored: { name: textSamples.japanese } }),
  row('082', 'STR-003', 'name ký tự đặc biệt', (f) => f.p1({ name: textSamples.special }), OK, { stored: { name: textSamples.special } }),
  row('083', 'STR-004', 'name có space ở giữa', (f) => f.p1({ name: `A ${shortId(3)}` }), OK, { storedFromPayload: ['name'] }),
  row('084', 'STR-005', 'name space ở đầu (trim)', (f) => f.p1({ name: `  ${uniqueGiftName(6)}` }), OK, { storedTrim: 'name' }),
  row('085', 'STR-005', 'name space ở cuối (trim)', (f) => f.p1({ name: `${uniqueGiftName(6)}  ` }), OK, { storedTrim: 'name' }),
  row('086', 'STR-006', 'name 1 ký tự', (f) => f.p1({ name: textSamples.oneChar }), OK, { stored: { name: textSamples.oneChar } }),
  row('087', 'STR-008', 'name đúng 10 ký tự', (f) => f.p1({ name: uniqueGiftName(limits.nameMax) }), OK, { storedFromPayload: ['name'] }),
  row('088', 'STR-009', 'name 11 ký tự', (f) => f.p1({ name: uniqueGiftName(limits.nameMax + 1) }), R422),
  row('089', 'STR-008', 'name 10 ký tự 全角', (f) => f.p1({ name: textSamples.zenkaku10 }), OK, { stored: { name: textSamples.zenkaku10 } }),
  row('090', 'STR-009', 'name 11 ký tự 全角', (f) => f.p1({ name: textSamples.zenkaku11 }), R422),
  row('091', 'STR-012', 'name chứa emoji', (f) => f.p1({ name: textSamples.emoji }), OK, { stored: { name: textSamples.emoji } }),
  row('092', 'STR-009', 'name rất dài (1000 ký tự)', (f) => f.p1({ name: repeatChar(longNameLength) }), R422),
  row('093', 'STR-014', 'name là số', (f) => f.p1({ name: Number(String(Date.now()).slice(-5)) }), ok4xx),
  row('094', 'STR-015', 'name là boolean', (f) => f.p1({ name: true }), R422),
  row('095', 'STR-015', 'name là mảng', (f) => f.p1({ name: [shortId(1)] }), R422),
  row('096', 'STR-015', 'name là object', (f) => f.p1({ name: { a: 1 } }), R422),
  row('097', 'STR-016', 'name chứa ký tự xuống dòng', (f) => f.p1({ name: `A\n${shortId(2)}` }), ok4xx),
  row('098', 'STR-016', 'name chứa ký tự NUL', (f) => f.p1({ name: `A\u0000${shortId(2)}` }), R422),
  row('099', 'STR-017', 'name chứa HTML', (f) => f.p1({ name: textSamples.html }), OK, { stored: { name: textSamples.html } }),
  row('100', 'SEC-007', 'name chứa script (Stored XSS)', (f) => f.p1({ name: textSamples.script }), ok4xx),
  row('101', 'SEC-004', 'name chứa SQL injection', (f) => f.p1({ name: textSamples.sql }), ok4xx),
  row('102', 'SEC-004', 'name chứa câu lệnh DROP', (f) => f.p1({ name: `x'; DROP TABLE gift;--` }), ok4xx),
  // F. icon / image
  row('104', 'FILE-001', 'icon là path S3 hợp lệ', (f) => f.p1(), OK, { storedFromPayload: ['icon'] }),
  row('105', 'STR-014', 'icon là số', (f) => f.p1({ icon: 123 }), ok4xx),
  row('106', 'FILE-024', 'icon là path không tồn tại trên S3', (f) => f.p1({ icon: `uploads/${shortId(8)}.png` }), [S.OK, BAD_REQUEST, S.UNPROCESSABLE]),
  row('107', 'FILE-018', 'icon chứa path traversal', (f) => f.p1({ icon: '../../etc/passwd' }), R422),
  row('108', 'FILE-018', 'icon_name chứa path traversal', (f) => f.p1({ icon_name: '../../x.png' }), ok4xx),
  row('109', 'FILE-015', 'icon_name rất dài (300 ký tự)', (f) => f.p1({ icon_name: repeatChar(longFileNameLength) }), ok4xx),
  row('110', 'FILE-016', 'icon_name có ký tự đặc biệt', (f) => f.p1({ icon_name: 'a b&c%.png' }), OK, { stored: { icon_name: 'a b&c%.png' } }),
  row('111', 'FILE-017', 'icon_name tiếng Nhật', (f) => f.p1({ icon_name: 'アイコン.png' }), OK, { stored: { icon_name: 'アイコン.png' } }),
  row('112', 'STR-017', 'icon_name chứa HTML', (f) => f.p1({ icon_name: '<img src=x>.png' }), OK, { stored: { icon_name: '<img src=x>.png' } }),
  row('113', 'FILE-001', 'image hợp lệ cho type 1', (f) => f.p1(), OK, { storedFromPayload: ['image'] }),
  row('114', 'FILE-018', 'image chứa path traversal', (f) => f.p1({ image: '../../etc/passwd' }), R422),
  row('115', 'STR-014', 'image là số', (f) => f.p1({ image: 123 }), ok4xx),
  row('116', 'FILE-015', 'image_name rất dài (300 ký tự)', (f) => f.p1({ image_name: repeatChar(longFileNameLength) }), ok4xx),
  // G. sort_order
  row('117', 'INT-001', 'sort_order = 1', (f) => f.p1({ sort_order: 1 }), OK, { stored: { sort_order: 1 } }),
  row('118', 'INT-006', 'sort_order = 0', (f) => f.p1({ sort_order: 0 }), OK, { stored: { sort_order: 0 } }),
  row('119', 'INT-007', 'sort_order = -1', (f) => f.p1({ sort_order: -1 }), R422),
  row('120', 'INT-004', 'sort_order = 2147483647', (f) => f.p1({ sort_order: limits.int32Max }), OK, { stored: { sort_order: limits.int32Max } }),
  row('121', 'INT-012', 'sort_order = 2147483648', (f) => f.p1({ sort_order: limits.int32Max + 1 }), R422),
  row('122', 'INT-013', 'sort_order cực lớn', (f) => f.p1({ sort_order: bigInteger }), R422),
  row('123', 'INT-008', 'sort_order số thập phân', (f) => f.p1({ sort_order: 1.5 }), R422),
  row('124', 'INT-009', 'sort_order là chữ', (f) => f.p1({ sort_order: 'abc' }), R422),
  row('125', 'INT-010', 'sort_order là chuỗi số', (f) => f.p1({ sort_order: '5' }), ok4xx),
  row('126', 'INT-011', 'sort_order là boolean', (f) => f.p1({ sort_order: true }), R422),
  row('127', 'INT-014', 'sort_order là chuỗi rỗng', (f) => f.p1({ sort_order: '' }), R422),
  row('128', 'INT-015', 'sort_order ký tự đặc biệt', (f) => f.p1({ sort_order: '@#' }), R422),
  row('129', 'INT-017', 'sort_order chuỗi số có số 0 ở đầu', (f) => f.p1({ sort_order: '0100' }), ok4xx),
  row('130', 'INT-018', 'sort_order dạng khoa học 1e2', (f) => f.p1({ sort_order: 1e2 }), ok4xx),
  row('131', 'INT-016', 'sort_order chuỗi có space', (f) => f.p1({ sort_order: ' 5 ' }), ok4xx),
  // H. price
  row('133', 'INT-001', 'price = 1000 (type 1)', (f) => f.p1({ price: 1000 }), OK, { stored: { price: 1000 } }),
  row('134', 'INT-002', 'price = 1 (min)', (f) => f.p1({ price: limits.priceMin }), OK, { stored: { price: limits.priceMin } }),
  row('135', 'INT-003', 'price = 0 (min - 1)', (f) => f.p1({ price: limits.priceMin - 1 }), R422, { errorType: 'greater_than_equal' }),
  row('136', 'INT-007', 'price = -1', (f) => f.p1({ price: -1 }), R422, { errorType: 'greater_than_equal' }),
  row('137', 'INT-004', 'price = 100000000 (max)', (f) => f.p1({ price: limits.priceMax }), OK, { stored: { price: limits.priceMax } }),
  row('138', 'INT-005', 'price = 100000001 (max + 1)', (f) => f.p1({ price: limits.priceMax + 1 }), R422, { errorType: 'less_than_equal' }),
  row('139', 'INT-012', 'price = 2147483648', (f) => f.p1({ price: limits.int32Max + 1 }), R422),
  row('140', 'INT-008', 'price số thập phân', (f) => f.p1({ price: 10.5 }), R422),
  row('141', 'INT-009', 'price là chữ', (f) => f.p1({ price: 'abc' }), R422),
  row('142', 'INT-010', 'price là chuỗi số', (f) => f.p1({ price: '1000' }), ok4xx),
  row('143', 'INT-011', 'price là boolean', (f) => f.p1({ price: true }), R422),
  row('144', 'INT-014', 'price là chuỗi rỗng', (f) => f.p1({ price: '' }), R422),
  row('145', 'INT-015', 'price có dấu phẩy "10,000"', (f) => f.p1({ price: '10,000' }), R422),
  row('146', 'INT-017', 'price chuỗi số có số 0 ở đầu', (f) => f.p1({ price: '0100' }), ok4xx),
  row('147', 'INT-018', 'price dạng khoa học 1e3', (f) => f.p1({ price: 1e3 }), ok4xx),
  // I. status
  row('148', 'BOOL-001', 'status = true', (f) => f.p1({ status: true }), OK, { stored: { status: true } }),
  row('149', 'BOOL-002', 'status = false', (f) => f.p1({ status: false }), OK, { stored: { status: false } }),
  row('150', 'BOOL-003', 'không gửi status (default true)', (f) => f.omit('p1', ['status']), OK, { stored: { status: true } }),
  row('151', 'BOOL-004', 'status = null', (f) => f.p1({ status: null }), ok4xx),
  row('152', 'BOOL-005', 'status = chuỗi rỗng', (f) => f.p1({ status: '' }), R422),
  row('153', 'BOOL-006', 'status = chuỗi "true"', (f) => f.p1({ status: 'true' }), ok4xx),
  row('154', 'BOOL-007', 'status = số 1', (f) => f.p1({ status: 1 }), ok4xx),
  row('155', 'BOOL-007', 'status = số 0', (f) => f.p1({ status: 0 }), ok4xx),
  row('156', 'BOOL-008', 'status = số 2', (f) => f.p1({ status: 2 }), R422),
  row('157', 'BOOL-009', 'status = chuỗi "abc"', (f) => f.p1({ status: 'abc' }), R422),
  row('158', 'BOOL-010', 'status = mảng', (f) => f.p1({ status: [true] }), R422),
  // J. category_id
  row('159', 'CRE-001', 'category_id hợp lệ', (f) => f.p1(), OK, { storedFromPayload: ['category_id'] }),
  row('160', 'CRE-005', 'category_id không tồn tại', (f) => f.p1({ category_id: nonexistentId }), [BAD_REQUEST, NOT_FOUND, CONFLICT, S.UNPROCESSABLE]),
  row('161', 'CRE-005', 'category_id = 0', (f) => f.p1({ category_id: 0 }), [BAD_REQUEST, NOT_FOUND, CONFLICT, S.UNPROCESSABLE]),
  row('162', 'CRE-005', 'category_id âm', (f) => f.p1({ category_id: -1 }), [BAD_REQUEST, NOT_FOUND, CONFLICT, S.UNPROCESSABLE]),
  row('164', 'INT-009', 'category_id là chữ', (f) => f.p1({ category_id: 'abc' }), R422),
  row('165', 'INT-008', 'category_id số thập phân', (f) => f.p1({ category_id: 1.5 }), R422),
  row('166', 'INT-014', 'category_id chuỗi rỗng', (f) => f.p1({ category_id: '' }), R422),
  row('167', 'INT-012', 'category_id = 2147483648', (f) => f.p1({ category_id: limits.int32Max + 1 }), [BAD_REQUEST, NOT_FOUND, S.UNPROCESSABLE]),
  // K. animation_type
  row('169', 'ENUM-001', 'animation_type = 1', (f) => f.p1({ animation_type: 1, price: 1000 }), OK, { stored: { animation_type: 1 } }),
  row('170', 'ENUM-001', 'animation_type = 2', (f) => f.p2({ animation_type: 2, price: 5000 }), OK, { stored: { animation_type: 2 } }),
  row('171', 'ENUM-001', 'animation_type = 3', (f) => f.p3({ animation_type: 3, price: 1000 }), OK, { stored: { animation_type: 3 } }),
  row('172', 'ENUM-002', 'thiếu animation_type', (f) => f.omit('p1', ['animation_type']), R422, { error: missing('animation_type') }),
  row('173', 'ENUM-003', 'animation_type rỗng', (f) => f.p1({ animation_type: '' }), R422),
  row('174', 'ENUM-004', 'animation_type = 0', (f) => f.p1({ animation_type: 0 }), R422, { errorType: 'enum' }),
  row('175', 'ENUM-004', 'animation_type = 4', (f) => f.p1({ animation_type: 4 }), R422, { errorType: 'enum' }),
  row('176', 'ENUM-007', 'animation_type = -1', (f) => f.p1({ animation_type: -1 }), R422, { errorType: 'enum' }),
  row('177', 'ENUM-007', 'animation_type = 1.5', (f) => f.p1({ animation_type: 1.5 }), R422),
  row('178', 'ENUM-005', 'animation_type là chữ', (f) => f.p1({ animation_type: 'abc' }), R422),
  row('179', 'ENUM-005', 'animation_type = "DEFAULT"', (f) => f.p1({ animation_type: 'DEFAULT' }), R422),
  row('180', 'ENUM-011', 'animation_type là mảng', (f) => f.p1({ animation_type: [1] }), R422),
  row('181', 'ENUM-012', 'animation_type = null', (f) => f.p1({ animation_type: null }), R422),
  row('182', 'ENUM-009', 'animation_type chuỗi có space', (f) => f.p1({ animation_type: ' 1 ' }), ok4xx),
  row('183', 'ENUM-004', 'animation_type = 2147483648', (f) => f.p1({ animation_type: limits.int32Max + 1 }), R422),
  // L. ràng buộc chéo theo animation_type
  row('184', 'BIZ-02', 'type 1 với giá tự do 7000', (f) => f.p1({ price: 7000 }), OK, { stored: { price: 7000 } }),
  row('185', 'BIZ-03', 'type 2 giá 5000', (f) => f.p2({ price: 5000 }), OK, { stored: { price: 5000 } }),
  row('186', 'BIZ-03', 'type 2 giá 10000', (f) => f.p2({ price: 10000 }), OK, { stored: { price: 10000 } }),
  row('187', 'BIZ-03', 'type 2 giá 7000 (ngoài mức)', (f) => f.p2({ price: 7000 }), R422),
  row('188', 'BIZ-03', 'type 2 giá 4999', (f) => f.p2({ price: 4999 }), R422),
  row('189', 'BIZ-03', 'type 2 giá 1000 (mức của type 3)', (f) => f.p2({ price: 1000 }), R422),
  row('190', 'BIZ-03', 'type 2 giá max 100000000', (f) => f.p2({ price: limits.priceMax }), R422),
  row('191', 'BIZ-04', 'type 3 giá 1000', (f) => f.p3({ price: 1000 }), OK, { stored: { price: 1000 } }),
  row('192', 'BIZ-04', 'type 3 giá 3000', (f) => f.p3({ price: 3000 }), OK, { stored: { price: 3000 } }),
  row('193', 'BIZ-04', 'type 3 giá 5000', (f) => f.p3({ price: 5000 }), OK, { stored: { price: 5000 } }),
  row('194', 'BIZ-04', 'type 3 giá 10000', (f) => f.p3({ price: 10000 }), OK, { stored: { price: 10000 } }),
  row('195', 'BIZ-04', 'type 3 giá 2000', (f) => f.p3({ price: 2000 }), R422),
  row('196', 'BIZ-04', 'type 3 giá 999', (f) => f.p3({ price: 999 }), R422),
  row('197', 'BIZ-04', 'type 3 giá 7000', (f) => f.p3({ price: 7000 }), R422),
  row('198', 'BIZ-05', 'type 2 kèm category_id', (f) => f.p2({ category_id: f.p1().category_id }), ok4xx, { storedNullIfOk: ['category_id'] }),
  row('199', 'BIZ-05', 'type 3 kèm category_id', (f) => f.p3({ category_id: f.p1().category_id }), ok4xx, { storedNullIfOk: ['category_id'] }),
  row('200', 'BIZ-06', 'type 2 kèm image', (f) => f.p2({ image: f.p1().image, image_name: 'a.png' }), ok4xx, { storedNullIfOk: ['image'] }),
  row('201', 'BIZ-06', 'type 3 kèm image', (f) => f.p3({ image: f.p1().image, image_name: 'a.png' }), ok4xx, { storedNullIfOk: ['image'] }),
  row('202', 'BIZ-06', 'type 1 thiếu image', (f) => f.omit('p1', ['image', 'image_name']), R422),
  // M. response / lỗi cấu trúc (các ca đơn lẻ có assertion riêng)
  row('207', 'RESP-013', 'cấu trúc lỗi 422', (f) => f.p1({ price: 0 }), R422, { errorShape: true }),
  row('208', 'RESP-014', 'ngôn ngữ message lỗi', (f) => f.p1({ price: 0 }), R422, { englishMessage: true }),
  row('209', 'RESP-016', 'không lộ stack trace', (f) => f.p1({ sort_order: bigInteger }), R422, { noStackTrace: true }),
];

/** Tập hợp các `build` bất thường cần raw body (JSON hỏng, mảng, null...). */
const lonePayloadKey = 'name';
export const rawBodyCases = [
  { id: 'AF200-API-028', vp: 'BODY-002', title: 'body không phải JSON', body: () => shortId(5), status: R422, type: 'json_invalid' },
  { id: 'AF200-API-029', vp: 'BODY-003', title: 'JSON thiếu ngoặc đóng', body: () => `{"${lonePayloadKey}":"${uniqueGiftName()}"`, status: R422, type: 'json_invalid' },
  { id: 'AF200-API-030', vp: 'BODY-004', title: 'JSON có dấu phẩy thừa cuối', body: () => `{"${lonePayloadKey}":"${uniqueGiftName()}",}`, status: R422, type: 'json_invalid' },
  { id: 'AF200-API-031', vp: 'BODY-005', title: 'JSON dùng nháy đơn', body: () => `{'${lonePayloadKey}':'${uniqueGiftName()}'}`, status: R422, type: 'json_invalid' },
  { id: 'AF200-API-032', vp: 'BODY-006', title: 'không gửi body', body: () => undefined, status: R422, error: { loc: ['body'], type: 'missing' } },
  { id: 'AF200-API-033', vp: 'BODY-007', title: 'body là object rỗng', body: () => '{}', status: R422, missingAll: true },
  { id: 'AF200-API-034', vp: 'BODY-008', title: 'body là null', body: () => 'null', status: R422 },
  { id: 'AF200-API-035', vp: 'BODY-009', title: 'body là mảng chứa payload hợp lệ', body: (f) => JSON.stringify([f.p1()]), status: R422, type: 'model_attributes_type' },
  { id: 'AF200-API-036', vp: 'BODY-010', title: 'body là chuỗi', body: () => JSON.stringify(shortId(3)), status: R422 },
  { id: 'AF200-API-038', vp: 'BODY-013', title: 'body quá lớn (> 10MB)', body: (f) => JSON.stringify(f.p1({ name: repeatChar(tenMegabytes + 1) })), status: [413, S.UNPROCESSABLE] },
  { id: 'AF200-API-039', vp: 'BODY-014', title: 'body có UTF-8 BOM', body: (f) => `﻿${JSON.stringify(f.p1())}`, status: [S.OK, S.UNPROCESSABLE] },
];

/** Ca đặc biệt 037: trùng key `name` trong JSON -> giá trị cuối được dùng. */
export const buildDuplicateKeyBody = (f) => {
  const first = uniqueGiftName();
  const last = uniqueGiftName();
  const payload = f.p1();
  delete payload.name;
  const json = JSON.stringify(payload);
  return { body: `${json.slice(0, -1)},"name":"${first}","name":"${last}"}`, last };
};

/** Ca extra-field (REQ-011, CRE-004, SEC-008): field thừa/readonly bị bỏ qua. */
export const extraFieldCases = [
  { id: 'AF200-API-040', vp: 'REQ-011', title: 'thêm field không có trong schema', extra: () => ({ color: shortId(3) }), absent: 'color' },
  { id: 'AF200-API-041', vp: 'CRE-004', title: 'client gửi field chỉ-đọc id', extra: () => ({ id: 1 }), serverId: true },
  { id: 'AF200-API-042', vp: 'SEC-008', title: 'client gửi created_by của admin khác', extra: () => ({ created_by: nonexistentId }), notEqual: ['created_by', nonexistentId] },
  { id: 'AF200-API-043', vp: 'SEC-008', title: 'client gửi deleted_at khi tạo', extra: () => ({ deleted_at: new Date(Date.now() - MS_PER_DAY).toISOString() }), nullField: 'deleted_at' },
];

/** Biến thể header Authorization (AUTH-xxx) áp dụng cho nhiều endpoint. */
export const authVariants = {
  none: { noAuth: true },
  empty: { headers: { Authorization: '' } },
  schemeOnly: { headers: { Authorization: 'Bearer ' } },
  basic: { scheme: 'Basic' },
  tokenOnly: { tokenOnly: true },
  garbage: { garbage: true },
  tampered: { tampered: true },
  expired: { expired: true },
  foreign: { foreign: true },
  afterLogout: { afterLogout: true },
  queryToken: { noAuth: true, queryToken: true },
};

/** Các ca Authorization: target = giftPost | categoryPost | categoryGet | presign. */
export const authCases = [
  { id: 'AF200-API-001', vp: 'AUTH-001', title: 'không gửi header Authorization', target: 'giftPost', variant: 'none' },
  { id: 'AF200-API-002', vp: 'AUTH-002', title: 'header Authorization rỗng', target: 'giftPost', variant: 'empty' },
  { id: 'AF200-API-003', vp: 'AUTH-003', title: 'chỉ có scheme, thiếu token', target: 'giftPost', variant: 'schemeOnly' },
  { id: 'AF200-API-004', vp: 'AUTH-004', title: 'sai scheme Basic', target: 'giftPost', variant: 'basic' },
  { id: 'AF200-API-005', vp: 'AUTH-005', title: 'thiếu scheme, chỉ có token', target: 'giftPost', variant: 'tokenOnly' },
  { id: 'AF200-API-006', vp: 'AUTH-007', title: 'token không phải JWT', target: 'giftPost', variant: 'garbage' },
  { id: 'AF200-API-007', vp: 'AUTH-008', title: 'token bị sửa chữ ký', target: 'giftPost', variant: 'tampered' },
  { id: 'AF200-API-008', vp: 'AUTH-009', title: 'token đã hết hạn', target: 'giftPost', variant: 'expired' },
  { id: 'AF200-API-009', vp: 'AUTH-010', title: 'token của môi trường khác gọi vào Dev', target: 'giftPost', variant: 'foreign' },
  { id: 'AF200-API-010', vp: 'AUTH-012', title: 'token sau khi đăng xuất', target: 'giftPost', variant: 'afterLogout' },
  { id: 'AF200-API-011', vp: 'AUTH-016', title: 'token truyền qua URL thay vì header', target: 'giftPost', variant: 'queryToken' },
  { id: 'AF200-API-214', vp: 'AUTH-001', title: 'category POST: không gửi Authorization', target: 'categoryPost', variant: 'none' },
  { id: 'AF200-API-215', vp: 'AUTH-007', title: 'category POST: token không hợp lệ', target: 'categoryPost', variant: 'garbage' },
  { id: 'AF200-API-216', vp: 'AUTH-009', title: 'category POST: token hết hạn', target: 'categoryPost', variant: 'expired' },
  { id: 'AF200-API-242', vp: 'AUTH-001', title: 'category GET: không gửi Authorization', target: 'categoryGet', variant: 'none' },
  { id: 'AF200-API-243', vp: 'AUTH-007', title: 'category GET: token không hợp lệ', target: 'categoryGet', variant: 'garbage' },
  { id: 'AF200-API-244', vp: 'AUTH-009', title: 'category GET: token hết hạn', target: 'categoryGet', variant: 'expired' },
  { id: 'AF200-API-259', vp: 'AUTH-001', title: 'presign: không gửi Authorization', target: 'presign', variant: 'none' },
  { id: 'AF200-API-260', vp: 'AUTH-007', title: 'presign: token không hợp lệ', target: 'presign', variant: 'garbage' },
];

/** Các ca RBAC. who: agency | monitor | admin. */
export const rbacCases = [
  { id: 'AF200-API-012', vp: 'PERM-006', title: 'token Agency gọi API tạo gift', target: 'giftPost', who: 'agency', status: [S.FORBIDDEN] },
  { id: 'AF200-API-013', vp: 'PERM-002', title: 'token 監視員 gọi API tạo gift', target: 'giftPost', who: 'monitor', status: [S.FORBIDDEN] },
  { id: 'AF200-API-015', vp: 'PERM-008', title: 'leo thang quyền qua body role với token Agency', target: 'giftPost', who: 'agency', status: [S.FORBIDDEN], extraBody: { role: 'admin' } },
  { id: 'AF200-API-217', vp: 'PERM-006', title: 'token Agency tạo category', target: 'categoryPost', who: 'agency', status: [S.FORBIDDEN] },
  { id: 'AF200-API-245', vp: 'PERM-002', title: 'token Agency đọc danh sách category', target: 'categoryGet', who: 'agency', status: [S.FORBIDDEN] },
];

/** Các ca HTTP method không hỗ trợ / sai endpoint. */
export const methodCases = [
  { id: 'AF200-API-016', vp: 'MTD-005', title: 'POST vào endpoint detail', method: 'POST', path: 'detail', status: [S.METHOD_NOT_ALLOWED], withBody: true },
  { id: 'AF200-API-017', vp: 'MTD-006', title: 'PUT /gift/', method: 'PUT', path: 'gift', status: [S.METHOD_NOT_ALLOWED], withBody: true, allow: ['GET', 'POST'] },
  { id: 'AF200-API-018', vp: 'MTD-007', title: 'PATCH /gift/', method: 'PATCH', path: 'gift', status: [S.METHOD_NOT_ALLOWED], withBody: true },
  { id: 'AF200-API-019', vp: 'MTD-008', title: 'DELETE /gift/', method: 'DELETE', path: 'gift', status: [S.METHOD_NOT_ALLOWED] },
  { id: 'AF200-API-020', vp: 'MTD-003', title: 'POST không có dấu / cuối', method: 'POST', path: 'giftNoSlash', status: [S.TEMP_REDIRECT, S.PERM_REDIRECT, S.OK], withBody: true, noRedirect: true },
  { id: 'AF200-API-021', vp: 'MTD-002', title: 'POST sai endpoint /gifts/', method: 'POST', path: 'giftWrongEndpoint', status: [NOT_FOUND], withBody: true },
  { id: 'AF200-API-218', vp: 'MTD-006', title: 'PUT /gift/category/', method: 'PUT', path: 'category', status: [S.METHOD_NOT_ALLOWED], categoryBody: true },
  { id: 'AF200-API-257', vp: 'MTD-005', title: 'DELETE /gift/category/ (thiếu id)', method: 'DELETE', path: 'category', status: [S.METHOD_NOT_ALLOWED] },
];

/** Các ca Content-Type. target: gift | category. contentType undefined = không gửi header. */
export const contentTypeCases = [
  { id: 'AF200-API-022', vp: 'CT-003', title: 'không gửi Content-Type', target: 'gift', contentType: undefined, status: [S.UNPROCESSABLE, S.UNSUPPORTED_MEDIA] },
  { id: 'AF200-API-023', vp: 'CT-004', title: 'Content-Type rỗng', target: 'gift', contentType: '', status: [S.UNPROCESSABLE, S.UNSUPPORTED_MEDIA] },
  { id: 'AF200-API-024', vp: 'CT-005', title: 'Content-Type: text/plain', target: 'gift', contentType: CONTENT_TYPES.text, status: [S.UNPROCESSABLE, S.UNSUPPORTED_MEDIA] },
  { id: 'AF200-API-025', vp: 'CT-006', title: 'Content-Type: text/xml', target: 'gift', contentType: CONTENT_TYPES.xml, status: [S.UNPROCESSABLE, S.UNSUPPORTED_MEDIA] },
  { id: 'AF200-API-219', vp: 'CT-005', title: 'category: Content-Type text/plain', target: 'category', contentType: CONTENT_TYPES.text, status: [S.UNPROCESSABLE, S.UNSUPPORTED_MEDIA] },
];

/** Ma trận POST /gift/category/ (AF200-API-224..239). */
export const categoryPayloadCases = [
  { id: 'AF200-API-224', vp: 'BODY-007', title: 'body {}', build: () => ({}), status: R422, error: missing('name') },
  { id: 'AF200-API-226', vp: 'REQ-001', title: 'thiếu name', build: () => ({ foo: shortId(3) }), status: R422, error: missing('name') },
  { id: 'AF200-API-227', vp: 'REQ-003', title: 'name = null', build: () => ({ name: null }), status: R422 },
  { id: 'AF200-API-228', vp: 'REQ-005', title: 'name = chuỗi rỗng', build: () => ({ name: '' }), status: R422 },
  { id: 'AF200-API-229', vp: 'REQ-007', title: 'name chỉ có space', build: () => ({ name: textSamples.spacesHalf }), status: R422 },
  { id: 'AF200-API-230', vp: 'STR-005', title: 'name có space đầu/cuối', build: () => ({ name: `  ${uniqueCategoryName(8)}  ` }), status: OK, storedTrim: true },
  { id: 'AF200-API-231', vp: 'STR-006', title: 'name 1 ký tự', build: () => ({ name: randomLetter() }), status: OK, stored: true },
  { id: 'AF200-API-232', vp: 'STR-008', title: 'name đúng 20 ký tự', build: () => ({ name: uniqueCategoryName(limits.categoryMax) }), status: OK, stored: true },
  { id: 'AF200-API-233', vp: 'STR-009', title: 'name 21 ký tự', build: () => ({ name: uniqueCategoryName(limits.categoryMax + 1) }), status: R422 },
  { id: 'AF200-API-234', vp: 'STR-014', title: 'name là số', build: () => ({ name: Number(String(Date.now()).slice(-5)) }), status: ok4xx },
  { id: 'AF200-API-236', vp: 'STR-012', title: 'name chứa emoji', build: () => ({ name: `🎁${uniqueCategoryName(6)}` }), status: OK, stored: true },
  { id: 'AF200-API-237', vp: 'SEC-004', title: 'name chứa SQL injection', build: () => ({ name: `${textSamples.sql}${shortId(2)}` }), status: ok4xx },
  { id: 'AF200-API-238', vp: 'SEC-007', title: 'name chứa script', build: () => ({ name: `<script>${shortId(3)}</script>` }), status: ok4xx },
  { id: 'AF200-API-239', vp: 'REQ-011', title: 'thêm field sort_order không có trong schema', build: () => ({ name: uniqueCategoryName(), sort_order: 9 }), status: OK, stored: true, defaultSortOrder: true },
];

/** Query hợp lệ/biên cho GET /gift/category/ (AF200-API-250..254). */
export const categoryQueryCases = [
  { id: 'AF200-API-250', vp: 'PAGE-005', title: 'page=2 bị bỏ qua', query: { page: 2 }, status: OK, sameAsAll: true },
  { id: 'AF200-API-251', vp: 'LIM-002', title: 'items_per_page=1 bị bỏ qua', query: { items_per_page: 1 }, status: OK, sameAsAll: true },
  { id: 'AF200-API-252', vp: 'LIM-005', title: 'items_per_page=101', query: { items_per_page: 101 }, status: ok4xx },
  { id: 'AF200-API-253', vp: 'LIM-007', title: 'items_per_page=abc', query: { items_per_page: 'abc' }, status: R422 },
  { id: 'AF200-API-254', vp: 'PAGE-009', title: 'page=0', query: { page: 0 }, status: ok4xx },
];

/** Ma trận presigned URL (AF200-API-261..282). outcome: link | empty | reject | linkOrEmpty | any. */
const presignBody = (path, contentType) => ({ path: [{ path, content_type: contentType }], is_generate_file_name: true });
export const presignCases = [
  { id: 'AF200-API-261', vp: 'FILE-001', title: 'presigned cho icon.png', body: () => presignBody('icon.png', 'image/png'), status: OK, outcome: 'link' },
  { id: 'AF200-API-262', vp: 'FILE-001', title: 'presigned cho icon.jpg', body: () => presignBody('icon.jpg', 'image/jpeg'), status: OK, outcome: 'link' },
  { id: 'AF200-API-263', vp: 'FILE-001', title: 'presigned cho icon.jpeg', body: () => presignBody('icon.jpeg', 'image/jpeg'), status: OK, outcome: 'link' },
  { id: 'AF200-API-264', vp: 'FILE-001', title: 'presigned cho icon.webp', body: () => presignBody('icon.webp', 'image/webp'), status: OK, outcome: 'link' },
  { id: 'AF200-API-265', vp: 'FILE-001', title: 'presigned cho icon SVG', body: () => presignBody('icon.svg', 'image/svg+xml'), status: OK, outcome: 'link' },
  { id: 'AF200-API-266', vp: 'FILE-001', title: 'presigned cho content GIF', body: () => presignBody('anim.gif', 'image/gif'), status: OK, outcome: 'link' },
  { id: 'AF200-API-267', vp: 'FILE-001', title: 'presigned cho content Lottie .json', body: () => presignBody('anim.json', 'application/json'), status: OK, outcome: 'link' },
  { id: 'AF200-API-268', vp: 'FILE-003', title: 'đuôi không hợp lệ .exe', body: () => presignBody('run.exe', 'application/octet-stream'), status: [S.OK, BAD_REQUEST, S.UNPROCESSABLE], outcome: 'noLink' },
  { id: 'AF200-API-269', vp: 'FILE-003', title: 'đuôi không hợp lệ .php', body: () => presignBody('shell.php', 'application/x-php'), status: [S.OK, BAD_REQUEST, S.UNPROCESSABLE], outcome: 'noLink' },
  { id: 'AF200-API-270', vp: 'FILE-004', title: 'đuôi viết hoa .PNG', body: () => presignBody('ICON.PNG', 'image/png'), status: OK, outcome: 'link' },
  { id: 'AF200-API-271', vp: 'FILE-005', title: 'file không có đuôi', body: () => presignBody('icon', 'image/png'), status: [S.OK, BAD_REQUEST, S.UNPROCESSABLE], outcome: 'noLink' },
  { id: 'AF200-API-272', vp: 'FILE-006', title: 'đuôi kép icon.png.exe', body: () => presignBody('icon.png.exe', 'image/png'), status: [S.OK, BAD_REQUEST, S.UNPROCESSABLE], outcome: 'noLink' },
  { id: 'AF200-API-273', vp: 'FILE-008', title: 'content_type không khớp đuôi', body: () => presignBody('icon.png', 'application/pdf'), status: [S.OK, S.UNPROCESSABLE], outcome: 'any' },
  { id: 'AF200-API-274', vp: 'FILE-015', title: 'tên file rất dài (300 ký tự)', body: () => presignBody(`${repeatChar(longFileNameLength)}.png`, 'image/png'), status: [S.OK, S.UNPROCESSABLE], outcome: 'any' },
  { id: 'AF200-API-275', vp: 'FILE-018', title: 'path chứa path traversal', body: () => presignBody('../../x.png', 'image/png'), status: [S.OK, S.UNPROCESSABLE], outcome: 'noTraversal' },
  { id: 'AF200-API-276', vp: 'FILE-016', title: 'tên file có ký tự đặc biệt', body: () => presignBody('a b&c.png', 'image/png'), status: OK, outcome: 'any' },
  { id: 'AF200-API-277', vp: 'FILE-017', title: 'tên file tiếng Nhật', body: () => presignBody('アイコン.png', 'image/png'), status: OK, outcome: 'any' },
  { id: 'AF200-API-278', vp: 'FILE-020', title: 'gửi 2 file trong 1 request', body: () => ({ path: [{ path: 'icon.png', content_type: 'image/png' }, { path: 'anim.gif', content_type: 'image/gif' }], is_generate_file_name: true }), status: OK, outcome: 'two' },
  { id: 'AF200-API-279', vp: 'ARR-001', title: 'mảng path rỗng', body: () => ({ path: [], is_generate_file_name: true }), status: ok4xx, outcome: 'any' },
  { id: 'AF200-API-280', vp: 'REQ-001', title: 'thiếu field path', body: () => ({ is_generate_file_name: true }), status: R422, error: missing('path') },
  { id: 'AF200-API-281', vp: 'REQ-001', title: 'thiếu content_type trong phần tử', body: () => ({ path: [{ path: 'icon.png' }] }), status: R422, locContains: 'content_type' },
  { id: 'AF200-API-282', vp: 'BODY-007', title: 'body {}', body: () => ({}), status: R422 },
];

export const presignFileDefaults = { icon: { name: 'icon.png', type: 'image/png' } };

// ---- Token giả lập (không cần tài khoản đặc biệt) ----
const b64url = (value) => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');
const SECONDS = 1000;
const HOUR = 3600;
const buildJwt = (expOffsetSeconds) => {
  const header = b64url({ alg: 'HS256', typ: 'JWT' });
  const payload = b64url({ sub: shortId(8), exp: Math.floor(Date.now() / SECONDS) + expOffsetSeconds });
  return `${header}.${payload}.${b64url(shortId(32))}`;
};
export const tokenForgery = {
  expired: () => buildJwt(-HOUR),
  foreign: () => buildJwt(HOUR),
  garbage: () => shortId(12),
  tampered: (token) => `${token.slice(0, -2)}${token.endsWith('AA') ? 'BB' : 'AA'}`,
};

/** Header/option theo biến thể Authorization. */
export const buildAuthOptions = (variantKey, token, extras = {}) => {
  const variant = authVariants[variantKey];
  if (variant.noAuth) return { noAuth: true, query: variant.queryToken ? `?token=${token}` : '' };
  if (variant.headers) return { headers: variant.headers };
  if (variant.scheme) return { headers: { Authorization: `${variant.scheme} ${token}` } };
  if (variant.tokenOnly) return { headers: { Authorization: token } };
  const forged = (variant.garbage && `Bearer ${tokenForgery.garbage()}`)
    || (variant.tampered && `Bearer ${tokenForgery.tampered(token)}`)
    || (variant.expired && `Bearer ${tokenForgery.expired()}`)
    || (variant.foreign && `Bearer ${tokenForgery.foreign()}`)
    || (variant.afterLogout && `Bearer ${extras.loggedOutToken}`);
  return { headers: { Authorization: forged } };
};

export const securityHeaderNames = ['x-content-type-options', 'x-frame-options', 'strict-transport-security'];
export const sensitiveKeyPattern = /password|passwd|secret|access_token|refresh_token|authorization/i;
export const stackTracePattern = /Traceback|at \S+ \(|\.py"|\.java:|node_modules|SQLSTATE|psycopg|File "/i;
export const perf = { maxResponseMs: 2000, concurrentRequests: 10 };
export const doubleSubmit = { requests: 2 };
export const responseTimeMs = (start) => Date.now() - start;

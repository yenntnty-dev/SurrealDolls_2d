// API test data cho AF300: GET/PATCH/DELETE /gift/{gift_id}/, POST/GET /gift/category/.
// Ma trận Data-Driven (Rule 05 - 5.5). Expected chốt theo testcase_api/AF300_api.md; ca "ghi nhận hành vi" dùng danh sách status chấp nhận.
//
// Biến môi trường tuỳ chọn (xem automation/AF300_readme.md):
//   AF300_API_PREFIX        tiền tố API (mặc định suy ra từ API_LOGIN_PATH, bỏ phần /auth/login/)
//   AF300_AGENCY_TOKEN      access token của Agency (ca PERM-*; thiếu thì skip)
//   AF300_EXPIRED_TOKEN     access token đã hết hạn (ca AUTH-009; thiếu thì skip)
//   AF300_DELETED_CATEGORY_ID  id category đã bị xóa (ca BIZ-13; thiếu thì skip)
//   AF300_LIST_MAX_PAGES    số trang tối đa khi tìm gift theo tên (mặc định 20)
//   AF300_DB_GIFT_TABLE / AF300_DB_CATEGORY_TABLE / AF300_DB_DELETED_COLUMN / AF300_DB_UPDATED_COLUMN / AF300_DB_CREATED_COLUMN
//   AF300_DB_PURCHASE_TABLE / AF300_DB_PURCHASE_GIFT_COLUMN
import { env } from '../config/env.js';
import { STATUS, HTTP_METHODS, CONTENT_TYPES } from '../utils/constants.js';
import {
  fileDefaults, animation, uniqueGiftName, uniqueCategoryName, lifecycleName, LIFECYCLE_PREFIX, isLifecycleName, textOfLength, messages, limits,
} from './af300Data.js';
import { injectionPayloads, charsets } from './commonData.js';
import { shortId, repeatChar } from '../utils/helpers.js';

const readEnv = (key, fallback = '') => (process.env[key] ?? '').trim() || fallback;

export const HTTP = { ...STATUS, NOT_FOUND: 404, CONFLICT: 409 };
const { OK, UNAUTHORIZED, FORBIDDEN, UNPROCESSABLE, NOT_FOUND, METHOD_NOT_ALLOWED, CONFLICT } = HTTP;

export const apiPaths = {
  prefix: readEnv('AF300_API_PREFIX', env.apiLoginPath.replace(/\/auth\/login\/?$/, '')),
  gift: (segment) => `${apiPaths.prefix}/gift/${segment}/`,
  giftCollection: () => `${apiPaths.prefix}/gift/`,
  category: () => `${apiPaths.prefix}/gift/category/`,
};

export const tokens = {
  agency: readEnv('AF300_AGENCY_TOKEN'),
  expired: readEnv('AF300_EXPIRED_TOKEN'),
  deletedCategoryId: readEnv('AF300_DELETED_CATEGORY_ID'),
};
export const listMaxPages = Number(readEnv('AF300_LIST_MAX_PAGES', '20'));
export const invalidTokenValue = () => `abc${shortId(6)}`;

export const dbNames = {
  giftTable: readEnv('AF300_DB_GIFT_TABLE', 'gift'),
  categoryTable: readEnv('AF300_DB_CATEGORY_TABLE', 'gift_category'),
  deletedColumn: readEnv('AF300_DB_DELETED_COLUMN', 'deleted_at'),
  updatedColumn: readEnv('AF300_DB_UPDATED_COLUMN', 'updated_at'),
  createdColumn: readEnv('AF300_DB_CREATED_COLUMN', 'created_at'),
  createdByColumn: readEnv('AF300_DB_CREATED_BY_COLUMN', 'created_by'),
  purchaseTable: readEnv('AF300_DB_PURCHASE_TABLE'),
  purchaseGiftColumn: readEnv('AF300_DB_PURCHASE_GIFT_COLUMN', 'gift_id'),
};
export const hasAf300DbConfig = () => Boolean(env.db.host && env.db.port && env.db.database && env.db.user);

export const fields = {
  name: 'name', icon: 'icon', iconName: 'icon_name', image: 'image', imageName: 'image_name', status: 'status',
  sortOrder: 'sort_order', price: 'price', categoryId: 'category_id', animationType: 'animation_type',
};
export const requiredFields = [fields.name, fields.icon, fields.iconName, fields.sortOrder, fields.price, fields.animationType];
export const giftResponseKeys = [
  'name', 'icon', 'icon_name', 'image', 'image_name', 'status', 'sort_order', 'price', 'category_id', 'animation_type',
  'id', 'category', 'creator', 'created_by', 'created_at', 'updated_at', 'image_path', 'icon_path',
];
export const comparableFields = [
  fields.name, fields.icon, fields.iconName, fields.image, fields.imageName, fields.status, fields.sortOrder,
  fields.price, fields.categoryId, fields.animationType,
];

export const patterns = {
  iso8601: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/,
  stackTrace: /Traceback|at \S+ \(|\.py"|\.java:|node_modules|SQLSTATE|psycopg|File "/i,
  sensitiveKey: /password|passwd|hash|secret|token/i,
};
export const sensitiveCreatorKeys = ['password', 'hashed_password', 'token', 'secret'];
export const concurrency = { nameA: 'A', priceB: 20000 };
export const p95LimitMs = 2000;
export const performance = { samples: 20, parallelGet: 50, parallelPatch: 10, parallelDelete: 2, parallelCategory: 2 };

// ---------------------------------------------------------------------------
// Fixture specs & Data Factory
// ---------------------------------------------------------------------------
export const fixtureSpecs = {
  G1: { animation: animation.normal, status: true, sort: 5, price: 10000, category: 'A', content: true },
  G2: { animation: animation.normal, status: false, sort: 3, price: 10000, category: null, content: true },
  G3: { animation: animation.shutter, status: true, sort: 7, price: 5000, category: null, content: false },
  G4: { animation: animation.normal, status: true, sort: 8, price: 10000, category: null, content: true },
  G5: { animation: animation.continuous, status: true, sort: 9, price: 1000, category: null, content: false },
  G6: { animation: animation.normal, status: true, sort: 10, price: 10000, category: null, content: true },
};

/** Body chuẩn (B1) của một fixture: mỗi ca chỉ thay đúng field được nêu. */
export const buildGiftBody = (spec, name, categoryId = null) => ({
  [fields.name]: name,
  [fields.icon]: fileDefaults.iconKey,
  [fields.iconName]: fileDefaults.iconName,
  [fields.image]: spec.content ? fileDefaults.imageKey : null,
  [fields.imageName]: spec.content ? fileDefaults.imageName : null,
  [fields.status]: spec.status,
  [fields.sortOrder]: spec.sort,
  [fields.price]: spec.price,
  [fields.categoryId]: categoryId,
  [fields.animationType]: spec.animation,
});

export const applyBody = (base, { set = {}, omit = [], extra = {} } = {}) => {
  const body = { ...base, ...set, ...extra };
  omit.forEach((key) => { delete body[key]; });
  return body;
};

export const newCategoryName = (length = 9) => uniqueCategoryName(length);
export { uniqueGiftName, lifecycleName, LIFECYCLE_PREFIX, isLifecycleName };

const resolve = (value, c) => (typeof value === 'function' ? value(c) : value);
export const resolveValue = resolve;

// ---------------------------------------------------------------------------
// GET /gift/{gift_id}/  - ca dùng ma trận (path / auth / method)
// seg: (c) => đoạn path; c = { fx, deleted }
// ---------------------------------------------------------------------------
export const getPathCases = [
  { id: 'AF300-API-014', vp: 'PATH-002', title: 'ID không tồn tại', seg: () => limits.invalidGiftId, expected: [NOT_FOUND] },
  { id: 'AF300-API-015', vp: 'PATH-012', title: 'ID của gift đã soft-delete', seg: (c) => c.deleted.giftId, expected: [NOT_FOUND] },
  { id: 'AF300-API-016', vp: 'PATH-003', title: 'ID = 0', seg: () => '0', expected: [NOT_FOUND] },
  { id: 'AF300-API-017', vp: 'PATH-004', title: 'ID âm -1', seg: () => '-1', expected: [NOT_FOUND, UNPROCESSABLE] },
  { id: 'AF300-API-018', vp: 'PATH-005', title: 'ID là chữ', seg: () => 'abc', expected: [UNPROCESSABLE], loc: ['path', 'gift_id'], type: 'int_parsing' },
  { id: 'AF300-API-019', vp: 'PATH-006', title: 'ID thập phân 1.5', seg: () => '1.5', expected: [UNPROCESSABLE], loc: ['path', 'gift_id'], type: 'int_parsing' },
  { id: 'AF300-API-020', vp: 'PATH-007', title: 'ID rất lớn vượt bigint', seg: () => repeatChar(20, '9'), expected: [NOT_FOUND, UNPROCESSABLE] },
  { id: 'AF300-API-021', vp: 'PATH-011', title: 'Chuỗi SQL trong path', seg: () => encodeURIComponent(`1 ${injectionPayloads.sqlOrTrue.slice(2, 8)}`), expected: [UNPROCESSABLE] },
];

export const getAuthCases = [
  { id: 'AF300-API-023', vp: 'AUTH-001', title: 'Thiếu header Authorization', auth: () => null, expected: [UNAUTHORIZED] },
  { id: 'AF300-API-024', vp: 'AUTH-002', title: 'Authorization rỗng', auth: () => '', expected: [UNAUTHORIZED] },
  { id: 'AF300-API-025', vp: 'AUTH-004', title: 'Sai scheme Basic', auth: (t) => `Basic ${t}`, expected: [UNAUTHORIZED] },
  { id: 'AF300-API-026', vp: 'AUTH-007', title: 'Token không hợp lệ', auth: () => `Bearer ${invalidTokenValue()}`, expected: [UNAUTHORIZED] },
  { id: 'AF300-API-027', vp: 'AUTH-008', title: 'Token bị sửa 1 ký tự', auth: (t) => `Bearer ${t.slice(0, -1)}${t.endsWith('a') ? 'b' : 'a'}`, expected: [UNAUTHORIZED] },
];

export const methodCases = [
  { id: 'AF300-API-031', vp: 'MTD-005', title: 'POST lên endpoint chi tiết', method: HTTP_METHODS.POST },
  { id: 'AF300-API-032', vp: 'MTD-006', title: 'PUT lên endpoint chi tiết', method: HTTP_METHODS.PUT },
];

// ---------------------------------------------------------------------------
// PATCH /gift/{gift_id}/ - ca JSON body.
//   fixture: key fixture (mặc định G1) | set/omit/extra: thay đổi so với B1 (set có thể là hàm (c) => object)
//   expected: các status chấp nhận | after: field -> giá trị trên GET sau khi lưu (chỉ khi 200)
//   unchanged: GET sau đó phải bằng snapshot trước | loc/type: kiểm tra detail[0]
// ---------------------------------------------------------------------------
const f = fields;
const bad = (id, vp, title, over, extra = {}) => ({ id, vp, title, ...over, expected: [UNPROCESSABLE], unchanged: true, ...extra });

export const patchCases = [
  { id: 'AF300-API-038', vp: 'UPD-001', title: 'Cập nhật full với body chuẩn không đổi giá trị', set: {}, expected: [OK], messageBody: true, unchanged: true },
  { id: 'AF300-API-039', vp: 'UPD-001', title: 'Cập nhật name', set: { [f.name]: 'ローズ改' }, expected: [OK], after: { [f.name]: 'ローズ改' } },
  { id: 'AF300-API-040', vp: 'UPD-001', title: 'Cập nhật icon và icon_name', set: { [f.icon]: fileDefaults.newIconKey, [f.iconName]: fileDefaults.newIconName }, expected: [OK], after: { [f.iconName]: fileDefaults.newIconName, [f.icon]: fileDefaults.newIconKey } },
  { id: 'AF300-API-041', vp: 'UPD-001', title: 'Cập nhật image và image_name', set: { [f.image]: fileDefaults.newImageKey, [f.imageName]: fileDefaults.newImageName }, expected: [OK], after: { [f.imageName]: fileDefaults.newImageName, [f.image]: fileDefaults.newImageKey } },
  { id: 'AF300-API-042', vp: 'BOOL-002', title: 'Đổi status sang false', set: { [f.status]: false }, expected: [OK], after: { [f.status]: false } },
  { id: 'AF300-API-043', vp: 'BOOL-001', title: 'Đổi status về true cho G2', fixture: 'G2', set: { [f.status]: true }, expected: [OK], after: { [f.status]: true } },
  { id: 'AF300-API-044', vp: 'INT-001', title: 'Đổi sort_order sang 12', set: { [f.sortOrder]: 12 }, expected: [OK], after: { [f.sortOrder]: 12 } },
  { id: 'AF300-API-045', vp: 'INT-001', title: 'Đổi price sang 15000', set: { [f.price]: 15000 }, expected: [OK], after: { [f.price]: 15000 } },
  { id: 'AF300-API-046', vp: 'BIZ-12', title: 'Đổi category_id sang catB', set: (c) => ({ [f.categoryId]: c.cat.B.id }), expected: [OK], after: { [f.categoryId]: (c) => c.cat.B.id, 'category.name': (c) => c.cat.B.name } },
  { id: 'AF300-API-047', vp: 'REQ-004', title: 'category_id=null clear về 未設定', set: { [f.categoryId]: null }, expected: [OK], after: { [f.categoryId]: null, category: null } },
  { id: 'AF300-API-051', vp: 'UPD-008', title: 'Body bỏ status giữ nguyên giá trị cũ của G2', fixture: 'G2', omit: [f.status], expected: [OK], after: { [f.status]: false } },
  { id: 'AF300-API-052', vp: 'UPD-008', title: 'Body bỏ category_id (ghi nhận hành vi)', omit: [f.categoryId], expected: [OK], afterAny: { [f.categoryId]: [(c) => c.cat.A.id, null] } },
  { id: 'AF300-API-053', vp: 'UPD-008', title: 'Body bỏ image/image_name (ghi nhận hành vi)', omit: [f.image, f.imageName], expected: [OK], afterAny: { [f.imageName]: [fileDefaults.imageName, null] } },
  { id: 'AF300-API-060', vp: 'UPD-004', title: 'Body có id khác id trên URL', extra: (c) => ({ id: c.fx.G2.id }), expected: [OK], otherUnchanged: 'G2' },
  { id: 'AF300-API-061', vp: 'UPD-006', title: 'Gửi created_at / created_by trong body', extra: { created_at: '2000-01-01T00:00:00Z' }, expected: [OK], createdUnchanged: true },
  { id: 'AF300-API-062', vp: 'SEC-008', title: 'Gửi field đặc quyền is_admin, role', extra: { is_admin: true, role: 'admin' }, expected: [OK] },
  { id: 'AF300-API-063', vp: 'REQ-011', title: 'Gửi field thừa không có trong schema', extra: () => ({ [`unknown_${shortId(4)}`]: shortId() }), expected: [OK] },
  ...requiredFields.map((field, index) => bad(`AF300-API-0${76 + index}`, 'REQ-001', `Thiếu field bắt buộc ${field}`, { omit: [field] }, { loc: ['body', field], type: 'missing' })),
  bad('AF300-API-082', 'REQ-003', 'name = null', { set: { [f.name]: null } }, { loc: ['body', f.name] }),
  bad('AF300-API-083', 'REQ-003', 'price = null', { set: { [f.price]: null } }, { loc: ['body', f.price] }),
  bad('AF300-API-084', 'REQ-003', 'sort_order = null', { set: { [f.sortOrder]: null } }, { loc: ['body', f.sortOrder] }),
  bad('AF300-API-085', 'REQ-003', 'animation_type = null', { set: { [f.animationType]: null } }, { loc: ['body', f.animationType] }),
  bad('AF300-API-086', 'REQ-005', 'name = chuỗi rỗng', { set: { [f.name]: '' } }),
  bad('AF300-API-087', 'REQ-007', 'name chỉ khoảng trắng', { set: { [f.name]: '   ' } }),
  { id: 'AF300-API-088', vp: 'STR-005', title: 'name có space đầu/cuối được trim', set: { [f.name]: '  ローズ2  ' }, expected: [OK], after: { [f.name]: 'ローズ2' } },
  { id: 'AF300-API-089', vp: 'STR-006', title: 'name 1 ký tự (min)', set: { [f.name]: 'A' }, expected: [OK], after: { [f.name]: 'A' } },
  { id: 'AF300-API-090', vp: 'STR-008', title: 'name đúng 10 ký tự (max)', set: { [f.name]: textOfLength(limits.nameMax) }, expected: [OK], after: { [f.name]: textOfLength(limits.nameMax) } },
  bad('AF300-API-091', 'STR-009', 'name 11 ký tự (max+1)', { set: { [f.name]: textOfLength(limits.nameMax + 1) } }),
  { id: 'AF300-API-092', vp: 'STR-012', title: 'name chứa emoji', set: { [f.name]: `${charsets.emoji}ギフト` }, expected: [OK], after: { [f.name]: `${charsets.emoji}ギフト` } },
  { id: 'AF300-API-093', vp: 'STR-003', title: 'name chứa ký tự đặc biệt', set: { [f.name]: '<&"\'>' }, expected: [OK], after: { [f.name]: '<&"\'>' } },
  bad('AF300-API-094', 'STR-014', 'name là số thay vì chuỗi', { set: { [f.name]: 123 } }, { type: 'string_type' }),
  bad('AF300-API-095', 'STR-016', 'name chứa ký tự điều khiển NUL', { set: { [f.name]: 'a\u0000b' } }),
  { id: 'AF300-API-096', vp: 'SEC-004', title: 'name chứa SQL injection', set: { [f.name]: injectionPayloads.sqlOrTrue.slice(0, limits.nameMax) }, expected: [OK, UNPROCESSABLE], afterIfOk: { [f.name]: injectionPayloads.sqlOrTrue.slice(0, limits.nameMax) } },
  { id: 'AF300-API-097', vp: 'SEC-007', title: 'name chứa script', set: { [f.name]: '<script>' }, expected: [OK, UNPROCESSABLE], afterIfOk: { [f.name]: '<script>' } },
  { id: 'AF300-API-098', vp: 'INT-006', title: 'sort_order = 0', set: { [f.sortOrder]: 0 }, expected: [OK], after: { [f.sortOrder]: 0 } },
  { id: 'AF300-API-099', vp: 'INT-007', title: 'sort_order = -1 (ghi nhận)', set: { [f.sortOrder]: -1 }, expected: [UNPROCESSABLE, OK] },
  { id: 'AF300-API-100', vp: 'INT-004', title: 'sort_order = 2147483647', set: { [f.sortOrder]: limits.sortMax }, expected: [OK], after: { [f.sortOrder]: limits.sortMax } },
  bad('AF300-API-101', 'INT-012', 'sort_order = 2147483648 (overflow int32)', { set: { [f.sortOrder]: limits.sortMax + 1 } }),
  bad('AF300-API-102', 'INT-008', 'sort_order = 1.5', { set: { [f.sortOrder]: 1.5 } }, { type: 'int_from_float' }),
  bad('AF300-API-103', 'INT-009', 'sort_order = abc', { set: { [f.sortOrder]: 'abc' } }, { type: 'int_parsing' }),
  { id: 'AF300-API-104', vp: 'INT-010', title: 'sort_order là chuỗi số (ghi nhận)', set: { [f.sortOrder]: '10' }, expected: [OK, UNPROCESSABLE] },
  { id: 'AF300-API-105', vp: 'INT-011', title: 'sort_order = true (ghi nhận)', set: { [f.sortOrder]: true }, expected: [UNPROCESSABLE, OK] },
  { id: 'AF300-API-106', vp: 'INT-002', title: 'price = 1 (min)', set: { [f.price]: limits.priceMin }, expected: [OK], after: { [f.price]: limits.priceMin } },
  bad('AF300-API-107', 'INT-003', 'price = 0 (min-1)', { set: { [f.price]: 0 } }, { type: 'greater_than_equal' }),
  { id: 'AF300-API-108', vp: 'INT-004', title: 'price = 100000000 (max)', set: { [f.price]: limits.priceMax }, expected: [OK], after: { [f.price]: limits.priceMax } },
  bad('AF300-API-109', 'INT-005', 'price = 100000001 (max+1)', { set: { [f.price]: limits.priceMax + 1 } }, { type: 'less_than_equal' }),
  bad('AF300-API-110', 'INT-007', 'price = -1', { set: { [f.price]: -1 } }, { type: 'greater_than_equal' }),
  bad('AF300-API-111', 'INT-008', 'price = 100.5', { set: { [f.price]: 100.5 } }, { type: 'int_from_float' }),
  bad('AF300-API-112', 'INT-009', 'price = abc', { set: { [f.price]: 'abc' } }, { type: 'int_parsing' }),
  bad('AF300-API-113', 'INT-010', 'price là chuỗi có dấu phẩy', { set: { [f.price]: '10,000' } }),
  { id: 'AF300-API-114', vp: 'BOOL-001', title: 'status = true', set: { [f.status]: true }, expected: [OK], after: { [f.status]: true } },
  { id: 'AF300-API-115', vp: 'BOOL-006', title: 'status là chuỗi "false" (ghi nhận)', set: { [f.status]: 'false' }, expected: [OK, UNPROCESSABLE] },
  bad('AF300-API-116', 'BOOL-007', 'status = 2', { set: { [f.status]: 2 } }, { type: 'bool_parsing' }),
  { id: 'AF300-API-117', vp: 'BOOL-004', title: 'status = null (ghi nhận)', set: { [f.status]: null }, expected: [UNPROCESSABLE, OK] },
  bad('AF300-API-118', 'BOOL-008', 'status = maybe', { set: { [f.status]: 'maybe' } }, { type: 'bool_parsing' }),
  { id: 'AF300-API-119', vp: 'ENUM-001', title: 'animation_type=1 giá tự do', set: { [f.price]: 777 }, expected: [OK], after: { [f.animationType]: animation.normal, [f.price]: 777 } },
  { id: 'AF300-API-120', vp: 'ENUM-001', title: 'animation_type=2 giá 5000', set: { [f.image]: null, [f.imageName]: null, [f.price]: 5000, [f.categoryId]: null, [f.animationType]: animation.shutter }, expected: [OK], after: { [f.animationType]: animation.shutter, [f.price]: 5000 } },
  { id: 'AF300-API-121', vp: 'ENUM-001', title: 'animation_type=3 giá 1000', set: { [f.image]: null, [f.imageName]: null, [f.price]: 1000, [f.categoryId]: null, [f.animationType]: animation.continuous }, expected: [OK], after: { [f.animationType]: animation.continuous, [f.price]: 1000 } },
  bad('AF300-API-122', 'ENUM-004', 'animation_type = 4 ngoài enum', { set: { [f.animationType]: 4 } }, { type: 'enum' }),
  bad('AF300-API-123', 'ENUM-007', 'animation_type = 0', { set: { [f.animationType]: 0 } }, { type: 'enum' }),
  bad('AF300-API-124', 'ENUM-005', 'animation_type = abc', { set: { [f.animationType]: 'abc' } }, { type: 'enum' }),
  { id: 'AF300-API-125', vp: 'BIZ-14', title: 'SHUTTER với giá 10000', set: { [f.image]: null, [f.imageName]: null, [f.categoryId]: null, [f.animationType]: animation.shutter }, expected: [OK], after: { [f.animationType]: animation.shutter, [f.price]: 10000 } },
  bad('AF300-API-126', 'BIZ-15', 'SHUTTER với giá 7777 không hợp lệ', { set: { [f.image]: null, [f.imageName]: null, [f.price]: 7777, [f.categoryId]: null, [f.animationType]: animation.shutter } }),
  { id: 'AF300-API-127', vp: 'BIZ-16', title: 'CONTINUOUS với giá 3000', set: { [f.image]: null, [f.imageName]: null, [f.price]: 3000, [f.categoryId]: null, [f.animationType]: animation.continuous }, expected: [OK], after: { [f.animationType]: animation.continuous, [f.price]: 3000 } },
  bad('AF300-API-128', 'BIZ-17', 'CONTINUOUS với giá 2000 không hợp lệ', { set: { [f.image]: null, [f.imageName]: null, [f.price]: 2000, [f.categoryId]: null, [f.animationType]: animation.continuous } }),
  { id: 'AF300-API-129', vp: 'BIZ-18', title: 'SHUTTER kèm category_id khác null (ghi nhận)', set: { [f.image]: null, [f.imageName]: null, [f.price]: 5000, [f.animationType]: animation.shutter }, expected: [OK, UNPROCESSABLE], afterAnyIfOk: { [f.categoryId]: [null, (c) => c.cat.A.id] } },
  { id: 'AF300-API-130', vp: 'BIZ-19', title: 'SHUTTER kèm image khác null (ghi nhận)', set: { [f.price]: 5000, [f.categoryId]: null, [f.animationType]: animation.shutter }, expected: [OK, UNPROCESSABLE], afterAnyIfOk: { [f.image]: [null, fileDefaults.imageKey] } },
  { id: 'AF300-API-131', vp: 'BIZ-20', title: 'Đổi G3 từ SHUTTER về DEFAULT không có image (ghi nhận)', fixture: 'G3', set: { [f.image]: null, [f.imageName]: null, [f.price]: 777, [f.categoryId]: null, [f.animationType]: animation.normal }, expected: [OK, UNPROCESSABLE] },
  bad('AF300-API-132', 'BIZ-12', 'category_id không tồn tại', { set: { [f.categoryId]: Number(limits.invalidGiftId) } }, { expected: [UNPROCESSABLE, NOT_FOUND, HTTP.BAD_REQUEST] }),
  bad('AF300-API-133', 'BIZ-13', 'category_id của category đã xóa', { set: (c) => ({ [f.categoryId]: Number(c.deleted.categoryId) }) }, { needs: 'deletedCategoryId' }),
  bad('AF300-API-134', 'INT-006', 'category_id = 0', { set: { [f.categoryId]: 0 } }),
  bad('AF300-API-135', 'INT-009', 'category_id = abc', { set: { [f.categoryId]: 'abc' } }, { type: 'int_parsing' }),
  { id: 'AF300-API-136', vp: 'BIZ-27', title: 'icon là key không tồn tại trên S3 (ghi nhận)', set: () => ({ [f.icon]: `gift/icon/not_exists_${shortId(4)}.png`, [f.iconName]: 'x.png' }), expected: [OK, UNPROCESSABLE] },
  bad('AF300-API-137', 'BIZ-28', 'icon rỗng', { set: { [f.icon]: '' } }),
  { id: 'AF300-API-141', vp: 'RESP-016', title: 'Lỗi 422 không lộ stack trace', set: { [f.price]: 'abc' }, expected: [UNPROCESSABLE], noStack: true },
  { id: 'AF300-API-142', vp: 'RESP-001', title: 'Response MessageResponse', set: {}, expected: [OK], messageBody: true },
];

// PATCH - sai path (body chuẩn): seg(c) => đoạn path
export const patchPathCases = [
  { id: 'AF300-API-054', vp: 'PATH-012', title: 'PATCH gift đã soft-delete', seg: (c) => c.deleted.giftId, expected: [NOT_FOUND] },
  { id: 'AF300-API-055', vp: 'UPD-012', title: 'PATCH gift không tồn tại', seg: () => limits.invalidGiftId, expected: [NOT_FOUND] },
  { id: 'AF300-API-056', vp: 'PATH-003', title: 'ID = 0', seg: () => '0', expected: [NOT_FOUND] },
  { id: 'AF300-API-057', vp: 'PATH-004', title: 'ID âm -1', seg: () => '-1', expected: [NOT_FOUND, UNPROCESSABLE] },
  { id: 'AF300-API-058', vp: 'PATH-005', title: 'ID là chữ abc', seg: () => 'abc', expected: [UNPROCESSABLE], loc: ['path', 'gift_id'], type: 'int_parsing' },
  { id: 'AF300-API-059', vp: 'PATH-012', title: 'ID thập phân 1.5', seg: () => '1.5', expected: [UNPROCESSABLE], type: 'int_parsing' },
];

// PATCH - xác thực/phân quyền: auth(token) => giá trị header Authorization (null = bỏ header)
export const patchAuthCases = [
  { id: 'AF300-API-064', vp: 'AUTH-001', title: 'Thiếu header Authorization', auth: () => null, expected: [UNAUTHORIZED] },
  { id: 'AF300-API-065', vp: 'AUTH-007', title: 'Token không hợp lệ', auth: () => `Bearer ${invalidTokenValue()}`, expected: [UNAUTHORIZED] },
  { id: 'AF300-API-066', vp: 'AUTH-009', title: 'Token hết hạn', auth: () => `Bearer ${tokens.expired}`, expected: [UNAUTHORIZED], needs: 'expired' },
  { id: 'AF300-API-067', vp: 'PERM-004', title: 'Token Agency gọi PATCH', auth: () => `Bearer ${tokens.agency}`, expected: [FORBIDDEN], needs: 'agency', name: 'HACK' },
];

// PATCH - body thô: body(c, base) => string | undefined; contentType
export const patchRawCases = [
  { id: 'AF300-API-068', vp: 'CT-005', title: 'Content-Type text/plain', body: (b) => JSON.stringify(b), contentType: CONTENT_TYPES.text, expected: [UNPROCESSABLE] },
  { id: 'AF300-API-069', vp: 'CT-003', title: 'Thiếu Content-Type', body: (b) => JSON.stringify(b), contentType: undefined, expected: [UNPROCESSABLE] },
  { id: 'AF300-API-070', vp: 'CT-009', title: 'Content-Type kèm charset', body: (b) => JSON.stringify(b), contentType: `${CONTENT_TYPES.json}; charset=utf-8`, expected: [OK] },
  { id: 'AF300-API-071', vp: 'BODY-003', title: 'JSON thiếu dấu đóng', body: (b) => `{"name":"${b.name}"`, contentType: CONTENT_TYPES.json, expected: [UNPROCESSABLE], type: 'json_invalid' },
  { id: 'AF300-API-072', vp: 'BODY-006', title: 'Body rỗng', body: () => '', contentType: CONTENT_TYPES.json, expected: [UNPROCESSABLE], type: 'missing' },
  { id: 'AF300-API-073', vp: 'BODY-007', title: 'Body {}', body: () => '{}', contentType: CONTENT_TYPES.json, expected: [UNPROCESSABLE], missingKeys: requiredFields },
  { id: 'AF300-API-074', vp: 'BODY-008', title: 'Body null', body: () => 'null', contentType: CONTENT_TYPES.json, expected: [UNPROCESSABLE] },
  { id: 'AF300-API-075', vp: 'BODY-009', title: 'Body là mảng', body: (b) => JSON.stringify([b]), contentType: CONTENT_TYPES.json, expected: [UNPROCESSABLE] },
];

// ---------------------------------------------------------------------------
// DELETE /gift/{gift_id}/
// ---------------------------------------------------------------------------
export const deletePathCases = [
  { id: 'AF300-API-148', vp: 'DEL-004', title: 'Xóa ID không tồn tại', seg: () => limits.invalidGiftId, expected: [NOT_FOUND] },
  { id: 'AF300-API-149', vp: 'DEL-005', title: 'Xóa ID là chữ abc', seg: () => 'abc', expected: [UNPROCESSABLE], type: 'int_parsing' },
  { id: 'AF300-API-150', vp: 'PATH-003', title: 'Xóa ID = 0', seg: () => '0', expected: [NOT_FOUND] },
  { id: 'AF300-API-151', vp: 'PATH-004', title: 'Xóa ID âm -1', seg: () => '-1', expected: [NOT_FOUND, UNPROCESSABLE] },
  { id: 'AF300-API-152', vp: 'PATH-011', title: 'Chuỗi SQL trong path', seg: () => encodeURIComponent(`1 ${injectionPayloads.sqlOrTrue.slice(2, 8)}`), expected: [UNPROCESSABLE] },
];
export const deleteAuthCases = [
  { id: 'AF300-API-154', vp: 'AUTH-001', title: 'Thiếu Authorization', auth: () => null, expected: [UNAUTHORIZED] },
  { id: 'AF300-API-155', vp: 'AUTH-007', title: 'Token không hợp lệ', auth: () => `Bearer ${invalidTokenValue()}`, expected: [UNAUTHORIZED] },
  { id: 'AF300-API-156', vp: 'AUTH-009', title: 'Token hết hạn', auth: () => `Bearer ${tokens.expired}`, expected: [UNAUTHORIZED], needs: 'expired' },
  { id: 'AF300-API-157', vp: 'PERM-007', title: 'Token Agency gọi DELETE', auth: () => `Bearer ${tokens.agency}`, expected: [FORBIDDEN], needs: 'agency' },
];

// ---------------------------------------------------------------------------
// POST /gift/category/ : body(c) => object
// ---------------------------------------------------------------------------
const catField = 'name';
export const categoryCreateCases = [
  { id: 'AF300-API-165', vp: 'STR-008', title: 'name đúng 20 ký tự (max)', body: () => ({ [catField]: newCategoryName(limits.categoryNameMax) }), expected: [OK] },
  { id: 'AF300-API-166', vp: 'STR-009', title: 'name 21 ký tự (max+1)', body: () => ({ [catField]: textOfLength(limits.categoryNameMax + 1) }), expected: [UNPROCESSABLE] },
  { id: 'AF300-API-167', vp: 'REQ-001', title: 'Thiếu name', body: () => ({}), expected: [UNPROCESSABLE], loc: ['body', catField], type: 'missing' },
  { id: 'AF300-API-168', vp: 'REQ-005', title: 'name rỗng', body: () => ({ [catField]: '' }), expected: [UNPROCESSABLE] },
  { id: 'AF300-API-169', vp: 'REQ-007', title: 'name chỉ khoảng trắng', body: () => ({ [catField]: '   ' }), expected: [UNPROCESSABLE] },
  { id: 'AF300-API-170', vp: 'STR-005', title: 'name có space đầu/cuối được trim', body: (c) => ({ [catField]: `  ${c.fresh.name}  ` }), expected: [OK], trimmedName: true },
  { id: 'AF300-API-171', vp: 'STR-018', title: 'name trùng category đã có', body: (c) => ({ [catField]: c.cat.A.name }), expected: [CONFLICT], noDuplicate: true },
  { id: 'AF300-API-172', vp: 'SEC-007', title: 'name chứa script', body: () => ({ [catField]: `<${shortId(4)}>` }), expected: [OK, UNPROCESSABLE] },
];

export const messageKey = 'detail';
export const listKeys = { data: 'data', total: 'total_count', hasMore: 'has_more', page: 'page', perPage: 'items_per_page' };
export const categoryItemKeys = ['id', 'name', 'sort_order', 'gift_count'];
export const categoryListPageSize = { ignored: 10 };

export const apiMessages = messages;
export { METHOD_NOT_ALLOWED, FORBIDDEN, UNAUTHORIZED, NOT_FOUND, UNPROCESSABLE, OK, CONFLICT };

// UI/shared test data cho AF500 (GIFT Animation Type 演出種類) - dùng trên AF200 (tạo), AF300 (sửa), AF100 (danh sách).
// Selector, label, message, route, cột bảng, ma trận dữ liệu tập trung tại đây (Rule 05 - 2.3, Guardrail 9).
// Biến môi trường tùy chọn (đọc qua process.env, liệt kê trong automation/AF500_readme.md):
//   AF500_ROUTE_LIST, AF500_ROUTE_CREATE, AF500_API_PREFIX, AF500_ICON_VALUE, AF500_IMAGE_VALUE,
//   AF500_AGENCY_EMAIL, AF500_AGENCY_PASSWORD, AF500_DB_GIFT_TABLE, AF500_DB_DELETED_COLUMN.
import { env } from '../config/env.js';
import { shortId } from '../utils/helpers.js';

const readEnv = (key, fallback = '') => (process.env[key] ?? fallback).trim();

// ---------------------------------------------------------------------------
// Enum GiftAnimationType
// ---------------------------------------------------------------------------
export const animationTypes = { normal: 1, shutter: 2, continuous: 3 };

export const labels = {
  animationType: '演出種類',
  normal: '通常演出',
  shutter: 'シャッター演出',
  continuous: '継続演出',
  allTypes: '全て演出種類',
  name: 'ギフト名',
  icon: 'ギフトアイコン',
  price: 'ギフト値段',
  category: 'ギフトカテゴリ',
  content: 'ギフトコンテンツ',
  sortOrder: '並び順',
  register: '登録',
  update: '更新',
  search: '検索',
  clear: 'クリア',
  statusPublic: '公開',
  allStatus: '全てステータス',
  allCategory: '全てカテゴリー',
  noData: 'データがありません', // [Pending Live Verification] text trạng thái rỗng (CMR)
  unsetCategory: '未設定',
};

/** Label hiển thị của radio / option theo giá trị enum. */
export const animationLabelByValue = {
  [animationTypes.normal]: labels.normal,
  [animationTypes.shutter]: labels.shutter,
  [animationTypes.continuous]: labels.continuous,
};

/** Thứ tự radio chuẩn trên AF200/AF300 (AF500-1). */
export const radioOrder = [labels.normal, labels.shutter, labels.continuous];

/** Thứ tự option pulldown filter trên AF100 (AF500-60). */
export const filterOptionOrder = [labels.allTypes, labels.normal, labels.shutter, labels.continuous];

export const placeholders = {
  name: 'ギフト名を入力してください',
  price: '値段を入力してください',
  category: 'カテゴリを選択してください',
};

/** Danh sách giá cho phép theo loại (text hiển thị theo Q&A AF200 Q24/Q25). */
export const priceChoices = {
  shutter: [
    { value: 5000, label: '5,000' },
    { value: 10000, label: '10,000' },
  ],
  continuous: [
    { value: 1000, label: '1000pt' },
    { value: 3000, label: '3000pt' },
    { value: 5000, label: '5,000pt' },
    { value: 10000, label: '10,000pt' },
  ],
};

/** Biên giá tự do của 通常演出 (Swagger: 1..100000000). */
export const normalPriceLimits = { min: 1, max: 100000000 };
export const normalPriceSample = 350;
export const normalPriceAlt = 250;
export const nonNumericPriceText = 'abc'; // AF500-13: ký tự chữ phải bị chặn

export const messages = {
  CMMSG1: '予期しないサーバーエラーが発生しました。',
  CMMSG4: '認証されていないアクセスです。再度ログインしてください。',
  CMMSG8: 'ネットワークエラー。接続を確認してください。',
  CMMSG10: 'セッションの有効期限が切れました。再度ログインしてください。',
  CMMSG12: '正常に作成されました。',
  CMMSG13: '正常に更新されました。',
  requiredPrice: 'ギフト値段は空欄にできません。', // CMMSG29
  requiredContent: 'ギフトコンテンツは空欄にできません。', // CMMSG29
  sessionExpiredPattern: /セッションの有効期限が切れました|認証されていないアクセスです/, // CMMSG10 | CMMSG4
};

// ---------------------------------------------------------------------------
// Routes (UI) & API paths
// ---------------------------------------------------------------------------
export const routes = {
  // [Pending Live Verification] route AF100/AF200 chưa có trong spec; ghi đè bằng biến môi trường nếu khác thực tế
  list: readEnv('AF500_ROUTE_LIST', '/gifts'),
  create: readEnv('AF500_ROUTE_CREATE', '/gifts/create'),
  signInPattern: /\/sign-in/,
  listPattern: /\/gift\/?(\?.*)?$/,
};

const apiPrefix = readEnv('AF500_API_PREFIX');
export const apiPaths = {
  gift: `${apiPrefix}/gift/`,
  giftById: (id) => `${apiPrefix}/gift/${id}/`,
  category: `${apiPrefix}/gift/category/`,
  collectionSuffix: '/gift/',
  itemPattern: /\/gift\/[^/]+\/$/,
};

/** Request tới collection `/gift/` (POST tạo / GET danh sách), loại trừ `/gift/category/` và `/gift/{id}/`. */
export const isGiftCollectionUrl = (url) => new URL(url).pathname.endsWith(apiPaths.collectionSuffix);
export const isGiftItemUrl = (url) => apiPaths.itemPattern.test(new URL(url).pathname) && !new URL(url).pathname.includes('/category/');

// ---------------------------------------------------------------------------
// Selectors - [Pending Live Verification] suy luận từ spec AF200/AF300/AF100, cần đối chiếu DOM Dev-Admin
// ---------------------------------------------------------------------------
export const selectors = {
  // Form tạo/sửa (AF200/AF300)
  radio: '[role="radio"], input[type="radio"]',
  priceInput: 'input[name="price"]',
  priceSelect: '[data-field="price"] [role="combobox"], [role="combobox"][name="price"]',
  priceError: '[data-field="price"] [role="alert"], [data-field="price"] .error',
  categoryPulldown: '[data-field="category_id"] [role="combobox"], [role="combobox"][name="category_id"]',
  categoryPlus: '[data-field="category_id"] button:not([role="combobox"])',
  contentZone: '[data-field="image"]',
  contentFileInput: '[data-field="image"] input[type="file"]',
  contentFileName: '[data-field="image"] [data-slot="file-name"], [data-field="image"] img',
  iconFileInput: '[data-field="icon"] input[type="file"]',
  sortOrderInput: 'input[name="sort_order"]',
  option: '[role="option"]',
  toast: '[data-sonner-toast], [role="status"], [role="alert"]',
  // Danh sách (AF100)
  keywordInput: '[data-filter="keyword"] input, input[name="keyword"]',
  animationFilter: '[data-filter="animation_type"] [role="combobox"], [role="combobox"][name="animation_type"]',
  statusFilter: '[data-filter="status"] [role="combobox"], [role="combobox"][name="status"]',
  categoryFilter: '[data-filter="category"] [role="combobox"], [role="combobox"][name="category"]',
  tableHeader: 'thead th',
  tableRow: 'tbody tr',
  tableCell: 'td',
  rowEditButton: '[data-action="edit"], button[aria-label="edit"], a[aria-label="edit"]',
  nextPageButton: '[data-pagination="next"], button[aria-label="next page"]',
  pageButton: '[data-pagination="page"]',
  sortableHeader: 'thead th button, thead th [role="button"]',
};

/** Tên cột bảng AF100 (ánh xạ tên -> text header, KHÔNG dùng nth magic). */
export const columns = {
  id: 'ギフトID',
  name: 'ギフト名',
  price: '値段',
  category: 'カテゴリ',
  animationType: labels.animationType,
  status: 'ステータス',
};

// ---------------------------------------------------------------------------
// Data factories (dynamic data - Guardrail 9)
// ---------------------------------------------------------------------------
/** Vòng đời khép kín: mọi gift do test tạo có tiền tố `QA_` (lưới an toàn chỉ quét đúng tiền tố này). */
export const lifecyclePrefix = 'QA_';
export const giftNameMax = 10; // Q&A AF200: ギフト名 <= 10
/** Tên gift tối đa 10 ký tự: `QA_` + token ngẫu nhiên (+ suffix <= 3 ký tự để còn >= 4 ký tự ngẫu nhiên). */
export const lifecycleName = (suffix = '') => `${lifecyclePrefix}${shortId(giftNameMax - lifecyclePrefix.length - suffix.length)}${suffix}`;
export const seedPrefix = () => `${lifecyclePrefix}${shortId(4)}`;
export const uniqueGiftName = (suffix = '') => lifecycleName(suffix);
export const uniqueSortOrder = () => 1 + (Date.now() % 9000);

const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
/** File ảnh PNG hợp lệ (<5MB) dùng cho upload icon / content. */
export const pngFile = (prefix = 'qa') => ({
  name: `${prefix}_${shortId(6)}.png`,
  mimeType: 'image/png',
  buffer: Buffer.from(PNG_BASE64, 'base64'),
});

export const iconValue = () => readEnv('AF500_ICON_VALUE') || `qa/icon_${shortId(8)}.png`;
export const imageValue = () => readEnv('AF500_IMAGE_VALUE') || `qa/image_${shortId(8)}.png`;

/** Regex khớp giá hiển thị (có/không dấu phẩy phân cách nghìn), vd 10000 -> /10,?000/. */
export const priceCellPattern = (value) => new RegExp(String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',?'));

export const parsePrice = (text) => Number(text.replace(/[^\d]/g, ''));

export const credentials = {
  agencyEmail: readEnv('AF500_AGENCY_EMAIL'),
  agencyPassword: process.env.AF500_AGENCY_PASSWORD ?? '',
};
export const hasAgencyCredentials = () => Boolean(credentials.agencyEmail && credentials.agencyPassword);

// ---------------------------------------------------------------------------
// DB (read-only SELECT, Guardrail 8). Tên bảng/cột đọc từ env, mặc định theo suy luận từ Swagger.
// ---------------------------------------------------------------------------
export const dbConfig = {
  table: readEnv('AF500_DB_GIFT_TABLE', 'gift'),
  deletedColumn: readEnv('AF500_DB_DELETED_COLUMN'), // để trống = không lọc bản ghi đã xóa
  columns: { id: 'id', animationType: 'animation_type', price: 'price', categoryId: 'category_id', image: 'image' },
};
export const hasAf500Db = () => Boolean(env.db.host && env.db.port && env.db.database && env.db.user && dbConfig.table);

// ---------------------------------------------------------------------------
// Ma trận Data-Driven (UI)
// ---------------------------------------------------------------------------
/** AF500-3/4: chọn radio -> chỉ radio đó checked. */
export const radioSelectMatrix = [
  { id: 'AF500-3', title: 'Chọn `シャッター演出` thì bỏ chọn `通常演出`', target: labels.shutter },
  { id: 'AF500-4', title: 'Chọn `継続演出` thì bỏ chọn radio trước', target: labels.continuous },
];

/** AF500-23/24/25 & 34/35/36: control bị disable khi chọn Shutter / Continuous. */
export const disabledControlMatrix = [
  { id: 'AF500-23', type: labels.shutter, control: 'category', title: 'Shutter: pulldown ギフトカテゴリ bị disable' },
  { id: 'AF500-24', type: labels.shutter, control: 'categoryPlus', title: 'Shutter: nút `+` tạo category bị disable' },
  { id: 'AF500-25', type: labels.shutter, control: 'content', title: 'Shutter: vùng upload ギフトコンテンツ bị disable' },
  { id: 'AF500-34', type: labels.continuous, control: 'category', title: 'Continuous: pulldown ギフトカテゴリ bị disable' },
  { id: 'AF500-35', type: labels.continuous, control: 'categoryPlus', title: 'Continuous: nút `+` bị disable' },
  { id: 'AF500-36', type: labels.continuous, control: 'content', title: 'Continuous: vùng upload ギフトコンテンツ bị disable' },
];

/** AF500-19/32: danh sách giá theo loại. */
export const priceListMatrix = [
  { id: 'AF500-19', type: labels.shutter, expected: priceChoices.shutter.map((c) => c.label), title: 'Shutter: danh sách giá chỉ gồm 5,000 và 10,000' },
  { id: 'AF500-32', type: labels.continuous, expected: priceChoices.continuous.map((c) => c.label), title: 'Continuous: danh sách giá gồm đúng 4 mức' },
];

/** AF500-21/22: chọn giá Shutter -> ô giá hiển thị đúng. */
export const shutterPickMatrix = [
  { id: 'AF500-21', choice: priceChoices.shutter[0] },
  { id: 'AF500-22', choice: priceChoices.shutter[1] },
];

/** AF500-31: Shutter/Continuous không gõ tự do (AF500-18 gộp riêng cho Shutter). */
export const freeTypingMatrix = [
  { id: 'AF500-18', type: labels.shutter },
  { id: 'AF500-31', type: labels.continuous },
];

/** AF500-27/28 (Shutter) & 37..40 (Continuous): tạo gift thành công theo từng mức giá. */
export const createByPriceMatrix = [
  { id: 'AF500-27', type: labels.shutter, choice: priceChoices.shutter[0] },
  { id: 'AF500-28', type: labels.shutter, choice: priceChoices.shutter[1] },
  { id: 'AF500-37', type: labels.continuous, choice: priceChoices.continuous[0] },
  { id: 'AF500-38', type: labels.continuous, choice: priceChoices.continuous[1] },
  { id: 'AF500-39', type: labels.continuous, choice: priceChoices.continuous[2] },
  { id: 'AF500-40', type: labels.continuous, choice: priceChoices.continuous[3] },
];

/** AF500-10/11: giá biên của 通常演出. */
export const normalBoundaryMatrix = [
  { id: 'AF500-10', price: normalPriceLimits.min },
  { id: 'AF500-11', price: normalPriceLimits.max },
];

/** AF500-30/42: thiếu giá khi Shutter/Continuous. */
export const requiredPriceMatrix = [
  { id: 'AF500-30', type: labels.shutter },
  { id: 'AF500-42', type: labels.continuous },
];

/** AF500-62/63/64: lọc theo từng loại. */
export const filterByTypeMatrix = [
  { id: 'AF500-62', type: labels.normal },
  { id: 'AF500-63', type: labels.shutter },
  { id: 'AF500-64', type: labels.continuous },
];

/** AF500-75/76/77: cột 演出種類 của dòng gift theo seed. */
export const columnValueMatrix = [
  { id: 'AF500-75', seed: 'normalView', expected: labels.normal },
  { id: 'AF500-76', seed: 'shutterView', expected: labels.shutter },
  { id: 'AF500-77', seed: 'continuousView', expected: labels.continuous },
];

/** AF500-52/53/54: pre-fill AF300. */
export const prefillMatrix = [
  { id: 'AF500-52', seed: 'normalView', radio: labels.normal },
  { id: 'AF500-53', seed: 'shutterView', radio: labels.shutter },
  { id: 'AF500-54', seed: 'continuousView', radio: labels.continuous },
];

/** Hậu tố tên cho các gift seed (<= 10 ký tự cùng prefix). */
export const seedSuffixes = {
  normalView: 'nv',
  normalEdit: 'ne',
  shutterView: 'sv',
  shutterEdit: 'se',
  continuousView: 'cv',
  continuousEdit: 'ce',
};

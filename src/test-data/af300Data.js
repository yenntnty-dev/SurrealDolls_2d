// UI test data cho AF300 (Admin - Gift Manage - Gift Update, Delete / ギフト更新).
// Selector, label, message, fixture, ma trận ca kiểm thử tập trung tại đây (Rule 05 - 2.3, Guardrail 9).
// Mọi selector đánh dấu [Pending Live Verification] cần đối chiếu DOM thực tế trên Dev-Admin.
//
// Biến môi trường tuỳ chọn (xem automation/AF300_readme.md):
//   AF300_ROUTE_DETAIL (mặc định /gift/{id}), AF300_ROUTE_LIST (mặc định /gift), AF300_ICON_KEY, AF300_ICON_NAME,
//   AF300_IMAGE_KEY, AF300_IMAGE_NAME, AF300_CATEGORY_A_NAME, AF300_CATEGORY_B_NAME.
import { charsets } from './commonData.js';
import { repeatChar, shortId } from '../utils/helpers.js';

const readEnv = (key, fallback) => (process.env[key] ?? '').trim() || fallback;

// ---------------------------------------------------------------------------
// Helper sinh dữ liệu động (tên tối đa 10 ký tự cho gift, 20 ký tự cho category)
// ---------------------------------------------------------------------------
export const formatThousands = (value) => Number(value).toLocaleString('en-US');
export const stripComma = (text) => String(text).replace(/,/g, '');
export const megabytes = (n) => n * 1024 * 1024;
const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Tiền tố chung cho mọi dữ liệu do bộ test tự tạo (vòng đời khép kín: tạo -> tìm -> sửa -> xóa). */
export const LIFECYCLE_PREFIX = 'QA_';
/** Tên do bộ test sinh: `QA_` + hex ngẫu nhiên (+ tùy chọn hậu tố `改` khi đổi tên). Dùng để bộ quét rác nhận diện chắc chắn. */
const lifecycleNamePattern = new RegExp(`^${LIFECYCLE_PREFIX}[0-9a-f]{1,20}改?$`);
export const isLifecycleName = (name) => typeof name === 'string' && lifecycleNamePattern.test(name);
/** Tên duy nhất `QA_xxxxx` (mặc định 8 ký tự, chừa chỗ cho hậu tố `改` trong giới hạn 10 của gift). */
export const lifecycleName = (length = 8) => `${LIFECYCLE_PREFIX}${shortId(Math.max(1, length - LIFECYCLE_PREFIX.length))}`;
/** Tên gift duy nhất, tối đa 8 ký tự (chừa chỗ cho hậu tố `改` của ca đổi tên). */
export const uniqueGiftName = () => lifecycleName(8);
/** Tên category duy nhất, tối đa 20 ký tự. */
export const uniqueCategoryName = (length = 9) => lifecycleName(length);
export const textOfLength = (length, char = charsets.japanese[0]) => repeatChar(length, char);

// ---------------------------------------------------------------------------
// Giới hạn nghiệp vụ & định dạng
// ---------------------------------------------------------------------------
export const limits = {
  nameMax: 10,
  categoryNameMax: 20,
  sortMax: 2147483647,
  priceMin: 1,
  priceMax: 100000000,
  fileMb: 5,
  invalidGiftId: '999999999',
};

export const formats = {
  icon: 'PNG, JPG, JPEG, SVG, WebP',
  content: 'PNG, Lottie, GIF',
};

export const labels = {
  name: 'ギフト名',
  icon: 'ギフトアイコン',
  content: 'ギフトコンテンツ',
  status: 'ステータス',
  sort: '並び順',
  price: 'ギフト値段',
  category: 'カテゴリ',
  animation: '演出種類',
  statusPublic: '公開',
  statusPrivate: '非公開',
  animationNormal: '通常演出',
  animationShutter: 'シャッター演出',
  animationContinuous: '継続演出',
  save: '保存',
  cancel: 'キャンセル',
  remove: '削除',
  confirmDelete: '削除する', // nút xác nhận trong dialog 削除確認 (xác minh live)
  change: '変更',
  add: '追加する',
  plus: '+',
  addCategoryTitle: 'カテゴリを追加します',
  dialogYes: 'Yes, Go Back',
  dialogCancel: 'Cancel',
  previewTitle: '画像プレビュー',
  pageTitle: 'ギフト更新',
  tabTitle: '商品管理｜ギフト管理',
  sidebarParent: '商品管理',
  sidebarGroup: 'ギフト管理',
  sidebarList: 'ギフト一覧',
  sidebarRegister: 'ギフト登録',
  crumbHome: 'ホーム',
  crumbList: 'ギフト管理',
  crumbCurrent: 'ギフト更新',
  listChangedAt: '変更日',
  closeButton: /close|閉じる|×|✕|X/i,
  clearCategory: /clear|クリア|✕|×/i,
  dialogCancelAny: /^(Cancel|キャンセル)$/,
};

export const placeholders = {
  name: 'ギフト名を入力してください',
  price: '値段を入力してください',
  category: 'カテゴリを選択してください',
  categoryName: /カテゴリ名/,
};

// Thông báo tập trung (Common MSG). Hàm nhận tên field để dựng message theo mẫu.
export const messages = {
  updated: '正常に更新されました。', // CMMSG13
  deleted: '正常に削除されました。', // CMMSG14
  notFound: 'リクエストされたリソースが見つかりません。', // CMMSG3
  sessionExpired: 'セッションの有効期限が切れました。再度ログインしてください。', // CMMSG10
  confirmBack: '戻ってもよろしいですか？保存されていない変更は失われます。', // CMMSG46
  confirmProceed: '本当に進みますか？', // CMMSG28
  loading: '読み込み中、しばらくお待ちください...', // CMMSG27
  fileSize: 'ファイルサイズは5MB以下にしてください。', // CMMSG45
  halfWidth: '半角数字のみ入力してください。', // CMMSG54
  categoryDuplicate: 'カテゴリ名は既に存在しています。', // CMMSG57
  required: (field) => `${field}は空欄にできません。`, // CMMSG29
  tooLong: (field, max) => `${field}は文字数が多すぎます。${max}文字以内で入力してください。`, // CMMSG49
  minValue: (field, min) => `${field}は${min}以上の値を入力してください。`, // CMMSG41
  maxValue: (field, max) => `${field}は${max}以下の値を入力してください。`, // CMMSG42
  invalidFormat: (list) => `無効な画像形式です。サポート形式: ${list}。`, // CMMSG43
};

// [Pending Live Verification] Route chi tiết (Q1) và danh sách; có thể ghi đè bằng biến môi trường.
const detailTemplate = readEnv('AF300_ROUTE_DETAIL', '/gifts/detail/{id}');
const listPath = readEnv('AF300_ROUTE_LIST', '/gifts');
export const routes = {
  detail: (id) => detailTemplate.replace('{id}', id),
  list: listPath,
  listWithKeyword: (keyword) => `${listPath}?${new URLSearchParams({ keyword })}`,
  detailPattern: (id) => new RegExp(`${escapeRegex(detailTemplate.replace('{id}', id))}/?(\\?.*)?$`),
  listPattern: new RegExp(`${escapeRegex(listPath)}/?(\\?.*)?$`),
  homePattern: /^https?:\/\/[^/]+\/?(\?.*)?$/,
  registerPattern: /(new|create|register)/i,
  /** Khớp request API theo loại: chi tiết gift hoặc category. */
  requestMatcher: (kind, id) => (kind === 'category'
    ? new RegExp('/gift/category/?(\\?.*)?$')
    : new RegExp(`/gift/${id}/?(\\?.*)?$`)),
};

// [Pending Live Verification] Selector suy luận từ UI shadcn/ui + label tiếng Nhật.
export const selectors = {
  formItem: '[data-slot="form-item"]',
  formMessage: '[data-slot="form-message"], [role="alert"], .text-destructive',
  fileInput: 'input[type="file"]',
  textInput: 'input',
  uploadControl: 'input[type="file"], button',
  dialog: '[role="dialog"], [role="alertdialog"]',
  popover: '[data-slot="popover-content"]',
  toast: '[data-sonner-toast], [role="status"]',
  breadcrumb: 'nav[aria-label="breadcrumb"], [data-slot="breadcrumb"]',
  breadcrumbItem: '[data-slot="breadcrumb-item"], [data-slot="breadcrumb-link"], [data-slot="breadcrumb-page"]',
  sidebar: '[data-sidebar="sidebar"], aside, nav',
  activeAncestor: 'xpath=ancestor-or-self::*[@data-active="true" or @aria-current="page"]',
  charCounter: 'text=/\\d+\\s*\\/\\s*10/',
  tableRow: 'tbody tr',
  rowEdit: 'button[aria-label="編集"]',
  radioGroup: '[role="radiogroup"]',
  combobox: '[role="combobox"]',
  option: '[role="option"]',
  modalImage: 'img',
  blankPage: 'body:empty',
  outsidePoint: { x: 1, y: 1 }, // vùng ngoài popover/dropdown
};

export const changedAtPattern = /\d{4}\/\d{2}\/\d{2}\s+\d{2}:\d{2}/;

// ---------------------------------------------------------------------------
// Fixture gift (tự tạo qua API, tên duy nhất, dọn trong afterEach)
// ---------------------------------------------------------------------------
export const animation = { normal: 1, shutter: 2, continuous: 3 };
export const fileDefaults = {
  iconKey: readEnv('AF300_ICON_KEY', 'gift/icon/rose.png'),
  iconName: readEnv('AF300_ICON_NAME', 'rose.png'),
  imageKey: readEnv('AF300_IMAGE_KEY', 'gift/image/rose.gif'),
  imageName: readEnv('AF300_IMAGE_NAME', 'rose.gif'),
  newIconKey: readEnv('AF300_NEW_ICON_KEY', 'gift/icon/new.png'),
  newIconName: readEnv('AF300_NEW_ICON_NAME', 'new.png'),
  newImageKey: readEnv('AF300_NEW_IMAGE_KEY', 'gift/image/new.gif'),
  newImageName: readEnv('AF300_NEW_IMAGE_NAME', 'new.gif'),
};
export const categoryNames = {
  A: readEnv('AF300_CATEGORY_A_NAME', ''),
  B: readEnv('AF300_CATEGORY_B_NAME', ''),
};
export const fixtureSpecs = {
  G1: { animation: animation.normal, status: true, sort: 5, price: 10000, category: 'A', content: true },
  G2: { animation: animation.normal, status: false, sort: 3, price: 10000, category: null, content: true },
  G3: { animation: animation.shutter, status: true, sort: 7, price: 5000, category: null, content: false },
  G4: { animation: animation.normal, status: true, sort: 8, price: 10000, category: null, content: true },
  G5: { animation: animation.continuous, status: true, sort: 9, price: 1000, category: null, content: false },
};
export const priceChoices = { shutter: [5000, 10000], continuous: [1000, 3000, 5000, 10000] };

// ---------------------------------------------------------------------------
// File upload giả lập (sinh trong bộ nhớ, không cần file trên đĩa)
// ---------------------------------------------------------------------------
const bytes = (...values) => Buffer.from(values);
const padded = (head, size) => Buffer.concat([head, Buffer.alloc(Math.max(0, size - head.length))]);
const pngHead = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const gifHead = Buffer.from('GIF89a');
const upload = (name, mimeType, buffer) => ({ name, mimeType, buffer });

export const uploadFiles = {
  iconPng: () => upload('icon.png', 'image/png', padded(pngHead, 1024)),
  iconJpg: () => upload('icon.jpg', 'image/jpeg', padded(bytes(0xff, 0xd8, 0xff, 0xe0), 1024)),
  iconJpeg: () => upload('icon.jpeg', 'image/jpeg', padded(bytes(0xff, 0xd8, 0xff, 0xe0), 1024)),
  iconSvg: () => upload('icon.svg', 'image/svg+xml', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"></svg>')),
  iconWebp: () => upload('icon.webp', 'image/webp', padded(Buffer.from('RIFF\u0000\u0000\u0000\u0000WEBPVP8 '), 1024)),
  iconGif: () => upload('icon.gif', 'image/gif', padded(gifHead, 1024)),
  iconPdf: () => upload('icon.pdf', 'application/pdf', padded(Buffer.from('%PDF-1.4'), 1024)),
  iconFake: () => upload('fake.png', 'image/png', Buffer.from('this is plain text, not an image')),
  icon5mb: () => upload('icon_5mb.png', 'image/png', padded(pngHead, megabytes(limits.fileMb))),
  icon6mb: () => upload('icon_6mb.png', 'image/png', padded(pngHead, megabytes(limits.fileMb + 1))),
  iconEmpty: () => upload('empty.png', 'image/png', Buffer.alloc(0)),
  contentPng: () => upload('content.png', 'image/png', padded(pngHead, 1024)),
  contentGif: () => upload('content.gif', 'image/gif', padded(gifHead, 1024)),
  contentJson: () => upload('content.json', 'application/json', Buffer.from(JSON.stringify({ v: '5.7.0', fr: 30, ip: 0, op: 30, w: 8, h: 8, layers: [] }))),
  contentLottie: () => upload('content.lottie', 'application/zip', padded(bytes(0x50, 0x4b, 0x03, 0x04), 1024)),
  contentJpg: () => upload('content.jpg', 'image/jpeg', padded(bytes(0xff, 0xd8, 0xff, 0xe0), 1024)),
  contentPdf: () => upload('content.pdf', 'application/pdf', padded(Buffer.from('%PDF-1.4'), 1024)),
  content5mb: () => upload('content_5mb.gif', 'image/gif', padded(gifHead, megabytes(limits.fileMb))),
  content6mb: () => upload('content_6mb.gif', 'image/gif', padded(gifHead, megabytes(limits.fileMb + 1))),
};

// ---------------------------------------------------------------------------
// Ma trận ca UI. flow: mảng [op, ...args]; op bắt đầu bằng '?' là kiểm tra (assert), còn lại là thao tác.
// Giá trị có thể là hàm (ctx) => giá trị, ctx = { fx, cat, ... } được resolve lúc chạy.
// open: key gift cần mở trước khi chạy flow (mặc định G1); open: null = flow tự điều hướng.
// ---------------------------------------------------------------------------
const fx = (key = 'G1') => (c) => c.fx[key];
const nameOf = (key = 'G1') => (c) => c.fx[key].name;
const catName = (key) => (c) => c.cat[key].name;
const renamed = (c) => `${c.fx.G1.name}改`;
const required = (key) => messages.required(labels[key]);
const typed = 'テスト';
const crumbTrail = [labels.crumbHome, labels.crumbList, labels.crumbCurrent];

const typedCases = (rows) => rows.map(([id, title, flow, extra = {}]) => ({ id, title, flow, ...extra }));

// 6-9: id không hợp lệ ở deep-link
const invalidIdRows = [
  ['AF300-6', 'deep-link id không phải số', 'abc'],
  ['AF300-7', 'deep-link id bằng 0', '0'],
  ['AF300-8', 'deep-link id âm', '-1'],
  ['AF300-9', 'deep-link id thập phân', '1.5'],
];

const nameInputRows = [
  ['AF300-40', 'nhập hiragana/katakana/kanji', 'ギフトテスト'],
  ['AF300-41', 'nhập chữ latin và số', 'Gift01'],
];

const iconFileRows = [
  ['AF300-58', 'chọn lại icon PNG', 'iconPng'],
  ['AF300-59', 'chọn lại icon JPG', 'iconJpg'],
  ['AF300-60', 'chọn lại icon JPEG', 'iconJpeg'],
  ['AF300-61', 'chọn lại icon SVG', 'iconSvg'],
  ['AF300-62', 'chọn lại icon WebP', 'iconWebp'],
  ['AF300-66', 'icon đúng 5MB', 'icon5mb', true],
];
const iconInvalidRows = [
  ['AF300-63', 'icon sai định dạng GIF', 'iconGif', messages.invalidFormat(formats.icon)],
  ['AF300-64', 'icon sai định dạng PDF', 'iconPdf', messages.invalidFormat(formats.icon)],
  ['AF300-65', 'icon đổi đuôi giả', 'iconFake', messages.invalidFormat(formats.icon)],
  ['AF300-67', 'icon vượt 5MB', 'icon6mb', messages.fileSize],
  ['AF300-68', 'icon file 0 byte', 'iconEmpty', messages.invalidFormat(formats.icon)],
];
const contentFileRows = [
  ['AF300-79', 'chọn lại content PNG', 'contentPng'],
  ['AF300-80', 'chọn lại content GIF', 'contentGif'],
  ['AF300-81', 'chọn lại content Lottie .json', 'contentJson'],
  ['AF300-82', 'chọn lại content Lottie .lottie', 'contentLottie'],
  ['AF300-85', 'content đúng 5MB', 'content5mb', true],
];
const contentInvalidRows = [
  ['AF300-83', 'content sai định dạng JPG', 'contentJpg', messages.invalidFormat(formats.content)],
  ['AF300-84', 'content sai định dạng PDF', 'contentPdf', messages.invalidFormat(formats.content)],
  ['AF300-86', 'content vượt 5MB', 'content6mb', messages.fileSize],
];

// Ma trận ô 並び順 / ギフト値段: [id, title, field, gõ vào, giá trị mong đợi (hoặc danh sách chấp nhận)]
const typeBlockRows = [
  ['AF300-104', 'sort nhập chữ cái', 'sort', 'abc', ['']],
  ['AF300-105', 'sort nhập ký tự đặc biệt', 'sort', '!@#', ['']],
  ['AF300-106', 'sort nhập số thập phân', 'sort', '1.5', ['15']],
  ['AF300-107', 'sort nhập số âm', 'sort', '-3', ['3']],
  ['AF300-122', 'price nhập chữ cái', 'price', 'abc', ['']],
  ['AF300-123', 'price nhập ký tự đặc biệt', 'price', '!@#', ['']],
  ['AF300-124', 'price nhập số thập phân', 'price', '100.5', ['1005']],
  ['AF300-125', 'price nhập số âm', 'price', '-100', ['100']],
];
const pasteBlockRows = [
  ['AF300-110', 'sort paste chuỗi chứa chữ', 'sort', '12ab', ['12', '']],
  ['AF300-127', 'price paste chuỗi chứa chữ', 'price', '12ab', ['12', '']],
];

// Lưu giá trị rồi kiểm tra message/thành công: [id, title, field, value, expected(msg|null=thành công)]
const saveFieldRows = [
  ['AF300-44', 'name 1 ký tự (min)', 'name', 'A', null],
  ['AF300-45', 'name đúng 10 ký tự (max)', 'name', textOfLength(limits.nameMax), null],
  ['AF300-46', 'name 11 ký tự (max+1)', 'name', textOfLength(limits.nameMax + 1), messages.tooLong(labels.name, limits.nameMax)],
  ['AF300-47', 'name bỏ trống', 'name', '', messages.required(labels.name)],
  ['AF300-48', 'name chỉ khoảng trắng', 'name', '   ', messages.required(labels.name)],
  ['AF300-113', 'sort giá trị 0', 'sort', '0', null],
  ['AF300-114', 'sort giá trị max', 'sort', String(limits.sortMax), null],
  ['AF300-115', 'sort vượt max', 'sort', String(limits.sortMax + 1), messages.maxValue(labels.sort, limits.sortMax)],
  ['AF300-112', 'sort bỏ trống', 'sort', '', messages.required(labels.sort)],
  ['AF300-129', 'price bỏ trống', 'price', '', messages.required(labels.price)],
  ['AF300-130', 'price giá trị 0 (min-1)', 'price', '0', messages.minValue(labels.price, limits.priceMin)],
  ['AF300-131', 'price giá trị 1 (min)', 'price', '1', null],
  ['AF300-132', 'price giá trị max', 'price', String(limits.priceMax), null],
  ['AF300-133', 'price vượt max', 'price', String(limits.priceMax + 1), messages.maxValue(labels.price, limits.priceMax)],
];

const trimRows = [
  ['AF300-49', 'name space đầu chuỗi', 'name', '  ローズ2', 'ローズ2', 'name'],
  ['AF300-50', 'name space cuối chuỗi', 'name', 'ローズ2  ', 'ローズ2', 'name'],
  ['AF300-109', 'sort space đầu và cuối', 'sort', ' 7 ', 7, 'sort_order'],
  ['AF300-126', 'price space đầu và cuối', 'price', ' 500 ', 500, 'price'],
];
const leadingZeroRows = [
  ['AF300-111', 'sort số 0 đầu', 'sort', '007', '7'],
  ['AF300-128', 'price số 0 đầu', 'price', '0100', '100'],
];

export const uiGroups = {
  nav: 'I. COMMON & NAVIGATION',
  name: '[1][2] ギフト名',
  icon: '[3][4] ギフトアイコン',
  content: '[5][6] ギフトコンテンツ',
  status: '[7] ステータス',
  sort: '[8][9] 並び順',
  price: '[10][11] ギフト値段',
  category: '[12][13] カテゴリ & popover',
  animation: '[14] 演出種類',
  cancel: '[15] キャンセル',
  save: '[16] 保存',
  remove: '[17] 削除',
};

export const uiCases = [
  // ------------------------------ I. COMMON & NAVIGATION ------------------------------
  ...typedCases([
    ['AF300-1', 'điều hướng từ AF100 và gọi GET chi tiết gift', [
      ['openFromList', 'G1'], ['?url', 'detail'], ['?requested', 'GET', 'gift'], ['?value', 'name', nameOf()],
    ], { group: 'nav', open: null }],
    ['AF300-2', 'URL chứa gift_id', [['?url', 'detail']], { group: 'nav' }],
    ['AF300-3', 'deep-link id hợp lệ pre-fill', [['gotoDetail', 'G1'], ['?url', 'detail'], ['?value', 'name', nameOf()]], { group: 'nav', open: null }],
    ['AF300-4', 'deep-link id không tồn tại', [
      ['gotoRaw', limits.invalidGiftId], ['?toast', 'notFound'], ['?url', 'list'],
    ], { group: 'nav', open: null }],
    ['AF300-5', 'deep-link id đã xóa', [
      ['openGift', 'G4'], ['delete'], ['deleteConfirm'], ['gotoDetail', 'G4'],
      ['?toast', 'notFound'], ['?url', 'list'], ['?hidden', 'form'],
    ], { group: 'nav', gifts: ['G4'], open: null }],
  ]),
  ...invalidIdRows.map(([id, title, segment]) => ({
    id, title, group: 'nav', open: null,
    flow: [['gotoRaw', segment], ['?toast', 'notFound'], ['?url', 'list'], ['?hidden', 'blankPage']],
  })),
  ...typedCases([
    ['AF300-10', 'truy cập khi chưa đăng nhập', [['logout'], ['gotoDetail', 'G1'], ['?url', 'login'], ['?hidden', 'form']], { group: 'nav', open: null }],
    ['AF300-11', 'phiên hết hạn khi mở màn', [['expireToken'], ['gotoDetail', 'G1'], ['?toast', 'sessionExpired'], ['?url', 'login']], { group: 'nav', open: null }],
    ['AF300-12', 'reload F5 khi chưa sửa', [['reload'], ['?visible', 'form'], ['?value', 'name', nameOf()]], { group: 'nav' }],
    ['AF300-13', 'reload F5 khi đang sửa', [['name', typed], ['reload'], ['?value', 'name', nameOf()], ['?noBrowserDialog']], { group: 'nav' }],
    ['AF300-14', 'nút Back trình duyệt', [['openFromList', 'G1'], ['back'], ['?url', 'list'], ['?visible', 'listTable']], { group: 'nav', open: null }],
    ['AF300-15', 'autofocus khi mở form', [['?focused', 'name']], { group: 'nav' }],
    ['AF300-21', 'quyền Master Admin thấy đủ form và 3 nút', [
      ['?visible', 'form'], ['?visible', 'cancel'], ['?visible', 'remove'], ['?visible', 'save'],
    ], { group: 'nav' }],
    ['AF300-23', 'sidebar menu cha 商品管理', [['?sidebarHas', labels.sidebarParent]], { group: 'nav' }],
    ['AF300-24', 'sidebar menu con ギフト管理', [
      ['?sidebarHas', labels.sidebarGroup], ['?sidebarHas', labels.sidebarList], ['?sidebarHas', labels.sidebarRegister],
    ], { group: 'nav' }],
    ['AF300-25', 'sidebar highlight ギフト一覧', [
      ['?sidebarActive', labels.sidebarList, true], ['?sidebarActive', labels.sidebarRegister, false],
    ], { group: 'nav' }],
    ['AF300-26', 'click menu ギフト一覧', [['menu', 'list'], ['?url', 'list']], { group: 'nav' }],
    ['AF300-27', 'click menu ギフト登録', [['menu', 'register'], ['?url', 'register']], { group: 'nav' }],
    ['AF300-28', 'click menu khi có thay đổi chưa lưu', [['name', typed], ['menu', 'list'], ['?dialog', messages.confirmBack]], { group: 'nav' }],
    ['AF300-29', 'tab title', [['?tabTitle', labels.tabTitle]], { group: 'nav' }],
    ['AF300-30', 'hiển thị breadcrumb', [['?crumbItems', crumbTrail]], { group: 'nav' }],
    ['AF300-31', 'click breadcrumb ホーム', [['crumb', 'home'], ['?url', 'home']], { group: 'nav' }],
    ['AF300-32', 'click breadcrumb ギフト管理', [['crumb', 'list'], ['?url', 'list']], { group: 'nav' }],
    ['AF300-33', 'breadcrumb item cuối không tabable', [['crumb', 'current'], ['?url', 'detail'], ['?visible', 'form']], { group: 'nav' }],
    ['AF300-34', 'click breadcrumb khi có thay đổi chưa lưu', [['name', typed], ['crumb', 'list'], ['?dialog', messages.confirmBack]], { group: 'nav' }],
    ['AF300-35', 'hiển thị title màn hình', [['?heading', labels.pageTitle]], { group: 'nav' }],
  ]),

  // ------------------------------ II. ギフト名 ------------------------------
  ...typedCases([
    ['AF300-37', 'placeholder khi xóa trắng', [['nameClear'], ['?placeholder', 'name', placeholders.name]], { group: 'name' }],
    ['AF300-38', 'pre-fill dữ liệu', [['?value', 'name', nameOf()]], { group: 'name' }],
    ['AF300-39', 'không có bộ đếm ký tự', [['?hidden', 'charCounter']], { group: 'name' }],
  ]),
  ...nameInputRows.map(([id, title, value]) => ({ id, title, group: 'name', flow: [['name', value], ['?value', 'name', value]] })),
  ...typedCases([
    ['AF300-42', 'nhập ký tự đặc biệt lưu nguyên văn', [
      ['name', '<b>&"\''], ['save'], ['?toast', 'updated'], ['gotoList'], ['?listRowHas', '<b>&"\''],
    ], { group: 'name' }],
    ['AF300-43', 'nhập emoji', [
      ['name', `${charsets.emoji}ギフト`], ['save'], ['?toast', 'updated'], ['gotoList'], ['?listRowHas', `${charsets.emoji}ギフト`],
    ], { group: 'name' }],
  ]),
  ...saveFieldRows.filter(([id]) => ['AF300-44', 'AF300-45', 'AF300-46', 'AF300-47', 'AF300-48'].includes(id))
    .map(([id, title, field, value, expected]) => ({
      id, title, group: 'name',
      flow: expected === null
        ? [[field, value], ['save'], ['?toast', 'updated']]
        : [[field, value], ['save'], ['?fieldError', field, expected], ['?noSuccessToast']],
    })),
  ...trimRows.filter(([id]) => ['AF300-49', 'AF300-50'].includes(id)).map(([id, title, field, value, saved, apiField]) => ({
    id, title, group: 'name',
    flow: [[field, value], ['save'], ['?toast', 'updated'], ['?serverGift', 'G1', apiField, saved]],
  })),
  ...typedCases([
    ['AF300-51', 'paste chuỗi dài hơn 10 ký tự', [
      ['namePaste', textOfLength(30)], ['save'], ['?fieldError', 'name', messages.tooLong(labels.name, limits.nameMax)],
    ], { group: 'name' }],
    ['AF300-52', 'tên trùng gift khác vẫn lưu được', [['name', nameOf('G2')], ['save'], ['?toast', 'updated']], { group: 'name', gifts: ['G1', 'G2'] }],
    ['AF300-53', 'lỗi biến mất sau khi sửa', [
      ['nameClear'], ['save'], ['?fieldError', 'name', messages.required(labels.name)],
      ['name', nameOf()], ['?noFieldError', 'name'],
    ], { group: 'name' }],
  ]),

  // ------------------------------ ギフトアイコン ------------------------------
  ...typedCases([
    ['AF300-55', 'pre-fill trạng thái đã upload', [
      ['?fileLink', 'icon', fileDefaults.iconName], ['?fileButton', 'icon', 'change'], ['?fileButton', 'icon', 'remove'],
    ], { group: 'icon' }],
    ['AF300-56', 'click tên file mở preview', [['iconPreview'], ['?modal', labels.previewTitle], ['?visible', 'modalImage']], { group: 'icon' }],
    ['AF300-57', 'đóng modal preview', [['iconPreview'], ['closeModal'], ['?hidden', 'modal'], ['?url', 'detail']], { group: 'icon' }],
  ]),
  ...iconFileRows.map(([id, title, fileKey, noError]) => ({
    id, title, group: 'icon',
    flow: [['iconChange', fileKey], ['?fileLink', 'icon', (c) => uploadFiles[fileKey]().name],
      ...(noError ? [['?noMsg', messages.fileSize]] : [])],
  })),
  ...iconInvalidRows.map(([id, title, fileKey, message]) => ({
    id, title, group: 'icon', flow: [['iconChange', fileKey], ['?msg', message]],
  })),
  ...typedCases([
    ['AF300-69', 'thay icon rồi lưu', [
      ['iconChange', 'iconPng'], ['save'], ['?toast', 'updated'], ['reopen'], ['?fileLink', 'icon', () => uploadFiles.iconPng().name],
    ], { group: 'icon' }],
    ['AF300-70', 'thay icon rồi Cancel giữ icon cũ', [
      ['iconChange', 'iconPng'], ['cancel'], ['dialogYes'], ['reopen'], ['?fileLink', 'icon', fileDefaults.iconName],
    ], { group: 'icon' }],
    ['AF300-71', 'xóa icon rồi lưu', [
      ['iconRemove'], ['save'], ['?fieldError', 'icon', required('icon')], ['?noSuccessToast'],
    ], { group: 'icon' }],

    // ------------------------------ ギフトコンテンツ ------------------------------
    ['AF300-77', 'content pre-fill trạng thái đã upload', [
      ['?fileLink', 'content', fileDefaults.imageName], ['?fileButton', 'content', 'change'], ['?fileButton', 'content', 'remove'],
    ], { group: 'content' }],
    ['AF300-78', 'click tên file content mở preview', [['contentPreview'], ['?modal', labels.previewTitle], ['?visible', 'modalImage']], { group: 'content' }],
  ]),
  ...contentFileRows.map(([id, title, fileKey, noError]) => ({
    id, title, group: 'content',
    flow: [['contentChange', fileKey], ['?fileLink', 'content', () => uploadFiles[fileKey]().name],
      ...(noError ? [['?noMsg', messages.fileSize]] : [])],
  })),
  ...contentInvalidRows.map(([id, title, fileKey, message]) => ({
    id, title, group: 'content', flow: [['contentChange', fileKey], ['?msg', message]],
  })),
  ...typedCases([
    ['AF300-87', 'thay content rồi lưu', [
      ['contentChange', 'contentPng'], ['save'], ['?toast', 'updated'], ['reopen'], ['?fileLink', 'content', () => uploadFiles.contentPng().name],
    ], { group: 'content' }],
    ['AF300-88', 'thay content rồi Cancel giữ content cũ', [
      ['contentChange', 'contentPng'], ['cancel'], ['dialogYes'], ['reopen'], ['?fileLink', 'content', fileDefaults.imageName],
    ], { group: 'content' }],
    ['AF300-89', 'xóa content rồi lưu', [
      ['contentRemove'], ['save'], ['?fieldError', 'content', required('content')], ['?noSuccessToast'],
    ], { group: 'content' }],
    ['AF300-91', 'gift shutter: content disable, không bắt buộc', [['?disabled', 'contentUpload'], ['?noFileLink', 'content']], { group: 'content', gifts: ['G3'], open: 'G3' }],

    // ------------------------------ ステータス ------------------------------
    ['AF300-93', 'hiển thị 2 radio 公開/非公開', [['?visible', 'statusPublic'], ['?visible', 'statusPrivate']], { group: 'status' }],
    ['AF300-94', 'pre-fill G1 公開', [['?radio', 'status', 'public', true], ['?radio', 'status', 'private', false]], { group: 'status' }],
    ['AF300-95', 'pre-fill G2 非公開', [['?radio', 'status', 'private', true], ['?radio', 'status', 'public', false]], { group: 'status', gifts: ['G2'], open: 'G2' }],
    ['AF300-96', 'chọn 非公開', [['status', 'private'], ['?radio', 'status', 'private', true], ['?radio', 'status', 'public', false]], { group: 'status' }],
    ['AF300-97', 'chọn lại 公開', [['status', 'private'], ['status', 'public'], ['?radio', 'status', 'public', true], ['?radio', 'status', 'private', false]], { group: 'status' }],
    ['AF300-98', 'đổi 公開 sang 非公開 rồi lưu', [['status', 'private'], ['save'], ['?toast', 'updated'], ['reopen'], ['?radio', 'status', 'private', true]], { group: 'status' }],
    ['AF300-99', 'đổi 非公開 sang 公開 rồi lưu', [['status', 'public'], ['save'], ['?toast', 'updated'], ['reopen'], ['?radio', 'status', 'public', true]], { group: 'status', gifts: ['G2'], open: 'G2' }],
    ['AF300-100', 'chọn radio bằng bàn phím', [['statusArrowDown'], ['?radio', 'status', 'private', true]], { group: 'status' }],

    // ------------------------------ 並び順 ------------------------------
    ['AF300-102', 'sort pre-fill dữ liệu', [['?value', 'sort', (c) => String(c.fx.G1.sort)]], { group: 'sort' }],
    ['AF300-103', 'sort nhập số hợp lệ rồi lưu', [['sort', '12'], ['save'], ['?toast', 'updated'], ['reopen'], ['?value', 'sort', '12']], { group: 'sort' }],
  ]),
  ...typeBlockRows.filter(([, , field]) => field === 'sort').map(([id, title, field, input, accepted]) => ({
    id, title, group: 'sort', flow: [['sortType', input], ['?valueNoCommaIn', 'sort', accepted]],
  })),
  ...typedCases([
    ['AF300-108', 'sort nhập số full-width', [
      ['sortType', '１２'], ['?valueOrMsg', 'sort', '', messages.halfWidth],
    ], { group: 'sort' }],
  ]),
  ...trimRows.filter(([id]) => id === 'AF300-109').map(([id, title, field, value, saved, apiField]) => ({
    id, title, group: 'sort', flow: [['sortType', value], ['save'], ['?toast', 'updated'], ['?serverGift', 'G1', apiField, saved]],
  })),
  ...pasteBlockRows.filter(([, , field]) => field === 'sort').map(([id, title, field, input, accepted]) => ({
    id, title, group: 'sort', flow: [['sortPaste', input], ['?valueNoCommaIn', 'sort', accepted]],
  })),
  ...leadingZeroRows.filter(([, , field]) => field === 'sort').map(([id, title, field, input, shown]) => ({
    id, title, group: 'sort', flow: [['sortType', input], ['save'], ['?toast', 'updated'], ['reopen'], ['?valueNoComma', 'sort', shown]],
  })),
  ...saveFieldRows.filter(([, , field]) => field === 'sort').map(([id, title, field, value, expected]) => ({
    id, title, group: 'sort',
    flow: expected === null
      ? [['sortType', value], ['save'], ['?toast', 'updated']]
      : [value === '' ? ['sortClear'] : ['sortType', value], ['save'], ['?fieldError', 'sort', expected], ['?noSuccessToast']],
  })),
  ...typedCases([
    ['AF300-116', 'sort trùng gift khác vẫn lưu được', [['sortType', (c) => String(c.fx.G2.sort)], ['save'], ['?toast', 'updated']], { group: 'sort', gifts: ['G1', 'G2'] }],

    // ------------------------------ ギフト値段 ------------------------------
    ['AF300-118', 'price placeholder khi xóa trắng', [['priceClear'], ['?placeholder', 'price', placeholders.price]], { group: 'price' }],
    ['AF300-119', 'price pre-fill có phân cách 3 số', [['?value', 'price', (c) => formatThousands(c.fx.G1.price)]], { group: 'price' }],
    ['AF300-120', 'price auto-format khi nhập', [['priceType', '1234567'], ['?value', 'price', formatThousands(1234567)]], { group: 'price' }],
    ['AF300-121', 'price nhập số nguyên hợp lệ rồi lưu', [
      ['priceType', '15000'], ['save'], ['?toast', 'updated'], ['reopen'], ['?value', 'price', formatThousands(15000)],
    ], { group: 'price' }],
  ]),
  ...typeBlockRows.filter(([, , field]) => field === 'price').map(([id, title, field, input, accepted]) => ({
    id, title, group: 'price', flow: [['priceType', input], ['?valueNoCommaIn', 'price', accepted]],
  })),
  ...trimRows.filter(([id]) => id === 'AF300-126').map(([id, title, field, value, saved, apiField]) => ({
    id, title, group: 'price', flow: [['priceType', value], ['save'], ['?toast', 'updated'], ['?serverGift', 'G1', apiField, saved]],
  })),
  ...pasteBlockRows.filter(([, , field]) => field === 'price').map(([id, title, field, input, accepted]) => ({
    id, title, group: 'price', flow: [['pricePaste', input], ['?valueNoCommaIn', 'price', accepted]],
  })),
  ...leadingZeroRows.filter(([, , field]) => field === 'price').map(([id, title, field, input, shown]) => ({
    id, title, group: 'price', flow: [['priceType', input], ['save'], ['?toast', 'updated'], ['reopen'], ['?valueNoComma', 'price', shown]],
  })),
  ...saveFieldRows.filter(([, , field]) => field === 'price').map(([id, title, field, value, expected]) => ({
    id, title, group: 'price',
    flow: expected === null
      ? [['priceType', value], ['save'], ['?toast', 'updated']]
      : [value === '' ? ['priceClear'] : ['priceType', value], ['save'], ['?fieldError', 'price', expected], ['?noSuccessToast']],
  })),

  // ------------------------------ カテゴリ pulldown & popover ------------------------------
  ...typedCases([
    ['AF300-136', 'pulldown pre-fill G1', [['?pulldownText', catName('A')]], { group: 'category' }],
    ['AF300-137', 'pulldown gift không category hiển thị placeholder', [['?pulldownText', placeholders.category]], { group: 'category', gifts: ['G2'], open: 'G2' }],
    ['AF300-138', 'mở danh sách options', [['categoryOpen'], ['?options', (c) => [c.cat.A.name, c.cat.B.name]]], { group: 'category' }],
    ['AF300-139', 'chọn option カテゴリA', [['categoryOpen'], ['categoryPick', catName('A')], ['?hidden', 'listbox'], ['?pulldownText', catName('A')]], { group: 'category', gifts: ['G2'], open: 'G2' }],
    ['AF300-140', 'chọn option カテゴリB', [['categoryOpen'], ['categoryPick', catName('B')], ['?hidden', 'listbox'], ['?pulldownText', catName('B')]], { group: 'category' }],
    ['AF300-141', 'đóng dropdown khi click ngoài', [['categoryOpen'], ['outsideClick'], ['?hidden', 'listbox'], ['?pulldownText', catName('A')]], { group: 'category' }],
    ['AF300-142', 'đổi category rồi lưu', [
      ['categoryOpen'], ['categoryPick', catName('B')], ['save'], ['?toast', 'updated'], ['reopen'], ['?pulldownText', catName('B')],
    ], { group: 'category' }],
    ['AF300-143', 'gán category cho gift chưa có category', [
      ['categoryOpen'], ['categoryPick', catName('A')], ['save'], ['?toast', 'updated'], ['reopen'], ['?pulldownText', catName('A')],
    ], { group: 'category', gifts: ['G2'], open: 'G2' }],
    ['AF300-144', 'clear category về 未設定', [
      ['categoryClear'], ['save'], ['?toast', 'updated'], ['reopen'], ['?pulldownText', placeholders.category],
    ], { group: 'category' }],
    ['AF300-145', 'không bắt buộc chọn category', [['save'], ['?noFieldError', 'category'], ['?toast', 'updated']], { group: 'category', gifts: ['G2'], open: 'G2' }],
    ['AF300-147', 'hiển thị nút +', [['?visible', 'plusButton']], { group: 'category' }],
    ['AF300-148', 'click nút + mở popover', [
      ['plus'], ['?visible', 'popover'], ['?popoverHas', labels.addCategoryTitle], ['?visible', 'popoverInput'], ['?visible', 'popoverAdd'],
    ], { group: 'category' }],
    ['AF300-149', 'đóng popover khi click ngoài', [['plus'], ['outsideClick'], ['?hidden', 'popover'], ['?noRequest', 'POST', 'category']], { group: 'category' }],
    ['AF300-150', 'nhập tên category hợp lệ', [
      ['plusName', (c) => c.fresh.cat1], ['plusAdd'], ['?hidden', 'popover'], ['categoryOpen'], ['?options', (c) => [c.fresh.cat1]],
    ], { group: 'category' }],
    ['AF300-151', 'category mới tự chọn vào pulldown', [
      ['plusName', (c) => c.fresh.cat1], ['plusAdd'], ['?pulldownText', (c) => c.fresh.cat1],
    ], { group: 'category' }],
    ['AF300-152', 'bỏ trống tên category', [['plus'], ['plusName', ''], ['plusAdd'], ['?popoverHas', messages.required('カテゴリ名')]], { group: 'category' }],
    ['AF300-153', 'tên category 20 ký tự (max)', [
      ['plusName', (c) => c.fresh.cat20], ['plusAdd'], ['?hidden', 'popover'],
    ], { group: 'category' }],
    ['AF300-154', 'tên category 21 ký tự (max+1)', [
      ['plusName', textOfLength(limits.categoryNameMax + 1)], ['plusAdd'], ['?popoverHas', messages.tooLong('カテゴリ名', limits.categoryNameMax)],
    ], { group: 'category' }],
    ['AF300-155', 'tên category trùng', [['plusName', catName('A')], ['plusAdd'], ['?popoverHas', messages.categoryDuplicate]], { group: 'category' }],
    ['AF300-156', 'tên category space đầu cuối được trim', [
      ['plusName', (c) => `  ${c.fresh.cat1}  `], ['plusAdd'], ['categoryOpen'], ['?options', (c) => [c.fresh.cat1]],
    ], { group: 'category' }],
    ['AF300-157', 'tên category chỉ khoảng trắng', [['plusName', '   '], ['plusAdd'], ['?popoverHas', messages.required('カテゴリ名')]], { group: 'category' }],
    ['AF300-158', 'category lưu độc lập khi Cancel gift', [
      ['plusName', (c) => c.fresh.cat1], ['plusAdd'], ['cancel'], ['dialogYes'], ['reopen'], ['categoryOpen'], ['?options', (c) => [c.fresh.cat1]],
    ], { group: 'category' }],
    ['AF300-159', 'double-click 追加する chỉ tạo 1 category', [
      ['plusName', (c) => c.fresh.cat1], ['plusAddDouble'], ['?requestCount', 'POST', 'category', 1],
    ], { group: 'category' }],

    // ------------------------------ 演出種類 ------------------------------
    ['AF300-161', 'hiển thị radio 演出種類', [
      ['?visible', 'animationLabel'], ['?visible', 'animationNormal'], ['?visible', 'animationShutter'], ['?visible', 'animationContinuous'],
    ], { group: 'animation' }],
    ['AF300-162', 'pre-fill 通常演出 (G1)', [['?radio', 'animation', 'normal', true]], { group: 'animation' }],
    ['AF300-163', 'pre-fill シャッター演出 (G3)', [['?radio', 'animation', 'shutter', true]], { group: 'animation', gifts: ['G3'], open: 'G3' }],
    ['AF300-164', 'pre-fill 継続演出 (G5)', [['?radio', 'animation', 'continuous', true]], { group: 'animation', gifts: ['G5'], open: 'G5' }],
    ['AF300-165', 'đổi sang シャッター演出', [
      ['anim', 'shutter'], ['?disabled', 'categoryPulldown'], ['?disabled', 'contentUpload'], ['?priceOptions', priceChoices.shutter.map(formatThousands)],
    ], { group: 'animation' }],
    ['AF300-166', 'đổi sang シャッター演出 giá cũ không hợp lệ bị reset', [
      ['priceType', '777'], ['anim', 'shutter'], ['?priceEmpty'],
    ], { group: 'animation' }],
    ['AF300-167', 'シャッター演出 chọn giá 5,000', [
      ['anim', 'shutter'], ['priceChoice', formatThousands(5000)], ['save'], ['?toast', 'updated'],
    ], { group: 'animation' }],
    ['AF300-168', 'シャッター演出 chọn giá 10,000', [
      ['anim', 'shutter'], ['priceChoice', formatThousands(10000)], ['save'], ['?toast', 'updated'],
    ], { group: 'animation' }],
    ['AF300-169', 'đổi sang 継続演出', [
      ['anim', 'continuous'], ['?disabled', 'categoryPulldown'], ['?disabled', 'contentUpload'], ['?priceOptions', priceChoices.continuous.map(formatThousands)],
    ], { group: 'animation' }],
    ['AF300-170', '継続演出 chọn giá 1000', [
      ['anim', 'continuous'], ['priceChoice', formatThousands(1000)], ['save'], ['?toast', 'updated'],
    ], { group: 'animation' }],
    ['AF300-171', 'đổi sang 継続演出 category cũ bị clear', [
      ['anim', 'continuous'], ['priceChoice', formatThousands(3000)], ['save'], ['reopen'], ['?pulldownText', placeholders.category],
    ], { group: 'animation' }],
    ['AF300-172', 'đổi ngược về 通常演出 từ G3', [
      ['anim', 'normal'], ['?enabled', 'contentUpload'], ['?enabled', 'priceInput'], ['?enabled', 'categoryPulldown'],
    ], { group: 'animation', gifts: ['G3'], open: 'G3' }],
    ['AF300-173', '通常演出 không upload content', [
      ['anim', 'normal'], ['save'], ['?fieldError', 'content', required('content')],
    ], { group: 'animation', gifts: ['G3'], open: 'G3' }],

    // ------------------------------ キャンセル ------------------------------
    ['AF300-174', 'hiển thị nút キャンセル', [['?visible', 'cancel']], { group: 'cancel' }],
    ['AF300-175', 'Cancel khi chưa sửa gì', [['cancel'], ['?url', 'list'], ['?noDialog']], { group: 'cancel' }],
    ['AF300-176', 'Cancel khi đã sửa dữ liệu', [
      ['name', typed], ['cancel'], ['?dialog', messages.confirmBack], ['?dialogButtons', [labels.dialogYes, labels.dialogCancel]],
    ], { group: 'cancel' }],
    ['AF300-177', 'chọn Cancel trên dialog', [
      ['name', typed], ['cancel'], ['dialogCancel'], ['?url', 'detail'], ['?value', 'name', typed],
    ], { group: 'cancel' }],
    ['AF300-178', 'chọn Yes, Go Back trên dialog', [
      ['name', typed], ['cancel'], ['dialogYes'], ['?url', 'list'], ['?listRowHas', nameOf()],
    ], { group: 'cancel' }],
    ['AF300-180', 'Cancel giữ filter của AF100', [
      ['openFromListFiltered', 'G1'], ['cancel'], ['?url', 'list'], ['?urlHasKeyword', nameOf()],
    ], { group: 'cancel', open: null }],
    ['AF300-181', 'Cancel sau khi chỉ đổi radio', [['status', 'private'], ['cancel'], ['?dialog', messages.confirmBack]], { group: 'cancel' }],

    // ------------------------------ 保存 ------------------------------
    ['AF300-182', 'hiển thị nút 保存', [['?visible', 'save']], { group: 'save' }],
    ['AF300-183', 'lưu thành công khi sửa ギフト名', [
      ['name', renamed], ['save'], ['?toast', 'updated'], ['?url', 'list'], ['?listRowHas', renamed],
    ], { group: 'save' }],
    ['AF300-184', 'lưu đồng thời nhiều field', [
      ['name', renamed], ['sortType', '9'], ['priceType', '20000'], ['status', 'private'], ['save'], ['?toast', 'updated'],
      ['reopen'], ['?value', 'name', renamed], ['?value', 'sort', '9'], ['?value', 'price', formatThousands(20000)], ['?radio', 'status', 'private', true],
    ], { group: 'save' }],
    ['AF300-185', 'lưu không sửa gì', [['save'], ['?toast', 'updated'], ['?url', 'list'], ['?listRowHas', nameOf()]], { group: 'save' }],
    ['AF300-186', 'cột 変更日 ở AF100 cập nhật', [
      ['name', renamed], ['save'], ['?toast', 'updated'], ['?listRowMatches', changedAtPattern],
    ], { group: 'save' }],
    ['AF300-187', 'loading khi lưu', [['slow'], ['saveNoWait'], ['?msg', messages.loading], ['?disabled', 'save']], { group: 'save' }],
    ['AF300-188', 'double-click 保存 chỉ gửi 1 request', [['saveDouble'], ['?requestCount', 'PATCH', 'gift', 1], ['?toastCount', 'updated', 1]], { group: 'save' }],
    ['AF300-189', 'không chặn nút khi form có lỗi', [['nameClear'], ['?enabled', 'save']], { group: 'save' }],
    ['AF300-190', 'hiển thị lỗi nhiều field cùng lúc', [
      ['nameClear'], ['sortClear'], ['save'],
      ['?fieldError', 'name', messages.required(labels.name)], ['?fieldError', 'sort', messages.required(labels.sort)],
    ], { group: 'save' }],
    ['AF300-191', 'giữ dữ liệu khi lỗi validate', [
      ['nameClear'], ['sortType', '9'], ['save'], ['?url', 'detail'], ['?value', 'sort', '9'],
    ], { group: 'save' }],
    ['AF300-195', 'lưu khi phiên hết hạn', [['expireToken'], ['save'], ['?toast', 'sessionExpired'], ['?url', 'login']], { group: 'save' }],
    ['AF300-202', 'sau lưu AF100 hiển thị đúng giá', [
      ['priceType', '20000'], ['save'], ['?toast', 'updated'], ['?listRowHas', formatThousands(20000)],
    ], { group: 'save' }],
    ['AF300-203', 'sau lưu AF100 hiển thị đúng trạng thái', [
      ['status', 'private'], ['save'], ['?toast', 'updated'], ['?listRowHas', labels.statusPrivate],
    ], { group: 'save' }],
    ['AF300-204', 'sau lưu AF100 hiển thị đúng category', [
      ['categoryOpen'], ['categoryPick', catName('B')], ['save'], ['?toast', 'updated'], ['?listRowHas', catName('B')],
    ], { group: 'save' }],

    // ------------------------------ 削除 ------------------------------
    ['AF300-205', 'hiển thị nút 削除', [['?visible', 'remove']], { group: 'remove' }],
    ['AF300-207', 'click 削除 mở popup xác nhận', [['delete'], ['?dialog', messages.confirmProceed]], { group: 'remove', gifts: ['G4'], open: 'G4' }],
    ['AF300-208', 'các nút trên popup xác nhận', [
      ['delete'], ['?dialogButtons', [labels.cancel, labels.remove]], ['?visible', 'dialogClose'],
    ], { group: 'remove', gifts: ['G4'], open: 'G4' }],
    ['AF300-209', 'hủy xóa bằng nút キャンセル', [
      ['delete'], ['dialogCancel'], ['?noDialog'], ['?url', 'detail', 'G4'], ['?serverGiftExists', 'G4'],
    ], { group: 'remove', gifts: ['G4'], open: 'G4' }],
    ['AF300-210', 'hủy xóa bằng nút X', [
      ['delete'], ['dialogClose'], ['?noDialog'], ['?serverGiftExists', 'G4'],
    ], { group: 'remove', gifts: ['G4'], open: 'G4' }],
    ['AF300-211', 'hủy xóa bằng phím Esc', [
      ['delete'], ['pressEscape'], ['?noDialog'], ['?serverGiftExists', 'G4'],
    ], { group: 'remove', gifts: ['G4'], open: 'G4' }],
    ['AF300-212', 'xác nhận xóa thành công', [
      ['delete'], ['deleteConfirm'], ['?toast', 'deleted'], ['?url', 'list'],
    ], { group: 'remove', gifts: ['G4'], open: 'G4' }],
    ['AF300-213', 'gift đã xóa không còn trong AF100', [
      ['delete'], ['deleteConfirm'], ['gotoList'], ['?listRowAbsent', nameOf('G4')],
    ], { group: 'remove', gifts: ['G4'], open: 'G4' }],
    ['AF300-215', 'double-click xác nhận xóa chỉ gửi 1 request', [
      ['delete'], ['deleteConfirmDouble'], ['?requestCount', 'DELETE', 'gift', 1], ['?toastCount', 'deleted', 1],
    ], { group: 'remove', gifts: ['G4'], open: 'G4' }],
    ['AF300-218', 'xóa khi phiên hết hạn', [
      ['expireToken'], ['delete'], ['deleteConfirm'], ['?toast', 'sessionExpired'], ['?url', 'login'],
    ], { group: 'remove', gifts: ['G4'], open: 'G4' }],
    ['AF300-221', 'xóa gift có thay đổi chưa lưu', [
      ['name', typed], ['delete'], ['deleteConfirm'], ['?toast', 'deleted'], ['?serverGiftGone', 'G4'],
    ], { group: 'remove', gifts: ['G4'], open: 'G4' }],
  ]),
];

export const uiCaseIds = uiCases.map((c) => c.id);

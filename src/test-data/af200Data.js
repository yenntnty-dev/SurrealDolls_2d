// UI test data AF200 (Admin - Gift Manage - Gift Create / ギフト登録).
// Selector, label, message, route, ma trận nhập liệu tập trung tại đây (Rule 05 - 2.3, Guardrail #9).
// Mọi locator chưa kiểm chứng trên DOM thật đều là [Pending Live Verification].
import { timeouts } from './commonData.js';
import { repeatChar, shortId } from '../utils/helpers.js';

const readEnv = (key, fallback = '') => (process.env[key] ?? fallback).trim();

/** Biến môi trường riêng của AF200 (đã liệt kê trong automation/AF200_readme.md). */
export const af200Env = {
  createPath: readEnv('AF200_CREATE_PATH', '/gifts/create'), // [Pending Live Verification] route màn AF200
  listPath: readEnv('AF200_LIST_PATH', '/gifts'), // [Pending Live Verification] route màn AF100
  homePath: readEnv('AF200_HOME_PATH', '/'),
  apiPrefix: readEnv('AF200_API_PREFIX'), // để trống -> suy ra từ API_LOGIN_PATH (bỏ /auth/login/)
  agencySignInPath: readEnv('AF200_AGENCY_SIGNIN_PATH', '/sign-in/agency'),
  agencyLoginId: readEnv('AF200_AGENCY_LOGIN_ID'),
  agencyPassword: process.env.AF200_AGENCY_PASSWORD ?? '',
  agencyApiLoginPath: readEnv('AF200_AGENCY_API_LOGIN_PATH'),
  monitorToken: readEnv('AF200_MONITOR_TOKEN'), // token vai trò 監視員 (chưa có trong TEST_CONFIG)
  logoutPath: readEnv('AF200_LOGOUT_PATH'), // endpoint đăng xuất (để kiểm tra token sau logout)
  dbGiftTable: readEnv('AF200_DB_GIFT_TABLE', 'gift'),
  dbCategoryTable: readEnv('AF200_DB_CATEGORY_TABLE', 'gift_category'),
};

export const routes = {
  create: af200Env.createPath,
  list: af200Env.listPath,
  home: af200Env.homePath,
  signInPattern: /\/sign-in/,
  createPattern: new RegExp(`${af200Env.createPath.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}/?(\\?.*)?$`),
  listPattern: new RegExp(`${af200Env.listPath.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}/?(\\?.*)?$`),
  homePattern: /\/(home|dashboard)?\/?(\?.*)?$/, // [Pending Live Verification]
};

export const labels = {
  sidebarProduct: '商品管理',
  sidebarGiftManage: 'ギフト管理',
  sidebarGiftList: 'ギフト一覧',
  sidebarGiftCreate: 'ギフト登録',
  screenTitle: 'ギフト登録',
  breadcrumb: ['ホーム', 'ギフト管理', 'ギフト登録'],
  tabTitle: '商品管理｜ギフト管理',
  animationType: '演出種類',
  status: 'ステータス',
  name: 'ギフト名',
  icon: 'ギフトアイコン',
  iconUploadLabel: 'ギフトアイコンをアップロード',
  content: 'ギフトコンテンツ',
  contentUploadLabel: 'ギフト画像をアップロード',
  upload: 'アップロード',
  fileLink: '画像リンク',
  change: '変更',
  remove: '削除',
  sortOrder: '並び順',
  price: 'ギフト値段',
  category: 'ギフトカテゴリ',
  addCategoryTitle: 'カテゴリを追加します',
  addCategorySubmit: '追加する',
  categoryName: 'カテゴリ名',
  previewTitle: '画像プレビュー',
  close: '閉じる',
  submit: '登録',
  cancel: 'キャンセル',
  confirmYes: 'Yes, Go Back',
  confirmCancel: 'Cancel',
  contentHintFormat: 'アップロード可能な画像形式：PNG、Lottie、GIF',
  contentHintSize: '最大ファイルサイズ：5MB',
  listCreateButton: 'ギフト登録', // [Pending Live Verification] nút tạo gift mới tại AF100
  animation: {
    normal: '通常演出',
    shutter: 'シャッター演出',
    continuous: '継続演出',
  },
  statusOption: { public: '公開', private: '非公開' },
};

export const placeholders = {
  name: 'ギフト名を入力してください',
  price: '値段を入力してください',
  category: 'カテゴリを選択してください',
};

/** Kiểu演出: giá trị animation_type gửi API + các mức giá được phép (AF500). */
export const animationTypes = {
  normal: { key: 'normal', value: 1, prices: null },
  shutter: { key: 'shutter', value: 2, prices: [5000, 10000] },
  continuous: { key: 'continuous', value: 3, prices: [1000, 3000, 5000, 10000] },
};

export const limits = {
  nameMax: 10,
  categoryMax: 20,
  priceMin: 1,
  priceMax: 100000000,
  int32Max: 2147483647,
  fileMaxBytes: 5 * 1024 * 1024,
  sampleSortOrder: 5,
};

/** Bộ thông điệp tập trung (Common MSG). `{Field}` đã được tham số hóa. */
export const messages = {
  created: '正常に作成されました。', // CMMSG12
  serverError: '予期しないサーバーエラーが発生しました。', // CMMSG1
  noPermission: 'この操作を行う権限がありません。', // CMMSG5
  networkError: 'ネットワークエラー。接続を確認してください。', // CMMSG8
  uploadFailed: 'ファイルのアップロードに失敗しました。', // CMMSG23
  confirmLeave: '戻ってもよろしいですか？保存されていない変更は失われます。', // CMMSG46
  noResult: '一致する検索結果はありません。', // CMMSG47
  categoryExists: 'カテゴリ名は既に存在しています。', // CMMSG57
  required: (field) => `${field}は空欄にできません。`, // CMMSG29
  tooLong: (field, max) => `${field}は文字数が多すぎます。${max}文字以内で入力してください。`, // CMMSG49
  priceTooHigh: `ギフト値段は${String(100000000).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}以下の値を入力してください。`, // CMMSG42
  fileSize: 'ファイルサイズは5MB以下にしてください。', // CMMSG45
  iconFormat: /無効なファイル形式です。サポート形式: PNG、JPG、JPEG、SVG、WebP。/, // CMMSG44 ({Field} thay đổi)
  contentFormat: /無効な画像形式です。サポート形式: PNG、Lottie、GIF。/, // CMMSG43
  // [Pending Live Verification] nội dung chính xác CMMSG2/7/10/41/42(sort_order) chưa có trong spec -> khớp theo từ khóa
  serviceUnavailable: /サービス|利用できません|メンテナンス/, // CMMSG2
  timeout: /タイムアウト|時間/, // CMMSG7
  sessionExpired: /セッション|ログイン|認証/, // CMMSG10
  minValue: /以上|より大きい|最小/, // CMMSG41
  maxValueGeneric: /以下の値を入力してください/, // CMMSG42 (generic)
  englishRaw: /Field required|Input should|value is not/i, // message EN thô của Pydantic
  englishRawSample: 'Field required', // message BE thô dùng khi mock 422
  japaneseText: /[぀-ヿ一-龯]/,
};

// [Pending Live Verification] toàn bộ selector suy luận từ spec (shadcn/ui), cần đối chiếu DOM thực tế Dev-Admin
export const selectors = {
  screenTitle: 'h1, [data-slot="card-title"], [data-testid="screen-title"]',
  breadcrumb: 'nav[aria-label="breadcrumb"], [data-slot="breadcrumb"]',
  breadcrumbItem: '[data-slot="breadcrumb-item"], [data-slot="breadcrumb-link"], [data-slot="breadcrumb-page"]',
  sidebar: '[data-sidebar="sidebar"], [data-slot="sidebar"], aside',
  sidebarActiveItem: '[data-active="true"], [aria-current="page"]',
  fieldGroup: '[data-slot="form-item"], .form-group, [data-testid^="field-"]',
  fieldError: '[data-slot="form-message"], .text-destructive, [role="alert"]',
  requiredMark: '[data-testid="required-mark"], .required, .text-destructive',
  textInput: 'input:not([type="file"]):not([type="radio"]):not([type="checkbox"])',
  selectTrigger: '[role="combobox"], [data-slot="select-trigger"]',
  fileInput: 'input[type="file"]',
  addCategoryButton: '[data-testid="add-category-button"], button[aria-label="add-category"]',
  popover: '[data-slot="popover-content"], [role="dialog"][data-state="open"].popover',
  dialog: '[role="alertdialog"], [role="dialog"]',
  toast: '[data-sonner-toast], [role="status"], [data-slot="toast"]',
  tableRow: 'tbody tr, [role="row"]',
  previewImage: 'img',
  boldTag: 'b, strong',
  clearCategory: '[data-testid="clear-category"], button[aria-label="clear"]',
};

export const timing = { shortPause: 300, mockDelay: timeouts.slowResponse, pageLoad: timeouts.pageLoad, action: timeouts.action };

// ---------------------------------------------------------------------------
// Matcher URL cho page.route / waitForResponse (không gán cứng URL đầy đủ)
// ---------------------------------------------------------------------------
const pathOf = (url) => new URL(url).pathname;
export const urlMatchers = {
  giftPost: (req) => req.method() === 'POST' && /\/gift\/?$/.test(pathOf(req.url())),
  categoryGet: (req) => req.method() === 'GET' && /\/gift\/category\/?$/.test(pathOf(req.url())),
  categoryPost: (req) => req.method() === 'POST' && /\/gift\/category\/?$/.test(pathOf(req.url())),
  presignPost: (req) => req.method() === 'POST' && /generate_presigned_url_for_upload\/?$/.test(pathOf(req.url())),
  storagePut: (req) => req.method() === 'PUT',
};

// ---------------------------------------------------------------------------
// Dynamic data helpers
// ---------------------------------------------------------------------------
export const formatThousands = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

let sequence = 0;
/** Chuỗi duy nhất độ dài `length` (bắt đầu bằng chữ cái, chỉ [a-z0-9]). */
export const uniqueToken = (length, prefix = 'g') => {
  sequence += 1;
  const raw = `${prefix}${Date.now().toString(36)}${sequence.toString(36)}${shortId(8)}`.replace(/[^a-z0-9]/gi, '');
  return raw.length >= length ? raw.slice(raw.length - length).replace(/^\d/, prefix) : raw.padEnd(length, 'x');
};
/** Tiền tố nhận diện dữ liệu do bộ test tạo: orphan sweeper chỉ xóa tên bắt đầu bằng tiền tố này. */
export const QA_PREFIX = 'QA_';
/** Tên vòng đời khép kín: `QA_` + token duy nhất, tổng độ dài đúng `length` (giữ nguyên các ca biên 10/11/20/21 ký tự). */
export const lifecycleName = (length, kind = 'g') => (length <= QA_PREFIX.length ? QA_PREFIX.slice(0, length) : `${QA_PREFIX}${uniqueToken(length - QA_PREFIX.length, kind)}`);
export const uniqueGiftName = (length = 9) => lifecycleName(length, 'g');
export const uniqueCategoryName = (length = 12) => lifecycleName(length, 'c');
export const randomLetter = () => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'[Math.floor(Math.random() * 52)];

export const textSamples = {
  japanese: 'ありがとう',
  alnum: 'Rose01',
  special: '!@#$%',
  emoji: '🎁🌹',
  oneChar: 'あ',
  zenkaku10: 'あいうえおかきくけこ',
  zenkaku11: 'あいうえおかきくけこさ',
  html: '<b>x</b>',
  script: '<script>1</script>',
  sql: "' OR 1=1 --",
  spacesHalf: '   ',
  spacesFull: '　　　',
  xssFlag: '__af200Xss',
};

// ---------------------------------------------------------------------------
// File upload factories (tạo file trong bộ nhớ, không cần file trên đĩa)
// ---------------------------------------------------------------------------
const base64 = {
  png: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  gif: 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  jpg: '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  webp: 'UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==',
};
const mimeByExt = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml',
  gif: 'image/gif', json: 'application/json', lottie: 'application/zip', pdf: 'application/pdf', txt: 'text/plain', exe: 'application/octet-stream',
};
const lottieJson = '{"v":"5.7.0","fr":30,"ip":0,"op":60,"w":100,"h":100,"nm":"af200","layers":[]}';
const svgHead = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><!--';
const svgTail = '--></svg>';

const bodyFor = (kind) => {
  if (base64[kind]) return Buffer.from(base64[kind], 'base64');
  if (kind === 'svg') return Buffer.from(`${svgHead}${svgTail}`);
  if (kind === 'json') return Buffer.from(lottieJson);
  if (kind === 'pdf') return Buffer.from('%PDF-1.4\n%%EOF');
  if (kind === 'exe') return Buffer.from('MZ\x90\x00');
  return Buffer.from('note');
};

/** Tạo file upload: `kind` quyết định nội dung, `size` (byte) đệm thêm cho đủ dung lượng, `name` là tên hiển thị. */
export const buildUploadFile = ({ name, kind, size, mimeKind }) => {
  let buffer = bodyFor(kind);
  if (size === 0) buffer = Buffer.alloc(0);
  else if (size && size > buffer.length) {
    if (kind === 'svg') {
      const pad = repeatChar(size - svgHead.length - svgTail.length, ' ');
      buffer = Buffer.from(`${svgHead}${pad}${svgTail}`);
    } else {
      buffer = Buffer.concat([buffer, Buffer.alloc(size - buffer.length)]);
    }
  }
  return { name, mimeType: mimeByExt[mimeKind ?? kind] ?? mimeByExt.txt, buffer };
};

export const assetNames = {
  png: 'sample_500kb.png', jpg: 'icon.jpg', jpeg: 'icon.jpeg', svg: 'valid_svg_5mb.svg', webp: 'icon.webp',
  upperPng: 'ICON.PNG', japanese: 'アイコン.png', gif: 'anim.gif', lottie: 'anim.json', lottieExt: 'anim.lottie',
  pdf: 'invalid_file_pdf.pdf', txt: 'note.txt', fakePng: 'fake.png', gifInvalid: 'invalid_file_gif.gif',
  jpg12mb: 'invalid_jpg_12mb.jpg', webpContent: 'valid_webp_9mb.webp', second: 'icon_b.png', changeWebp: 'content_b.webp',
};
const KB = 1024;
const MB = 1024 * KB;
export const files = {
  png: () => buildUploadFile({ name: assetNames.png, kind: 'png', size: 500 * KB }),
  pngSecond: () => buildUploadFile({ name: assetNames.second, kind: 'png', size: 100 * KB }),
  svg: () => buildUploadFile({ name: assetNames.svg, kind: 'svg', size: 5 * MB }),
  gif: () => buildUploadFile({ name: assetNames.gif, kind: 'gif', size: 200 * KB }),
  lottie: () => buildUploadFile({ name: assetNames.lottie, kind: 'json' }),
  pdf: () => buildUploadFile({ name: assetNames.pdf, kind: 'pdf' }),
  webp: () => buildUploadFile({ name: assetNames.changeWebp, kind: 'webp', size: 100 * KB }),
};

/** Ma trận file ICON (AF200-92..107). outcome: 'ok' | 'format' | 'size' | 'rejected' (FE/BE chặn, thông điệp theo Q&A). */
export const iconFileMatrix = [
  { id: 'AF200-92', title: 'định dạng hợp lệ .png', file: files.png, outcome: 'ok' },
  { id: 'AF200-93', title: 'định dạng hợp lệ .jpg', file: () => buildUploadFile({ name: assetNames.jpg, kind: 'jpg', size: 200 * KB }), outcome: 'ok' },
  { id: 'AF200-94', title: 'định dạng hợp lệ .jpeg', file: () => buildUploadFile({ name: assetNames.jpeg, kind: 'jpg', size: 200 * KB }), outcome: 'ok' },
  { id: 'AF200-95', title: 'định dạng hợp lệ .svg', file: files.svg, outcome: 'ok' },
  { id: 'AF200-96', title: 'định dạng hợp lệ .webp', file: () => buildUploadFile({ name: assetNames.webp, kind: 'webp', size: 200 * KB }), outcome: 'ok' },
  { id: 'AF200-97', title: 'đuôi viết hoa .PNG', file: () => buildUploadFile({ name: assetNames.upperPng, kind: 'png', size: 100 * KB }), outcome: 'ok' },
  { id: 'AF200-98', title: 'sai định dạng .gif', file: () => buildUploadFile({ name: assetNames.gifInvalid, kind: 'gif', size: 100 * KB }), outcome: 'format' },
  { id: 'AF200-99', title: 'sai định dạng .pdf', file: files.pdf, outcome: 'format' },
  { id: 'AF200-100', title: 'sai định dạng .txt', file: () => buildUploadFile({ name: assetNames.txt, kind: 'txt' }), outcome: 'format' },
  { id: 'AF200-101', title: 'giả đuôi .exe đổi thành .png', file: () => buildUploadFile({ name: assetNames.fakePng, kind: 'exe', mimeKind: 'png' }), outcome: 'rejected' },
  { id: 'AF200-102', title: 'file đúng 5MB', file: () => buildUploadFile({ name: assetNames.png, kind: 'png', size: limits.fileMaxBytes }), outcome: 'ok' },
  { id: 'AF200-103', title: 'file 5MB + 1 byte', file: () => buildUploadFile({ name: assetNames.png, kind: 'png', size: limits.fileMaxBytes + 1 }), outcome: 'size' },
  { id: 'AF200-104', title: 'file lớn 12MB', file: () => buildUploadFile({ name: assetNames.jpg12mb, kind: 'jpg', size: 12 * MB }), outcome: 'size' },
  { id: 'AF200-105', title: 'file 0 byte', file: () => buildUploadFile({ name: assetNames.png, kind: 'png', size: 0 }), outcome: 'rejected' },
  { id: 'AF200-106', title: 'file ảnh hỏng', file: () => buildUploadFile({ name: assetNames.png, kind: 'txt', mimeKind: 'png' }), outcome: 'rejected' },
  { id: 'AF200-107', title: 'tên file tiếng Nhật', file: () => buildUploadFile({ name: assetNames.japanese, kind: 'png', size: 100 * KB }), outcome: 'ok' },
];

/** Ma trận file CONTENT (AF200-126..138). outcome: 'ok' | 'format' | 'size' | 'either' (chặn hoặc chấp nhận - ghi nhận hành vi thực tế). */
export const contentFileMatrix = [
  { id: 'AF200-126', title: 'định dạng hợp lệ .png', file: files.png, outcome: 'ok' },
  { id: 'AF200-127', title: 'định dạng hợp lệ .gif', file: files.gif, outcome: 'ok' },
  { id: 'AF200-128', title: 'định dạng hợp lệ Lottie .json', file: files.lottie, outcome: 'ok' },
  { id: 'AF200-129', title: 'file Lottie .lottie', file: () => buildUploadFile({ name: assetNames.lottieExt, kind: 'lottie' }), outcome: 'either' },
  { id: 'AF200-130', title: 'file .json không phải Lottie', file: () => buildUploadFile({ name: assetNames.lottie, kind: 'txt', mimeKind: 'json' }), outcome: 'either' },
  { id: 'AF200-131', title: 'sai định dạng .webp', file: () => buildUploadFile({ name: assetNames.webpContent, kind: 'webp', size: 200 * KB }), outcome: 'format' },
  { id: 'AF200-132', title: 'sai định dạng .jpg', file: () => buildUploadFile({ name: assetNames.jpg, kind: 'jpg', size: 100 * KB }), outcome: 'format' },
  { id: 'AF200-133', title: 'sai định dạng .svg', file: files.svg, outcome: 'format' },
  { id: 'AF200-134', title: 'sai định dạng .pdf', file: files.pdf, outcome: 'format' },
  { id: 'AF200-135', title: 'file đúng 5MB', file: () => buildUploadFile({ name: assetNames.png, kind: 'png', size: limits.fileMaxBytes }), outcome: 'ok' },
  { id: 'AF200-136', title: 'file 5MB + 1 byte', file: () => buildUploadFile({ name: assetNames.png, kind: 'png', size: limits.fileMaxBytes + 1 }), outcome: 'size' },
  { id: 'AF200-137', title: 'file .gif lớn hơn 5MB', file: () => buildUploadFile({ name: assetNames.gif, kind: 'gif', size: 10 * MB }), outcome: 'size' },
  { id: 'AF200-138', title: 'file 0 byte', file: () => buildUploadFile({ name: assetNames.png, kind: 'png', size: 0 }), outcome: 'either' },
];

/** Ma trận tên gift (AF200-67..81). mode: 'input' (chỉ nhập) | 'create' (tạo thành công) | 'error' (hiển thị lỗi). */
export const nameCases = [
  { id: 'AF200-67', title: 'nhập chữ tiếng Nhật', mode: 'input', value: () => textSamples.japanese },
  { id: 'AF200-68', title: 'nhập chữ và số bán độ rộng', mode: 'input', value: () => textSamples.alnum },
  { id: 'AF200-69', title: 'nhập ký tự đặc biệt', mode: 'create', value: () => textSamples.special, stored: (v) => v },
  { id: 'AF200-70', title: 'nhập emoji', mode: 'create', value: () => textSamples.emoji, stored: (v) => v },
  { id: 'AF200-71', title: 'space đầu chuỗi (trim)', mode: 'create', value: () => `  ${uniqueGiftName(6)}`, stored: (v) => v.trim() },
  { id: 'AF200-72', title: 'space cuối chuỗi (trim)', mode: 'create', value: () => `${uniqueGiftName(6)}  `, stored: (v) => v.trim() },
  { id: 'AF200-73', title: 'chỉ có space bán độ rộng', mode: 'error', value: () => textSamples.spacesHalf, message: () => messages.required(labels.name) },
  { id: 'AF200-74', title: 'chỉ có space 全角', mode: 'error', value: () => textSamples.spacesFull, message: () => messages.required(labels.name) },
  { id: 'AF200-76', title: 'biên 1 ký tự', mode: 'create', value: () => textSamples.oneChar, stored: (v) => v },
  { id: 'AF200-77', title: 'biên 10 ký tự', mode: 'create', value: () => uniqueGiftName(limits.nameMax), stored: (v) => v },
  { id: 'AF200-78', title: 'biên 11 ký tự', mode: 'error', value: () => uniqueGiftName(limits.nameMax + 1), message: () => messages.tooLong(labels.name, limits.nameMax) },
  { id: 'AF200-79', title: 'biên 10 ký tự 全角', mode: 'create', value: () => textSamples.zenkaku10, stored: (v) => v },
  { id: 'AF200-80', title: 'biên 11 ký tự 全角', mode: 'error', value: () => textSamples.zenkaku11, message: () => messages.tooLong(labels.name, limits.nameMax) },
  { id: 'AF200-81', title: 'paste chuỗi 11 ký tự', mode: 'error', paste: true, value: () => uniqueGiftName(limits.nameMax + 1), message: () => messages.tooLong(labels.name, limits.nameMax) },
];

/** Ma trận nhập liệu ô 並び順 (AF200-165..172): value gõ vào -> điều kiện hợp lệ của giá trị hiển thị. */
export const sortOrderInputCases = [
  { id: 'AF200-165', title: 'nhập số', value: '15', accept: (v) => v === '15' },
  { id: 'AF200-166', title: 'nhập chữ', value: 'abc', accept: (v) => v === '' },
  { id: 'AF200-167', title: 'nhập ký tự đặc biệt', value: '!@#', accept: (v) => v === '' },
  { id: 'AF200-168', title: 'nhập dấu âm', value: '-5', accept: (v) => v === '5' },
  { id: 'AF200-169', title: 'nhập dấu thập phân', value: '1.5', accept: (v) => v === '15' },
  { id: 'AF200-170', title: 'nhập số 全角', value: '１２', accept: (v) => v === '' || v === '12' },
  { id: 'AF200-171', title: 'paste chuỗi lẫn chữ', value: '1a2b', paste: true, accept: (v) => v === '12' || v === '' },
  { id: 'AF200-172', title: 'space giữa', value: '1 2', accept: (v) => v === '12' },
];

/** Ma trận tạo gift theo giá trị 並び順 (AF200-173..176). */
export const sortOrderCreateCases = [
  { id: 'AF200-173', title: 'giá trị 0', value: '0', stored: 0 },
  { id: 'AF200-174', title: 'giá trị 1', value: '1', stored: 1 },
  { id: 'AF200-175', title: 'số 0 ở đầu (007)', value: '007', stored: 7 },
  { id: 'AF200-176', title: 'giá trị int32 lớn nhất', value: String(limits.int32Max), stored: limits.int32Max },
];

/** Ma trận nhập liệu ô ギフト値段 (type 通常演出) (AF200-184..195, 201). */
export const priceInputCases = [
  { id: 'AF200-184', title: 'nhập số', value: '1000', accept: (v) => v === '1,000' },
  { id: 'AF200-185', title: 'auto format 4 chữ số', value: '10000', accept: (v) => v === '10,000' },
  { id: 'AF200-186', title: 'auto format 6 chữ số', value: '123456', accept: (v) => v === '123,456' },
  { id: 'AF200-187', title: 'auto format 7 chữ số', value: '1234567', accept: (v) => v === '1,234,567' },
  { id: 'AF200-189', title: 'nhập chữ', value: 'abc', accept: (v) => v === '' },
  { id: 'AF200-190', title: 'nhập dấu âm', value: '-100', accept: (v) => v === '100' },
  { id: 'AF200-191', title: 'nhập số thập phân', value: '10.5', accept: (v) => /^[\d,]*$/.test(v) && !v.includes('.') },
  { id: 'AF200-192', title: 'nhập ký tự đặc biệt', value: '!@#', accept: (v) => v === '' },
  { id: 'AF200-193', title: 'paste chuỗi có dấu phẩy', value: '10,000', paste: true, accept: (v) => v === '10,000' },
  { id: 'AF200-194', title: 'paste số 全角', value: '１０００', paste: true, accept: (v) => v === '1,000' || v === '' },
  { id: 'AF200-195', title: 'số 0 ở đầu', value: '007', accept: (v) => v === '7' },
];

/** Ma trận tạo gift theo giá (AF200-197, 198) và giá lỗi (196, 199). */
export const priceSubmitCases = [
  { id: 'AF200-196', title: 'giá 0', value: '0', outcome: 'error', message: () => messages.minValue },
  { id: 'AF200-197', title: 'giá nhỏ nhất 1', value: '1', outcome: 'created', stored: 1 },
  { id: 'AF200-198', title: 'giá lớn nhất 100,000,000', value: String(limits.priceMax), outcome: 'created', stored: limits.priceMax },
  { id: 'AF200-199', title: 'giá vượt max 100,000,001', value: String(limits.priceMax + 1), outcome: 'error', message: () => messages.priceTooHigh },
];

/** Ma trận popover thêm category (AF200-230..239). */
export const categoryPopoverCases = [
  { id: 'AF200-230', title: 'tên hợp lệ 10 ký tự', mode: 'created', value: () => uniqueCategoryName(10) },
  { id: 'AF200-231', title: 'biên 1 ký tự', mode: 'created', value: () => randomLetter() },
  { id: 'AF200-232', title: 'biên 20 ký tự', mode: 'created', value: () => uniqueCategoryName(limits.categoryMax) },
  { id: 'AF200-233', title: 'biên 21 ký tự', mode: 'error', value: () => uniqueCategoryName(limits.categoryMax + 1), message: () => messages.tooLong(labels.categoryName, limits.categoryMax) },
  { id: 'AF200-234', title: 'bỏ trống', mode: 'error', value: () => '', message: () => messages.required(labels.categoryName) },
  { id: 'AF200-235', title: 'chỉ có space', mode: 'error', value: () => textSamples.spacesHalf, message: () => messages.required(labels.categoryName) },
  { id: 'AF200-236', title: 'space đầu và cuối (trim)', mode: 'created', value: () => `  ${uniqueCategoryName(8)}  `, stored: (v) => v.trim() },
  { id: 'AF200-238', title: 'nhập HTML', mode: 'created', value: () => `<b>${uniqueCategoryName(6)}</b>`, stored: (v) => v },
  { id: 'AF200-239', title: 'nhập emoji', mode: 'created', value: () => `🎁${uniqueCategoryName(6)}`, stored: (v) => v },
];

/** Dựng dữ liệu form hợp lệ cho một lần đăng ký gift (Data Factory). */
export const buildGiftForm = (overrides = {}) => {
  const type = overrides.type ?? 'normal';
  const rule = animationTypes[type];
  return {
    type,
    name: uniqueGiftName(),
    sortOrder: String(limits.sampleSortOrder),
    price: rule.prices ? rule.prices[0] : 1000,
    icon: files.png(),
    content: type === 'normal' ? files.png() : null,
    status: 'public',
    categoryName: null,
    ...overrides,
  };
};

/** Mốc thời gian lúc import dùng để so sánh tương đối (không gán cứng ngày). */
export const startedAt = Date.now();

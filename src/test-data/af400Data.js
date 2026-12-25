// UI test data cho AF400 (Admin - Gift Category Manage / カテゴリ一覧).
// Selector, label, message, ma trận nhập liệu tập trung tại đây (Rule 05 - 2.3, Guardrail 9).
// Tên biến môi trường MỚI (người tích hợp thêm vào .env.example) được khai báo trong `af400Env` bên dưới.
import { env } from '../config/env.js';
import { charsets, injectionPayloads } from './commonData.js';
import { shortId, swapCase } from '../utils/helpers.js';

const read = (key, fallback = '') => (process.env[key] ?? fallback).trim();

/** Biến môi trường riêng của AF400 (xem automation/AF400_readme.md mục 6). */
export const af400Env = {
  // Prefix API Admin (vd /api/v1/). Mặc định suy ra từ API_LOGIN_PATH (bỏ đoạn auth/login/).
  apiPrefix: read('AF400_API_PREFIX') || env.apiLoginPath.replace(/auth\/login\/?$/, ''),
  // [Pending Live Verification] URL màn AF400 chưa có trong spec (Q1)
  uiPath: read('AF400_UI_PATH', '/gifts/categories'),
  homePath: read('AF400_HOME_PATH', '/'),
  // Màn liên quan (để trống => các ca liên màn tự skip)
  af100Path: read('AF100_UI_PATH'),
  af200Path: read('AF200_UI_PATH'),
  af300Path: read('AF300_UI_PATH'), // đường dẫn màn sửa gift (đã có gift id thật) của AF300
  // Category thật đã gắn gift (FX-G): dùng cho các ca chỉ đọc / đổi tên có rollback. Không bao giờ bị xóa.
  giftCategoryId: read('AF400_GIFT_CATEGORY_ID'),
  giftCategoryGiftCount: Number(read('AF400_GIFT_CATEGORY_GIFT_COUNT', '0')),
  // Tài khoản role 監視員 (login API admin cùng endpoint với AA000)
  viewerEmail: read('AF400_VIEWER_EMAIL'),
  viewerPassword: process.env.AF400_VIEWER_PASSWORD ?? '',
  // Tài khoản Agency (login API Agency + trang đăng nhập UI Agency)
  agencyEmail: read('AF400_AGENCY_EMAIL'),
  agencyPassword: process.env.AF400_AGENCY_PASSWORD ?? '',
  agencyLoginPath: read('AF400_AGENCY_LOGIN_PATH'),
  agencySignInPath: read('AF400_AGENCY_SIGNIN_PATH', '/sign-in/agency'),
  // Đối soát DB (chỉ SELECT). Tên bảng lấy từ SQL trong testcase.
  dbCategoryTable: read('AF400_DB_CATEGORY_TABLE', 'gift_category'),
  dbGiftTable: read('AF400_DB_GIFT_TABLE', 'gift'),
};

export const hasAf400DbConfig = () => Boolean(env.db.host && env.db.port && env.db.database && env.db.user);
export const hasViewerAccount = () => Boolean(af400Env.viewerEmail && af400Env.viewerPassword);
export const hasAgencyAccount = () => Boolean(af400Env.agencyEmail && af400Env.agencyPassword && af400Env.agencyLoginPath);
export const hasGiftCategory = () => Boolean(af400Env.giftCategoryId && af400Env.giftCategoryGiftCount > 0);

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const apiRoot = `${af400Env.apiPrefix.replace(/\/?$/, '/')}gift/category/`;

/** Quy tắc tên category (Spec [4]/[11]: tối đa 20 ký tự, tính theo ký tự chứ không theo byte). */
export const nameRules = { maxLength: 20, overMax: 21, pasteLength: 25, spaceCount: 3 };

export const messages = {
  CMMSG1: '予期しないサーバーエラーが発生しました。',
  CMMSG2: 'サービスは一時的に利用できません。しばらくしてから再試行してください。',
  CMMSG3: 'リクエストされたリソースが見つかりません。',
  CMMSG4: '認証されていないアクセスです。再度ログインしてください。',
  CMMSG5: 'この操作を行う権限がありません。',
  CMMSG8: 'ネットワークエラー。接続を確認してください。',
  CMMSG10: 'セッションの有効期限が切れました。再度ログインしてください。',
  CMMSG12: '正常に作成されました。',
  CMMSG13: '正常に更新されました。',
  CMMSG14: '正常に削除されました。',
  CMMSG20: '作成に失敗しました。',
  CMMSG21: '更新に失敗しました。',
  CMMSG22: '削除に失敗しました。',
  CMMSG27: '読み込み中、しばらくお待ちください...',
  CMMSG28: '本当に進みますか？',
  CMMSG29: 'カテゴリ名は空欄にできません。',
  CMMSG49: 'カテゴリ名は文字数が多すぎます。20文字以内で入力してください。',
  CMMSG57: 'カテゴリ名は既に存在しています。',
};

export const af400Data = {
  routes: {
    screen: af400Env.uiPath,
    home: af400Env.homePath,
    signInPattern: /\/sign-in/,
    // Pattern request API (không phụ thuộc host API)
    listApi: new RegExp(`${escapeRegex(apiRoot)}(\\?.*)?$`),
    itemApi: new RegExp(`${escapeRegex(apiRoot)}\\d+(\\?.*)?$`),
    sortApi: new RegExp(`${escapeRegex(apiRoot)}sort-order/\\d+`),
    anyCategoryApi: new RegExp(escapeRegex(apiRoot)),
    imageResource: /\.(png|jpe?g|webp|gif|svg|mp4)$/,
    // [Pending Live Verification] đường dẫn màn Home Admin (CMR35) sau khi click breadcrumb ホーム
    homePattern: /\/(home|dashboard)?\/?$/,
  },

  labels: {
    sidebarParent: '商品管理',
    sidebarGroup: 'ギフト管理',
    sidebarItem: 'ギフトカテゴリ管理',
    screenTitle: 'カテゴリ一覧',
    tabTitle: '商品管理｜ギフトカテゴリ管理',
    breadcrumbHome: 'ホーム',
    breadcrumbCurrent: 'ギフトカテゴリ管理',
    breadcrumbText: 'ホーム＞ギフトカテゴリ管理',
    columnName: 'カテゴリ名',
    newButton: '新規登録',
    addModalTitle: 'カテゴリを追加します',
    editModalTitle: 'カテゴリを編集します',
    addButton: '追加',
    saveButton: '保存',
    searchButton: '検索',
    clearButton: 'クリア',
    uncategorized: '未設定',
    giftCategoryField: 'ギフトカテゴリ',
    // [Pending Live Verification] nhãn nút popup xóa (Spec không ghi, Q20)
    cancelButton: 'キャンセル',
    deleteConfirmButton: '削除',
    closeButton: 'Close',
  },

  // [Pending Live Verification] toàn bộ selector suy luận từ spec, cần đối chiếu DOM thực tế trên Dev-Admin
  selectors: {
    activeMenuItem: '[aria-current="page"], [data-active="true"], [data-state="active"], .active',
    breadcrumb: 'nav[aria-label="breadcrumb" i], [aria-label="Breadcrumb"], .breadcrumb',
    breadcrumbItem: 'a, li, span',
    searchInput: 'input[type="search"], input[name="q"], input[name="keyword"], input[placeholder*="検索"]',
    row: '[data-testid="category-row"], [data-category-id], table tbody tr',
    cell: ':scope > *',
    dragHandle: '[data-testid="drag-handle"], [aria-roledescription="sortable"], [aria-label*="drag" i], [aria-label*="ドラッグ"]',
    deleteIcon: '[data-testid="delete-category"], button[aria-label*="delete" i], button[aria-label*="削除"]',
    modal: '[role="dialog"]',
    modalTitle: 'h1, h2, [data-slot="dialog-title"], [id*="title"]',
    modalInput: 'input[type="text"], input:not([type])',
    modalClose: 'button[aria-label*="close" i], button[aria-label*="閉じる"], [data-slot="dialog-close"]',
    backdrop: '[data-slot="dialog-overlay"], [data-radix-overlay], [data-state="open"].fixed.inset-0, .modal-backdrop',
    fieldError: '[role="alert"], .text-destructive, [id$="-message"], .error, .invalid-feedback, [class*="error"]',
    toast: '[data-sonner-toast], [role="status"], .Toastify__toast, [class*="toast"]',
    spinner: '[data-testid="loading"], [role="progressbar"], [aria-busy="true"], .animate-spin',
    scrollContainer: '[data-testid="category-list"], main',
    pulldownOption: '[role="option"]',
    categoryCell: '[data-testid="category-cell"], td',
    boldTag: 'b',
  },

  // Ánh xạ vị trí cột (CẤM magic index). Dòng category: icon 6 dots [6], tên [7], số gift [8], icon xóa [9]
  columns: { handle: 0, name: 1, giftCount: 2, delete: 3 },

  // Hành vi kéo thả (mouse steps) và infinite scroll
  drag: { steps: 14, beforeRatio: 0.25, afterRatio: 0.75, settleMs: 300 },
  pagination: { pageSize: 20, minForNextPage: 21 },
  // Độ trễ giả lập cho ca loading (ms) và thời gian toast tự ẩn
  delays: { slowApi: 3000, toastHide: 6000 },
  // Thời gian chờ tối đa cho các thao tác riêng của AF400
  timeouts: { toast: 8000, list: 15000, modal: 5000 },

  httpStatus: { serviceUnavailable: 503 },
  styles: { alignRight: 'right', alignLeft: 'left', pointer: 'pointer', ellipsis: 'ellipsis' },
  maxTabPresses: 40,
  // Số category tối thiểu để kiểm tra infinite scroll (20 bản ghi/trang + 1)
  seedForPaging: 21,
  // Tham số query của trang kế tiếp (infinite scroll)
  nextPageParam: { name: 'page', value: '2' },

  // Payload lỗi do BE trả (CMR06: FE hiển thị message của BE)
  customBackendError: () => ({ detail: [{ loc: ['body', 'name'], msg: `BE${shortId(6)}`, type: 'value_error' }] }),
};

// ---------------------------------------------------------------------------
// Data factory: tên category sinh động (<= 20 ký tự), không trùng giữa các lần chạy (Guardrail 9)
// ---------------------------------------------------------------------------
const HIRAGANA = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん';
const EMOJI_BASE = 0x1f600;
const EMOJI_COUNT = 70;
const pickOne = (chars) => {
  const list = [...chars];
  return list[Math.floor(Math.random() * list.length)];
};
const repeatPick = (length, chars) => Array.from({ length }, () => pickOne(chars)).join('');
const emojiPool = Array.from({ length: EMOJI_COUNT }, (_, i) => String.fromCodePoint(EMOJI_BASE + i)).join('');
const stamp = () => Date.now().toString(36).slice(-5);

/** Chuyển ký tự ASCII hiển thị được sang full-width (ca "khác half/full-width"). */
export const toFullWidth = (text) =>
  [...text].map((c) => (c >= '!' && c <= '~' ? String.fromCharCode(c.charCodeAt(0) + 0xfee0) : c)).join('');

/** Tiền tố nhận diện MỌI dữ liệu do bộ test AF400 tự tạo (vòng đời khép kín: tạo -> tìm -> sửa -> xóa; sweeper chỉ xóa tên bắt đầu bằng tiền tố này). */
export const LIFECYCLE_PREFIX = 'QA_';
/** Tên gift tự tạo (AF100/AF200 giới hạn 10 ký tự): `QA_F4` + token duy nhất; sweeper gift chỉ xóa đúng tiền tố này. */
export const GIFT_LIFECYCLE_PREFIX = `${LIFECYCLE_PREFIX}F4`;
export const GIFT_NAME_MAX = 10;

/** Tên duy nhất `QA_<time><rand>` (11 ký tự) + hậu tố ngắn  (<= 20 ký tự với hậu tố <= 9 ký tự). */
export const lifecycleName = (suffix = '') => `${LIFECYCLE_PREFIX}${stamp()}${shortId(3)}${suffix}`;
/** Tên gift duy nhất <= 10 ký tự, tiền tố `QA_F4`. */
export const lifecycleGiftName = () => `${GIFT_LIFECYCLE_PREFIX}${shortId(GIFT_NAME_MAX - GIFT_LIFECYCLE_PREFIX.length)}`;
/** Chỉ tên bắt đầu đúng tiền tố mới được phép xóa (sweeper / cleanup theo tên). */
export const isLifecycleName = (name) => typeof name === 'string' && name.startsWith(LIFECYCLE_PREFIX);

export const factories = {
  /** Tên cơ bản `QA_<time><rand>` (11 ký tự), nối thêm hậu tố ngắn nếu cần. */
  base: (suffix = '') => lifecycleName(suffix),
  halfWidth: (length) => `${LIFECYCLE_PREFIX}${Date.now().toString(36)}${shortId(24)}`.slice(0, length),
  fullWidth: (length) => repeatPick(length, HIRAGANA),
  emoji: (length) => repeatPick(length, emojiPool),
  /** Chuỗi paste 25 ký tự (vượt giới hạn). */
  paste: () => factories.halfWidth(nameRules.pasteLength),
  oneChar: () => pickOne('亜唖娃阿哀愛挨姶逢葵茜穐悪握渥旭葦芦鯵梓圧斡扱宛姐虻飴絢綾鮎或粟袷安庵按暗案闇鞍杏'),
  spaces: (count = nameRules.spaceCount) => ' '.repeat(count),
  fullWidthSpaces: (count = nameRules.spaceCount) => '　'.repeat(count),
  special: () => `${charsets.special}${shortId(4)}`,
  html: () => `<b>${shortId(4)}</b>`,
  sql: () => `${injectionPayloads.sqlOrTrue}${shortId(4)}`,
  japaneseVietnamese: () => `ギフト Quà ${shortId(3)}`,
  withMiddleSpace: () => `${LIFECYCLE_PREFIX}${shortId(4)} ${shortId(4)}`,
  withNewline: () => `a\nb${shortId(4)}`,
  /** Số ngẫu nhiên 6 chữ số (tên chỉ gồm số). */
  digits: () => `${Date.now()}`.slice(-6),
  swapCase,
  toFullWidth,
};

/**
 * Ma trận validate tên (cùng 1 bộ ca cho modal Thêm và modal Sửa).
 * outcome: success | tooLong | empty | duplicate | noServerError
 * `make(ctx)` nhận { existing } = tên category khác đã tồn tại (dùng cho ca trùng tên).
 * `shown(value)` = tên mong đợi hiển thị trong danh sách (mặc định = value).
 */
export const nameValidationCases = [
  { createId: 'AF400-94', editId: 'AF400-144', title: '1 ký tự', outcome: 'success', make: () => factories.oneChar() },
  { createId: 'AF400-95', editId: 'AF400-145', title: '20 ký tự half-width', outcome: 'success', make: () => factories.halfWidth(nameRules.maxLength) },
  { createId: 'AF400-96', editId: 'AF400-146', title: '21 ký tự half-width', outcome: 'tooLong', make: () => factories.halfWidth(nameRules.overMax) },
  { createId: 'AF400-97', editId: 'AF400-147', title: '20 ký tự full-width', outcome: 'success', make: () => factories.fullWidth(nameRules.maxLength) },
  { createId: 'AF400-98', editId: 'AF400-148', title: '21 ký tự full-width', outcome: 'tooLong', make: () => factories.fullWidth(nameRules.overMax) },
  { createId: 'AF400-99', editId: 'AF400-149', title: '20 emoji', outcome: 'success', make: () => factories.emoji(nameRules.maxLength) },
  { createId: 'AF400-100', editId: 'AF400-150', title: '21 emoji', outcome: 'tooLong', make: () => factories.emoji(nameRules.overMax) },
  { createId: 'AF400-101', editId: 'AF400-151', title: 'để trống', outcome: 'empty', make: () => '' },
  { createId: 'AF400-102', editId: 'AF400-152', title: 'chỉ khoảng trắng half-width', outcome: 'empty', make: () => factories.spaces() },
  { createId: 'AF400-103', editId: 'AF400-153', title: 'chỉ khoảng trắng full-width', outcome: 'empty', make: () => factories.fullWidthSpaces() },
  { createId: 'AF400-104', editId: 'AF400-154', title: 'trim khoảng trắng đầu/cuối', outcome: 'success', make: () => `  ${factories.base()}  `, shown: (value) => value.trim() },
  { createId: 'AF400-105', editId: 'AF400-155', title: 'giữ khoảng trắng ở giữa', outcome: 'success', make: () => factories.withMiddleSpace() },
  { createId: 'AF400-106', editId: 'AF400-156', title: 'ký tự đặc biệt', outcome: 'success', make: () => factories.special() },
  { createId: 'AF400-107', editId: 'AF400-157', title: 'chuỗi HTML (hiển thị dạng text)', outcome: 'success', make: () => factories.html(), asText: true },
  { createId: 'AF400-108', editId: 'AF400-158', title: 'chuỗi SQL', outcome: 'success', make: () => factories.sql() },
  { createId: 'AF400-109', editId: 'AF400-159', title: 'tiếng Nhật và tiếng Việt', outcome: 'success', make: () => factories.japaneseVietnamese() },
  { createId: 'AF400-110', editId: 'AF400-160', title: 'paste 25 ký tự', outcome: 'tooLong', make: () => factories.paste() },
  { createId: 'AF400-111', editId: 'AF400-161', title: 'paste chuỗi có xuống dòng', outcome: 'noServerError', make: () => factories.withNewline() },
  { createId: 'AF400-112', editId: 'AF400-162', title: 'trùng tên category đã có', outcome: 'duplicate', make: ({ existing }) => existing },
  { createId: 'AF400-113', editId: 'AF400-163', title: 'trùng tên khác hoa/thường (phân biệt hoa/thường)', outcome: 'success', make: ({ existing }) => factories.swapCase(existing) },
  { createId: 'AF400-114', editId: 'AF400-164', title: 'trùng tên sau khi trim', outcome: 'duplicate', make: ({ existing }) => ` ${existing} ` },
  { createId: 'AF400-115', editId: 'AF400-165', title: 'trùng tên khác half/full-width', outcome: 'success', make: ({ existing }) => factories.toFullWidth(existing) },
];

/** Lỗi khi tải danh sách (AF400-219..221, 223): giả lập response / mạng -> toast tương ứng. */
export const listErrorCases = [
  { id: 'AF400-219', title: 'lỗi 500 -> CMMSG1, không hiển thị trạng thái rỗng', status: 500, message: messages.CMMSG1 },
  { id: 'AF400-220', title: 'lỗi 503 -> CMMSG2', status: 503, message: messages.CMMSG2 },
];

/** Lỗi khi ghi dữ liệu (thêm / sửa / xóa / kéo thả): status giả lập -> toast mong đợi. */
export const writeErrorCases = {
  create500: { id: 'AF400-122', status: 500, message: messages.CMMSG20 },
  edit500: { id: 'AF400-176', status: 500, message: messages.CMMSG21 },
  delete500: { id: 'AF400-197', status: 500, message: messages.CMMSG22 },
  sort500: { id: 'AF400-58', status: 500, message: messages.CMMSG21 },
};

/** Ca xung đột "category đã bị xóa ở tab khác" (404 -> CMMSG3). */
export const staleCases = {
  sort: { id: 'AF400-59' },
  edit: { id: 'AF400-178' },
  delete: { id: 'AF400-199' },
};

/** Ma trận kiểm tra đóng modal mà không lưu (nút ✕ / Esc / backdrop). */
export const dismissActions = {
  closeButton: 'click nút ✕',
  escape: 'nhấn Esc',
  backdrop: 'click vùng nền mờ',
};

// UI test data cho AF100 (Admin - Gift Manage - Gift List). Selector, label, message, ma trận ca kiểm thử tập trung tại đây (Rule 05 - 2.3, Guardrail 9).
// Traceability: testcase_ui/AF100_testcase.md. Mọi selector đánh dấu [Pending Live Verification] cần đối chiếu DOM thực tế trên Dev-Admin.
import { env } from '../config/env.js';
import { charsets, injectionPayloads } from './commonData.js';
import { repeatChar, shortId } from '../utils/helpers.js';

const read = (key, fallback = '') => (process.env[key] ?? fallback).trim();

// ---------------------------------------------------------------------------
// Biến môi trường RIÊNG của AF100 (xem automation/AF100_readme.md để bổ sung vào .env.example)
// ---------------------------------------------------------------------------
export const af100Env = {
  listPath: read('AF100_LIST_PATH', '/gifts'), // đường dẫn FE màn AF100
  apiPrefix: read('AF100_API_PREFIX'), // mặc định suy ra từ API_LOGIN_PATH (bỏ /auth/login/)
  iconKey: read('AF100_GIFT_ICON_KEY'), // key icon đã upload sẵn (kết quả presigned upload) để tạo gift test
  agencyLoginPath: read('AF100_AGENCY_LOGIN_PATH'), // mặc định: <apiPrefix>/agency/auth/login/
  agencyEmail: read('AF100_AGENCY_EMAIL'),
  agencyPassword: process.env.AF100_AGENCY_PASSWORD ?? '',
  managerEmail: read('AF100_MANAGER_EMAIL'), // role 管理者
  managerPassword: process.env.AF100_MANAGER_PASSWORD ?? '',
  monitorEmail: read('AF100_MONITOR_EMAIL'), // role 監視員
  monitorPassword: process.env.AF100_MONITOR_PASSWORD ?? '',
  stgToken: read('AF100_STG_TOKEN'), // access token hợp lệ của môi trường STG (ca token chéo môi trường)
  logoutPath: read('AF100_LOGOUT_PATH'), // mặc định: <apiPrefix>/auth/logout/
  dbGiftTable: read('AF100_DB_GIFT_TABLE', 'gift'),
  dbCategoryTable: read('AF100_DB_CATEGORY_TABLE', 'gift_category'),
  dbDeletedAtColumn: read('AF100_DB_DELETED_AT_COLUMN', 'deleted_at'),
};

export const hasAf100Db = () => Boolean(env.db.host && env.db.port && env.db.database && env.db.user);
export const hasAf100Icon = () => Boolean(af100Env.iconKey);

// ---------------------------------------------------------------------------
// Dữ liệu seed (testcase_api/AF100_api.md mục 1.4). Tên cố định, ID thực lấy lúc chạy qua API.
// ---------------------------------------------------------------------------
export const seedPrefix = 'QA_AF100_';
export const seedCategories = {
  A: `${seedPrefix}Cat_A`,
  B: `${seedPrefix}Cat_B`,
  P10: `${seedPrefix}Cat_P10`,
  P11: `${seedPrefix}Cat_P11`,
  Del: `${seedPrefix}Cat_Del`,
};

// animation_type: 1 通常演出, 2 シャッター演出, 3 継続演出 ; category: khoá trong seedCategories hoặc null
export const seedGifts = {
  G1: { name: `${seedPrefix}Heart`, price: 500, animation_type: 1, status: true, category: 'A' },
  G2: { name: `${seedPrefix}Star`, price: 500, animation_type: 1, status: false, category: 'A' },
  G3: { name: `${seedPrefix}Shutter`, price: 5000, animation_type: 2, status: true, category: null },
  G4: { name: `${seedPrefix}Continuous`, price: 3000, animation_type: 3, status: true, category: null },
  G5: { name: `${seedPrefix}ハート`, price: 100000000, animation_type: 1, status: true, category: 'B' },
  G6: { name: `${seedPrefix}MinPrice`, price: 1, animation_type: 1, status: false, category: 'B' },
  G7: { name: `${seedPrefix}50%Off`, price: 777, animation_type: 1, status: true, category: 'A' },
  G8: { name: `${seedPrefix}Red Apple`, price: 888, animation_type: 1, status: true, category: 'B' },
  G9: { name: `${seedPrefix}OrphanCat`, price: 999, animation_type: 1, status: true, category: 'Del' },
  G10: { name: `${seedPrefix}Gold500`, price: 1200, animation_type: 1, status: true, category: 'A' },
};

export const animationLabels = { 1: '通常演出', 2: 'シャッター演出', 3: '継続演出' };
export const statusLabels = { true: '公開', false: '非公開' };

// ---------------------------------------------------------------------------
// Label / placeholder / message
// ---------------------------------------------------------------------------
export const labels = {
  menuParent: '商品管理',
  menuGift: 'ギフト管理',
  menuList: 'ギフト一覧',
  menuRegister: 'ギフト登録',
  breadcrumbHome: 'ホーム',
  tabTitle: '商品管理｜ギフト管理',
  breadcrumbText: 'ホーム＞ギフト管理',
  search: '検索',
  clear: 'クリア',
  register: '新規登録',
  confirmDelete: '削除する', // nút xác nhận trong dialog 削除確認 (xác minh live)
  cancel: 'キャンセル',
  pagePrev: '<<前',
  pageNext: '次>>',
  ellipsis: '…',
  noCategory: '—',
};

export const placeholders = { keyword: 'ギフト名・ギフトID・ギフト値段' };

export const pulldowns = {
  category: { key: 'category', defaultLabel: '全てカテゴリー' },
  status: { key: 'status', defaultLabel: '全てステータス', options: ['全てステータス', statusLabels.true, statusLabels.false] },
  animation: { key: 'animation', defaultLabel: '全て演出種類', options: ['全て演出種類', animationLabels[1], animationLabels[2], animationLabels[3]] },
};

export const messages = {
  empty: '一致する検索結果はありません。', // CMMSG47
  loading: '読み込み中、しばらくお待ちください...', // CMMSG27
  serverError: '予期しないサーバーエラーが発生しました。', // CMMSG1
  serviceUnavailable: 'サービスは一時的に利用できません。しばらくしてから再試行してください。', // CMMSG2
  unauthorized: '認証されていないアクセスです。再度ログインしてください。', // CMMSG4
  forbidden: 'この操作を行う権限がありません。', // CMMSG5
  network: 'ネットワークエラー。接続を確認してください。', // CMMSG8
  deleted: '正常に削除されました。', // CMMSG14
  deleteFailed: '削除に失敗しました。', // CMMSG22
  confirm: '本当に進みますか？', // CMMSG28
};

// ---------------------------------------------------------------------------
// Route / pattern
// ---------------------------------------------------------------------------
export const routes = {
  list: af100Env.listPath,
  signInPattern: /\/sign-in/,
  homePattern: /\/(home|dashboard)?\/?$/, // [Pending Live Verification] Home Admin
  registerPattern: /gift\/(new|create|register|add)/i, // AF200 [Pending Live Verification]
  editPattern: (id) => new RegExp(`gift/(edit/)?${id}`), // AF300 [Pending Live Verification]
};

export const apiPatterns = {
  giftList: /\/gift\/(\?.*)?$/,
  giftCategory: /\/gift\/category\/(\?.*)?$/,
  giftItem: /\/gift\/\d+\/?(\?.*)?$/,
  image: /\.(png|jpe?g|webp|gif|svg)(\?.*)?$/i,
};

export const clickOutside = { x: 2, y: 2 }; // vùng trống ngoài pulldown
export const purchaseColumnFragment = '購入'; // cột tổng lượt mua đã bỏ khỏi màn (mục [12])
export const delays = { slow: 3000, settle: 400 };
export const pageSize = 10;
export const maxPulldownScrollCategories = 15;
export const longTextLengths = { searchLong: 255, giftName: 100 };
export const paginationTail = { jumpPage: 7, minPagesForEllipsis: 8 };
export const dateFormatPattern = /^\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}$/;
export const jstTimezone = 'Asia/Tokyo';
export const foreignTimezone = 'America/New_York';
export const invalidPageUrlQuery = 'page=-1';

// ---------------------------------------------------------------------------
// Selector tập trung (KHÔNG viết raw selector ở nơi khác) — [Pending Live Verification]
// ---------------------------------------------------------------------------
export const selectors = {
  sidebar: 'aside, nav[class*="sidebar"], [data-slot="sidebar"]',
  breadcrumb: 'nav[aria-label*="breadcrumb" i], [class*="breadcrumb"]',
  breadcrumbLink: 'a',
  clearIcon: 'button[aria-label*="clear" i], button[aria-label*="クリア"], [data-testid="search-clear"]',
  pulldownTrigger: '[role="combobox"], button[aria-haspopup="listbox"], select',
  option: '[role="option"], [role="listbox"] li',
  listbox: '[role="listbox"]',
  table: 'table',
  headerCell: 'thead th',
  bodyRow: 'tbody tr',
  bodyCell: 'td',
  sortIcon: 'svg, [class*="sort"]',
  rowImage: 'img',
  toast: '[role="status"], [role="alert"], [data-sonner-toast], .toast, [class*="toast"]',
  dialog: '[role="dialog"], [role="alertdialog"]',
  dialogClose: '[role="dialog"] button[aria-label*="close" i], [role="dialog"] button[aria-label*="閉じる"], [role="dialog"] [data-slot="dialog-close"]',
  iconEdit: 'a[aria-label*="edit" i], button[aria-label*="edit" i], a[aria-label*="編集"], button[aria-label*="編集"], [data-testid="edit"]',
  iconDelete: 'button[aria-label*="delete" i], button[aria-label*="削除"], [data-testid="delete"]',
  pagination: 'nav[aria-label*="pagination" i], [class*="pagination"]',
  paginationItem: 'button, a, li',
  pageJumpInput: '[class*="pagination"] input',
  arrowIcon: 'svg',
  anyChild: '*',
  titled: '[title]',
  formInput: 'input, textarea',
  tooltip: '[role="tooltip"], [data-radix-popper-content-wrapper]',
  selectedOption: '[aria-selected="true"], [data-state="checked"]',
  activeMenuItem: '[aria-current="page"], [data-active="true"], [class*="active"]',
};

// Thứ tự cột (Q17). Không dùng magic index: luôn tra qua map này.
export const columns = { id: 0, name: 1, status: 2, category: 3, price: 4, animation: 5, creator: 6, createdAt: 7, updatedAt: 8, actions: 9 };

// Thứ tự 3 pulldown trên khối search (category, status, 演出種類)
export const pulldownOrder = { category: 0, status: 1, animation: 2 };

export const headerSpecs = [
  { id: 'AF100-121', key: 'id', label: 'ID', align: 'right' },
  { id: 'AF100-122', key: 'name', label: 'ギフト名', align: 'left' },
  { id: 'AF100-123', key: 'status', label: 'ステータス', align: 'center' },
  { id: 'AF100-124', key: 'category', label: 'カテゴリ', align: 'left' },
  { id: 'AF100-125', key: 'price', label: '値段', align: 'right' },
  { id: 'AF100-126', key: 'animation', label: '演出種類', align: 'center' },
  { id: 'AF100-127', key: 'creator', label: '作成者', align: 'left' },
  { id: 'AF100-128', key: 'createdAt', label: '作成日', align: 'center' },
  { id: 'AF100-129', key: 'updatedAt', label: '変更日', align: 'center' },
];
export const alignAccept = { left: ['left', 'start'], right: ['right', 'end'], center: ['center'] };
export const headerOrder = headerSpecs.map((h) => h.label);

// ---------------------------------------------------------------------------
// Factory dữ liệu động (không gán cứng literal)
// ---------------------------------------------------------------------------
export const stamp = () => `${Date.now().toString(36)}${shortId(4)}`;
export const lettersOnly = () => shortId(6).replace(/\d/g, 'x');
// Vòng đời khép kín: mọi bản ghi do test tạo mang tiền tố `QA_` (+ phạm vi `QA_LC_` để không lẫn với seed `QA_AF100_*`).
export const lifecyclePrefix = 'QA_';
export const lifecycleScope = `${lifecyclePrefix}LC_`;
export const lifecycleName = (tag = 'Tmp') => `${lifecycleScope}${tag}_${stamp()}`;
// Tên do chính suite sinh ra (kể cả schema cũ QA_AF100_<Tmp|Del|Api|Put|Cat|New|...>_<stamp>) - dùng cho sweeper, KHÔNG khớp seed G1..G10 / Cat_A,B,P10,P11,Del.
const legacyOwned = new RegExp(`^${seedPrefix}(Tmp|Del|Api|Put|Long|Cat|New|Empty|Scroll\\d+)_[0-9a-z]{8,}`);
export const isLifecycleOwned = (name) => typeof name === 'string'
  && name.startsWith(lifecyclePrefix)
  && (name.startsWith(lifecycleScope) || legacyOwned.test(name));
export const uniqueGiftName = (tag = 'Tmp') => lifecycleName(tag);
export const uniqueCategoryName = (tag = 'Cat') => lifecycleName(tag);
export const longGiftName = () => `${lifecycleScope}Long_${stamp()}_${repeatChar(longTextLengths.giftName - 27, 'x')}`.slice(0, longTextLengths.giftName);
export const nonexistentKeyword = () => `zzzznomatch${Date.now()}`;
export const formatJst = (iso, timeZone = jstTimezone) => {
  const parts = new Intl.DateTimeFormat('ja-JP', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(iso)).reduce((acc, p) => ({ ...acc, [p.type]: p.value }), {});
  return `${parts.year}/${parts.month}/${parts.day} ${parts.hour}:${parts.minute}`;
};
export const formatPrice = (value) => Number(value).toLocaleString('en-US');
export const pageCount = (total) => Math.ceil(total / pageSize);

// ---------------------------------------------------------------------------
// Ma trận Data-Driven (mỗi dòng = 1 test, ID ở đầu tiêu đề)
// result: { names: [seed keys phải xuất hiện], absent: [seed keys không được xuất hiện], empty: true, noError: true }
// ---------------------------------------------------------------------------
export const keywordCases = [
  { id: 'AF100-30', title: 'search partial theo tên', keyword: () => 'AF100_Hea', names: ['G1'] },
  { id: 'AF100-31', title: 'search không phân biệt hoa thường (chữ thường)', keyword: () => seedGifts.G1.name.toLowerCase(), names: ['G1'] },
  { id: 'AF100-32', title: 'search không phân biệt hoa thường (chữ hoa)', keyword: () => seedGifts.G1.name.toUpperCase(), names: ['G1'] },
  { id: 'AF100-33', title: 'search theo tên tiếng Nhật', keyword: () => 'ハート', names: ['G5'] },
  { id: 'AF100-34', title: 'search theo tên có khoảng trắng giữa', keyword: () => 'Red Apple', names: ['G8'] },
  { id: 'AF100-35', title: 'search exact theo ID', keyword: (ctx) => String(ctx.seeds.G1.id), names: ['G1'] },
  { id: 'AF100-37', title: 'search exact theo giá', keyword: () => String(seedGifts.G3.price), names: ['G3'] },
  { id: 'AF100-38', title: 'search giá không khớp partial', keyword: () => '500', names: ['G1', 'G2', 'G10'], absent: ['G3'] },
  { id: 'AF100-39', title: 'search khớp đồng thời name/price (OR)', keyword: () => '500', names: ['G1', 'G2', 'G10'] },
  { id: 'AF100-40', title: 'search theo giá tối đa', keyword: () => String(seedGifts.G5.price), names: ['G5'] },
  { id: 'AF100-41', title: 'search theo giá tối thiểu', keyword: () => String(seedGifts.G6.price), names: ['G6'] },
  { id: 'AF100-42', title: 'search giá có dấu phẩy', keyword: () => formatPrice(seedGifts.G3.price), names: ['G3'] },
  { id: 'AF100-43', title: 'search số có số 0 ở đầu', keyword: () => `0${seedGifts.G1.price}`, names: ['G1', 'G2'], noError: true },
  { id: 'AF100-44', title: 'search số vượt giới hạn', keyword: () => '9'.repeat(20), empty: true },
  { id: 'AF100-45', title: 'search số âm', keyword: () => '-1', noError: true },
  { id: 'AF100-46', title: 'search số thập phân', keyword: () => '1.5', noError: true },
  { id: 'AF100-47', title: 'search có space đầu/cuối', keyword: () => `  ${seedGifts.G1.name}  `, names: ['G1'] },
  { id: 'AF100-49', title: 'search ký tự %', keyword: () => '%', names: ['G7'], onlyContains: '%' },
  { id: 'AF100-50', title: 'search ký tự _ không là wildcard', keyword: () => 'Hea_t', absent: ['G1'] },
  { id: 'AF100-51', title: 'search ký tự emoji', keyword: () => charsets.emoji, empty: true },
  { id: 'AF100-52', title: 'search chuỗi script', keyword: () => injectionPayloads.scriptAlert, empty: true, noDialog: true },
  { id: 'AF100-53', title: 'search chuỗi SQL', keyword: () => injectionPayloads.sqlOrTrue, empty: true },
  { id: 'AF100-54', title: 'search chuỗi dài 255 ký tự', keyword: () => repeatChar(longTextLengths.searchLong), empty: true },
  { id: 'AF100-58', title: 'không tìm thấy kết quả', keyword: () => nonexistentKeyword(), empty: true },
];

export const pulldownSelectCases = [
  { id: 'AF100-63', pulldown: 'category', pre: () => seedCategories.A, select: () => pulldowns.category.defaultLabel },
  { id: 'AF100-64', pulldown: 'category', select: () => seedCategories.A },
  { id: 'AF100-65', pulldown: 'category', select: () => seedCategories.B },
  { id: 'AF100-78', pulldown: 'status', pre: () => statusLabels.true, select: () => pulldowns.status.defaultLabel },
  { id: 'AF100-79', pulldown: 'status', select: () => statusLabels.true },
  { id: 'AF100-80', pulldown: 'status', select: () => statusLabels.false },
  { id: 'AF100-87', pulldown: 'animation', pre: () => animationLabels[1], select: () => pulldowns.animation.defaultLabel },
  { id: 'AF100-88', pulldown: 'animation', select: () => animationLabels[1] },
  { id: 'AF100-89', pulldown: 'animation', select: () => animationLabels[2] },
  { id: 'AF100-90', pulldown: 'animation', select: () => animationLabels[3] },
];

export const outsideClickCases = [
  { id: 'AF100-66', pulldown: 'category' },
  { id: 'AF100-81', pulldown: 'status' },
  { id: 'AF100-91', pulldown: 'animation' },
];

export const defaultLabelCases = [
  { id: 'AF100-60', pulldown: 'category' },
  { id: 'AF100-76', pulldown: 'status' },
  { id: 'AF100-85', pulldown: 'animation' },
];

// Lọc theo pulldown (+ keyword): category/status/animation là nhãn hiển thị; names/absent là khoá seed
export const filterCases = [
  { id: 'AF100-69', category: seedCategories.A, names: ['G1', 'G2', 'G7'], rowCheck: { category: seedCategories.A } },
  { id: 'AF100-70', category: seedCategories.B, names: ['G5', 'G6', 'G8'], rowCheck: { category: seedCategories.B } },
  { id: 'AF100-72', category: seedCategories.A, absent: ['G3', 'G4'] },
  { id: 'AF100-82', status: statusLabels.true, names: ['G1'], absent: ['G2'], rowCheck: { status: statusLabels.true } },
  { id: 'AF100-83', status: statusLabels.false, names: ['G2', 'G6'], absent: ['G1'], rowCheck: { status: statusLabels.false } },
  { id: 'AF100-92', animation: animationLabels[1], names: ['G1', 'G2'], rowCheck: { animation: animationLabels[1] } },
  { id: 'AF100-93', animation: animationLabels[2], names: ['G3'], rowCheck: { animation: animationLabels[2] } },
  { id: 'AF100-94', animation: animationLabels[3], names: ['G4'], rowCheck: { animation: animationLabels[3] } },
  { id: 'AF100-95', animation: animationLabels[2], category: seedCategories.A, empty: true },
  { id: 'AF100-98', keyword: seedGifts.G2.name, names: ['G2'] },
  { id: 'AF100-99', keyword: seedGifts.G1.name, category: seedCategories.A, names: ['G1'] },
  { id: 'AF100-100', keyword: seedGifts.G1.name, category: seedCategories.B, empty: true },
  { id: 'AF100-101', category: seedCategories.A, status: statusLabels.false, names: ['G2'], absent: ['G1'] },
  { id: 'AF100-102', status: statusLabels.true, animation: animationLabels[3], names: ['G4'], absent: ['G1'] },
  { id: 'AF100-103', keyword: seedPrefix.slice(0, -1), category: seedCategories.A, status: statusLabels.true, animation: animationLabels[1], names: ['G1', 'G7'], absent: ['G2'] },
];

// Reset (クリア) từng control
export const clearCases = [
  { id: 'AF100-110', control: 'keyword' },
  { id: 'AF100-111', control: 'category', value: () => seedCategories.A, restored: pulldowns.category.defaultLabel },
  { id: 'AF100-112', control: 'status', value: () => statusLabels.true, restored: pulldowns.status.defaultLabel },
  { id: 'AF100-113', control: 'animation', value: () => animationLabels[3], restored: pulldowns.animation.defaultLabel },
];

// Kiểm tra giá trị cell của 1 dòng seed: expected(seedGift, live) -> string
export const cellCases = [
  { id: 'AF100-134', seed: 'G1', col: 'id', expected: (live) => String(live.id) },
  { id: 'AF100-138', seed: 'G1', col: 'name', expected: () => seedGifts.G1.name },
  { id: 'AF100-141', seed: 'G1', col: 'status', expected: () => statusLabels.true },
  { id: 'AF100-142', seed: 'G2', col: 'status', expected: () => statusLabels.false },
  { id: 'AF100-143', seed: 'G1', col: 'category', expected: () => seedCategories.A },
  { id: 'AF100-144', seed: 'G3', col: 'category', expected: () => labels.noCategory },
  { id: 'AF100-145', seed: 'G3', col: 'price', expected: () => formatPrice(seedGifts.G3.price) },
  { id: 'AF100-146', seed: 'G6', col: 'price', expected: () => formatPrice(seedGifts.G6.price) },
  { id: 'AF100-147', seed: 'G5', col: 'price', expected: () => formatPrice(seedGifts.G5.price) },
  { id: 'AF100-148', seed: 'G1', col: 'animation', expected: () => animationLabels[1] },
  { id: 'AF100-149', seed: 'G3', col: 'animation', expected: () => animationLabels[2] },
  { id: 'AF100-150', seed: 'G4', col: 'animation', expected: () => animationLabels[3] },
];

// Lỗi mạng/server khi thao tác danh sách
export const errorMockCases = [
  { id: 'AF100-194', title: 'lỗi 500 khi Init', status: 500, message: messages.serverError, when: 'init', noEmpty: true },
  { id: 'AF100-195', title: 'lỗi 503 khi search', status: 503, message: messages.serviceUnavailable, when: 'search' },
];

export const deleteOutcomeCases = [
  { id: 'AF100-244', title: 'xóa gift shutter', overrides: { animation_type: 2, price: 10000, category_id: null } },
  { id: 'AF100-245', title: 'xóa gift 非公開', overrides: { status: false } },
];

export const sortCycle = [
  { id: 'AF100-161', clicks: 1, order: 'asc' },
  { id: 'AF100-162', clicks: 2, order: 'desc' },
  { id: 'AF100-163', clicks: 3, order: 'asc' },
];

export const nonSortableColumns = [
  { id: 'AF100-132', key: 'id' },
  { id: 'AF100-133', key: 'name' },
];

export const roleBlockedReason = {
  manager: 'Blocked (Account): thiếu AF100_MANAGER_EMAIL / AF100_MANAGER_PASSWORD (role 管理者)',
  monitor: 'Blocked (Account): thiếu AF100_MONITOR_EMAIL / AF100_MONITOR_PASSWORD (role 監視員)',
  icon: 'Thiếu AF100_GIFT_ICON_KEY: không thể tự tạo gift test qua API (icon upload)',
};

// Tiêu đề ca kiểm thử lấy nguyên từ testcase_ui/AF100_testcase.md (Big item - Title)
export const uiTitles = {
  'AF100-1': "Check hiển thị Sidebar - 1. Truy cập vào màn hình AF100<br>2. Quan sát Sidebar",
  'AF100-2': "Check hiển thị menu con Sidebar - 1. Truy cập vào màn hình AF100<br>2. Click menu cha `ギフト管理`",
  'AF100-3': "Check điều hướng từ Sidebar - 1. Truy cập vào màn hình AF100<br>2. Click menu con `ギフト一覧`",
  'AF100-4': "Check điều hướng từ Sidebar - 1. Truy cập vào màn hình AF100<br>2. Click menu con `ギフト登録`",
  'AF100-5': "Check tab title trình duyệt - 1. Truy cập vào màn hình AF100<br>2. Quan sát tiêu đề tab",
  'AF100-6': "Check hiển thị Breadcrumb - 1. Truy cập vào màn hình AF100<br>2. Quan sát breadcrumb",
  'AF100-7': "Check điều hướng Breadcrumb - 1. Truy cập vào màn hình AF100<br>2. Click `ホーム` trên breadcrumb",
  'AF100-8': "Check điều hướng Breadcrumb - 1. Truy cập vào màn hình AF100<br>2. Click `ギフト管理` (mục cuối) trên breadcrumb",
  'AF100-9': "Check gọi API khi Init Display - 1. Truy cập vào màn hình AF100<br>2. Quan sát request mạng khi mở màn",
  'AF100-10': "Check sort mặc định khi Init - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột `ID` của bảng",
  'AF100-11': "Check khối điều kiện tìm kiếm khi Init - 1. Truy cập vào màn hình AF100<br>2. Quan sát ô search",
  'AF100-12': "Check khối điều kiện tìm kiếm khi Init - 1. Truy cập vào màn hình AF100<br>2. Quan sát 3 pulldown",
  'AF100-13': "Check dữ liệu khi Init - 1. Truy cập vào màn hình AF100<br>2. Quan sát bảng và thanh phân trang",
  'AF100-14': "Check truy cập trực tiếp bằng URL - 1. Truy cập vào màn hình AF100<br>2. Dán URL màn AF100 vào thanh địa chỉ khi đã đăng nhập",
  'AF100-15': "Check truy cập khi chưa đăng nhập - 1. Truy cập vào màn hình AF100<br>2. Đăng xuất<br>3. Truy cập URL màn AF100",
  'AF100-16': "Check truy cập khi token hết hạn - 1. Truy cập vào màn hình AF100<br>2. Xóa access token trong storage<br>3. Click `検索`",
  'AF100-17': "Check reload trang (F5) - 1. Truy cập vào màn hình AF100<br>2. Nhập keyword `QA_AF100_Heart`, chọn category `QA_AF100_Cat_A`, click `検索`<br>3. Nhấn F5",
  'AF100-18': "Check Back trình duyệt từ AF200 - 1. Truy cập vào màn hình AF100<br>2. Click `新規登録`<br>3. Nhấn nút Back của trình duyệt",
  'AF100-19': "Check Back trình duyệt từ AF300 - 1. Truy cập vào màn hình AF100<br>2. Click icon Edit dòng đầu<br>3. Nhấn nút Back của trình duyệt",
  'AF100-20': "Check phân quyền RBAC - 1. Truy cập vào màn hình AF100<br>2. Đăng nhập role `管理者`<br>3. Mở AF100",
  'AF100-21': "Check phân quyền RBAC xem danh sách - 1. Truy cập vào màn hình AF100<br>2. Đăng nhập role `監視員`<br>3. Mở AF100",
  'AF100-22': "Check phân quyền RBAC thao tác - 1. Truy cập vào màn hình AF100<br>2. Đăng nhập role `監視員`<br>3. Mở AF100<br>4. Quan sát `新規登録`, icon Edit, icon Delete",
  'AF100-23': "Check layout tổng thể - 1. Truy cập vào màn hình AF100<br>2. Đối chiếu màn hình với Figma node-id 7-185",
  'AF100-24': "Check style Sidebar - 1. Truy cập vào màn hình AF100<br>2. Quan sát mục `ギフト一覧` active trên Sidebar",
  'AF100-25': "Check hiển thị trên màn hình 1366px - 1. Truy cập vào màn hình AF100<br>2. Đặt cửa sổ trình duyệt rộng 1366px<br>3. Quan sát khối search và bảng",
  'AF100-26': "Kiểm tra hiển thị placeholder - 1. Truy cập vào màn hình AF100<br>2. Quan sát ô search khi chưa nhập",
  'AF100-27': "Kiểm tra hiển thị mặc định - 1. Truy cập vào màn hình AF100<br>2. Quan sát ô search",
  'AF100-28': "Kiểm tra icon xóa nhanh `X` - 1. Truy cập vào màn hình AF100<br>2. Nhập `abc` vào ô search",
  'AF100-29': "Kiểm tra icon xóa nhanh `X` - 1. Truy cập vào màn hình AF100<br>2. Nhập `abc` vào ô search<br>3. Click icon `X`",
  'AF100-30': "Kiểm tra search partial theo tên - 1. Truy cập vào màn hình AF100<br>2. Nhập `AF100_Hea`<br>3. Click `検索`",
  'AF100-31': "Kiểm tra search không phân biệt hoa thường - 1. Truy cập vào màn hình AF100<br>2. Nhập `qa_af100_heart`<br>3. Click `検索`",
  'AF100-32': "Kiểm tra search không phân biệt hoa thường - 1. Truy cập vào màn hình AF100<br>2. Nhập `QA_AF100_HEART`<br>3. Click `検索`",
  'AF100-33': "Kiểm tra search theo tên tiếng Nhật - 1. Truy cập vào màn hình AF100<br>2. Nhập `ハート`<br>3. Click `検索`",
  'AF100-34': "Kiểm tra search theo tên có khoảng trắng giữa - 1. Truy cập vào màn hình AF100<br>2. Nhập `Red Apple`<br>3. Click `検索`",
  'AF100-35': "Kiểm tra search exact theo ID - 1. Truy cập vào màn hình AF100<br>2. Nhập ID của G1 (vd `1532`)<br>3. Click `検索`",
  'AF100-36': "Kiểm tra search ID không khớp partial - 1. Truy cập vào màn hình AF100<br>2. Nhập 1 chữ số đầu của ID G1 (vd `1`)<br>3. Click `検索`",
  'AF100-37': "Kiểm tra search exact theo giá - 1. Truy cập vào màn hình AF100<br>2. Nhập `5000`<br>3. Click `検索`",
  'AF100-38': "Kiểm tra search giá không khớp partial - 1. Truy cập vào màn hình AF100<br>2. Nhập `500`<br>3. Click `検索`",
  'AF100-39': "Kiểm tra search khớp đồng thời name/ID/price - 1. Truy cập vào màn hình AF100<br>2. Nhập `500`<br>3. Click `検索`",
  'AF100-40': "Kiểm tra search theo giá tối đa - 1. Truy cập vào màn hình AF100<br>2. Nhập `100000000`<br>3. Click `検索`",
  'AF100-41': "Kiểm tra search theo giá tối thiểu - 1. Truy cập vào màn hình AF100<br>2. Nhập `1`<br>3. Click `検索`",
  'AF100-42': "Kiểm tra search giá có dấu phẩy - 1. Truy cập vào màn hình AF100<br>2. Nhập `5,000`<br>3. Click `検索`",
  'AF100-43': "Kiểm tra search số có số 0 ở đầu - 1. Truy cập vào màn hình AF100<br>2. Nhập `0500`<br>3. Click `検索`",
  'AF100-44': "Kiểm tra search số vượt giới hạn - 1. Truy cập vào màn hình AF100<br>2. Nhập `99999999999999999999`<br>3. Click `検索`",
  'AF100-45': "Kiểm tra search số âm - 1. Truy cập vào màn hình AF100<br>2. Nhập `-1`<br>3. Click `検索`",
  'AF100-46': "Kiểm tra search số thập phân - 1. Truy cập vào màn hình AF100<br>2. Nhập `1.5`<br>3. Click `検索`",
  'AF100-47': "Kiểm tra search có space đầu/cuối - 1. Truy cập vào màn hình AF100<br>2. Nhập `  QA_AF100_Heart  ` (2 space đầu, 2 space cuối)<br>3. Click `検索`",
  'AF100-48': "Kiểm tra search chỉ gồm khoảng trắng - 1. Truy cập vào màn hình AF100<br>2. Nhập `   ` (3 space)<br>3. Click `検索`",
  'AF100-49': "Kiểm tra search ký tự `%` - 1. Truy cập vào màn hình AF100<br>2. Nhập `%`<br>3. Click `検索`",
  'AF100-50': "Kiểm tra search ký tự `_` - 1. Truy cập vào màn hình AF100<br>2. Nhập `Hea_t`<br>3. Click `検索`",
  'AF100-51': "Kiểm tra search ký tự emoji - 1. Truy cập vào màn hình AF100<br>2. Nhập `😀`<br>3. Click `検索`",
  'AF100-52': "Kiểm tra search chuỗi script - 1. Truy cập vào màn hình AF100<br>2. Nhập `<script>alert(1)</script>`<br>3. Click `検索`",
  'AF100-53': "Kiểm tra search chuỗi SQL - 1. Truy cập vào màn hình AF100<br>2. Nhập `' OR 1=1 --`<br>3. Click `検索`",
  'AF100-54': "Kiểm tra search chuỗi dài - 1. Truy cập vào màn hình AF100<br>2. Nhập chuỗi 255 ký tự `a`<br>3. Click `検索`",
  'AF100-55': "Kiểm tra paste vào ô search - 1. Truy cập vào màn hình AF100<br>2. Paste chuỗi `QA_AF100_Heart` (copy từ nơi khác)<br>3. Click `検索`",
  'AF100-56': "Kiểm tra search bằng phím Enter - 1. Truy cập vào màn hình AF100<br>2. Nhập `QA_AF100_Heart`<br>3. Nhấn Enter",
  'AF100-57': "Kiểm tra search keyword rỗng + Enter - 1. Truy cập vào màn hình AF100<br>2. Chọn category `QA_AF100_Cat_A`<br>3. Để trống ô search, nhấn Enter",
  'AF100-58': "Kiểm tra không tìm thấy kết quả - 1. Truy cập vào màn hình AF100<br>2. Nhập `zzzznomatch9876`<br>3. Click `検索`",
  'AF100-59': "Kiểm tra con trỏ chuột trong ô search - 1. Truy cập vào màn hình AF100<br>2. Rê chuột vào ô search",
  'AF100-60': "Kiểm tra hiển thị mặc định - 1. Truy cập vào màn hình AF100<br>2. Quan sát pulldown category",
  'AF100-61': "Kiểm tra danh sách option - 1. Truy cập vào màn hình AF100<br>2. Click pulldown category",
  'AF100-62': "Kiểm tra số lượng option - 1. Truy cập vào màn hình AF100<br>2. Click pulldown category",
  'AF100-63': "Kiểm tra chọn option `全てカテゴリー` - 1. Truy cập vào màn hình AF100<br>2. Chọn `QA_AF100_Cat_A`<br>3. Chọn `全てカテゴリー`",
  'AF100-64': "Kiểm tra chọn option `QA_AF100_Cat_A` - 1. Truy cập vào màn hình AF100<br>2. Chọn option `QA_AF100_Cat_A`",
  'AF100-65': "Kiểm tra chọn option `QA_AF100_Cat_B` - 1. Truy cập vào màn hình AF100<br>2. Chọn option `QA_AF100_Cat_B`",
  'AF100-66': "Kiểm tra đóng khi click ngoài - 1. Truy cập vào màn hình AF100<br>2. Click pulldown category<br>3. Click vùng trống ngoài pulldown",
  'AF100-67': "Kiểm tra đóng sau khi chọn - 1. Truy cập vào màn hình AF100<br>2. Click pulldown category<br>3. Chọn 1 option",
  'AF100-68': "Kiểm tra thanh cuộn danh sách - 1. Truy cập vào màn hình AF100<br>2. Tạo ≥ 15 category<br>3. Click pulldown category",
  'AF100-69': "Kiểm tra lọc theo category `QA_AF100_Cat_A` - 1. Truy cập vào màn hình AF100<br>2. Chọn `QA_AF100_Cat_A`<br>3. Click `検索`",
  'AF100-70': "Kiểm tra lọc theo category `QA_AF100_Cat_B` - 1. Truy cập vào màn hình AF100<br>2. Chọn `QA_AF100_Cat_B`<br>3. Click `検索`",
  'AF100-71': "Kiểm tra thời điểm áp dụng bộ lọc - 1. Truy cập vào màn hình AF100<br>2. Chọn `QA_AF100_Cat_A`<br>3. Quan sát bảng khi chưa click `検索`",
  'AF100-72': "Kiểm tra gift không có category - 1. Truy cập vào màn hình AF100<br>2. Chọn `QA_AF100_Cat_A`<br>3. Click `検索`",
  'AF100-73': "Kiểm tra category không có gift - 1. Truy cập vào màn hình AF100<br>2. Tạo category `QA_AF100_Cat_Empty` ở AF400<br>3. Chọn `QA_AF100_Cat_Empty`<br>4. Click `検索`",
  'AF100-74': "Kiểm tra đồng bộ category mới từ AF400 - 1. Truy cập vào màn hình AF100<br>2. Tạo category `QA_AF100_Cat_New` ở AF400<br>3. Quay lại AF100<br>4. Click pulldown category",
  'AF100-75': "Kiểm tra category đã xóa ở AF400 - 1. Truy cập vào màn hình AF100<br>2. Xóa category `QA_AF100_Cat_Del` ở AF400<br>3. Quay lại AF100<br>4. Click pulldown category",
  'AF100-76': "Kiểm tra hiển thị mặc định - 1. Truy cập vào màn hình AF100<br>2. Quan sát pulldown status",
  'AF100-77': "Kiểm tra danh sách option - 1. Truy cập vào màn hình AF100<br>2. Click pulldown status",
  'AF100-78': "Kiểm tra chọn option `全てステータス` - 1. Truy cập vào màn hình AF100<br>2. Chọn `公開`<br>3. Chọn `全てステータス`",
  'AF100-79': "Kiểm tra chọn option `公開` - 1. Truy cập vào màn hình AF100<br>2. Chọn option `公開`",
  'AF100-80': "Kiểm tra chọn option `非公開` - 1. Truy cập vào màn hình AF100<br>2. Chọn option `非公開`",
  'AF100-81': "Kiểm tra đóng khi click ngoài - 1. Truy cập vào màn hình AF100<br>2. Click pulldown status<br>3. Click vùng trống ngoài pulldown",
  'AF100-82': "Kiểm tra lọc theo `公開` - 1. Truy cập vào màn hình AF100<br>2. Chọn `公開`<br>3. Click `検索`",
  'AF100-83': "Kiểm tra lọc theo `非公開` - 1. Truy cập vào màn hình AF100<br>2. Chọn `非公開`<br>3. Click `検索`",
  'AF100-84': "Kiểm tra lọc theo `全てステータス` - 1. Truy cập vào màn hình AF100<br>2. Chọn `全てステータス`<br>3. Click `検索`",
  'AF100-85': "Kiểm tra hiển thị mặc định - 1. Truy cập vào màn hình AF100<br>2. Quan sát pulldown 演出種類",
  'AF100-86': "Kiểm tra danh sách option - 1. Truy cập vào màn hình AF100<br>2. Click pulldown 演出種類",
  'AF100-87': "Kiểm tra chọn option `全て演出種類` - 1. Truy cập vào màn hình AF100<br>2. Chọn `通常演出`<br>3. Chọn `全て演出種類`",
  'AF100-88': "Kiểm tra chọn option `通常演出` - 1. Truy cập vào màn hình AF100<br>2. Chọn option `通常演出`",
  'AF100-89': "Kiểm tra chọn option `シャッター演出` - 1. Truy cập vào màn hình AF100<br>2. Chọn option `シャッター演出`",
  'AF100-90': "Kiểm tra chọn option `継続演出` - 1. Truy cập vào màn hình AF100<br>2. Chọn option `継続演出`",
  'AF100-91': "Kiểm tra đóng khi click ngoài - 1. Truy cập vào màn hình AF100<br>2. Click pulldown 演出種類<br>3. Click vùng trống ngoài pulldown",
  'AF100-92': "Kiểm tra lọc theo `通常演出` - 1. Truy cập vào màn hình AF100<br>2. Chọn `通常演出`<br>3. Click `検索`",
  'AF100-93': "Kiểm tra lọc theo `シャッター演出` - 1. Truy cập vào màn hình AF100<br>2. Chọn `シャッター演出`<br>3. Click `検索`",
  'AF100-94': "Kiểm tra lọc theo `継続演出` - 1. Truy cập vào màn hình AF100<br>2. Chọn `継続演出`<br>3. Click `検索`",
  'AF100-95': "Kiểm tra kết hợp 演出種類 và category - 1. Truy cập vào màn hình AF100<br>2. Chọn `シャッター演出`<br>3. Chọn `QA_AF100_Cat_A`<br>4. Click `検索`",
  'AF100-96': "Kiểm tra hiển thị - 1. Truy cập vào màn hình AF100<br>2. Quan sát nút `検索`",
  'AF100-97': "Kiểm tra search với điều kiện mặc định - 1. Truy cập vào màn hình AF100<br>2. Click `検索` khi chưa nhập/chọn gì",
  'AF100-98': "Kiểm tra search theo keyword đơn lẻ - 1. Truy cập vào màn hình AF100<br>2. Nhập `QA_AF100_Star`<br>3. Click `検索`",
  'AF100-99': "Kiểm tra search kết hợp keyword và category - 1. Truy cập vào màn hình AF100<br>2. Nhập `QA_AF100_Heart`<br>3. Chọn `QA_AF100_Cat_A`<br>4. Click `検索`",
  'AF100-100': "Kiểm tra search kết hợp keyword và category không khớp - 1. Truy cập vào màn hình AF100<br>2. Nhập `QA_AF100_Heart`<br>3. Chọn `QA_AF100_Cat_B`<br>4. Click `検索`",
  'AF100-101': "Kiểm tra search kết hợp category và status - 1. Truy cập vào màn hình AF100<br>2. Chọn `QA_AF100_Cat_A`<br>3. Chọn `非公開`<br>4. Click `検索`",
  'AF100-102': "Kiểm tra search kết hợp status và 演出種類 - 1. Truy cập vào màn hình AF100<br>2. Chọn `公開`<br>3. Chọn `継続演出`<br>4. Click `検索`",
  'AF100-103': "Kiểm tra search kết hợp đủ 4 điều kiện - 1. Truy cập vào màn hình AF100<br>2. Nhập `QA_AF100`<br>3. Chọn `QA_AF100_Cat_A`<br>4. Chọn `公開`<br>5. Chọn `通常演出`<br>6. Click `検索`",
  'AF100-104': "Kiểm tra reset về trang 1 khi search - 1. Truy cập vào màn hình AF100<br>2. Search toàn bộ, click trang 2<br>3. Nhập `QA_AF100`, click `検索`",
  'AF100-105': "Kiểm tra sort khi search - 1. Truy cập vào màn hình AF100<br>2. Click header `値段` 1 lần<br>3. Click `検索`",
  'AF100-106': "Kiểm tra chống double click (CMR15) - 1. Truy cập vào màn hình AF100<br>2. Nhập `QA_AF100`<br>3. Double click nhanh `検索`",
  'AF100-107': "Kiểm tra trạng thái loading - 1. Truy cập vào màn hình AF100<br>2. Giả lập API chậm 3 giây<br>3. Click `検索`",
  'AF100-108': "Kiểm tra search sau khi đổi điều kiện nhiều lần - 1. Truy cập vào màn hình AF100<br>2. Chọn category `QA_AF100_Cat_A`, click `検索`<br>3. Đổi sang `QA_AF100_Cat_B`, click `検索`",
  'AF100-109': "Kiểm tra hiển thị - 1. Truy cập vào màn hình AF100<br>2. Quan sát nút `クリア`",
  'AF100-110': "Kiểm tra reset ô keyword - 1. Truy cập vào màn hình AF100<br>2. Nhập `QA_AF100_Heart`, click `検索`<br>3. Click `クリア`",
  'AF100-111': "Kiểm tra reset pulldown category - 1. Truy cập vào màn hình AF100<br>2. Chọn `QA_AF100_Cat_A`, click `検索`<br>3. Click `クリア`",
  'AF100-112': "Kiểm tra reset pulldown status - 1. Truy cập vào màn hình AF100<br>2. Chọn `公開`, click `検索`<br>3. Click `クリア`",
  'AF100-113': "Kiểm tra reset pulldown 演出種類 - 1. Truy cập vào màn hình AF100<br>2. Chọn `継続演出`, click `検索`<br>3. Click `クリア`",
  'AF100-114': "Kiểm tra tự động tải lại danh sách - 1. Truy cập vào màn hình AF100<br>2. Nhập `QA_AF100_Heart`, click `検索`<br>3. Click `クリア`",
  'AF100-115': "Kiểm tra reset sort - 1. Truy cập vào màn hình AF100<br>2. Click header `値段` 1 lần<br>3. Click `クリア`",
  'AF100-116': "Kiểm tra reset về trang 1 - 1. Truy cập vào màn hình AF100<br>2. Click trang 2<br>3. Click `クリア`",
  'AF100-117': "Kiểm tra clear khi chưa có điều kiện - 1. Truy cập vào màn hình AF100<br>2. Click `クリア` khi chưa nhập/chọn gì",
  'AF100-118': "Kiểm tra hiển thị - 1. Truy cập vào màn hình AF100<br>2. Quan sát nút `新規登録`",
  'AF100-119': "Kiểm tra điều hướng - 1. Truy cập vào màn hình AF100<br>2. Click `新規登録`",
  'AF100-120': "Kiểm tra style nút - 1. Truy cập vào màn hình AF100<br>2. Quan sát màu nền, font, bo góc nút `新規登録`",
  'AF100-121': "Kiểm tra tên cột và căn lề - 1. Truy cập vào màn hình AF100<br>2. Quan sát header cột `ID`",
  'AF100-122': "Kiểm tra tên cột và căn lề - 1. Truy cập vào màn hình AF100<br>2. Quan sát header cột `ギフト名`",
  'AF100-123': "Kiểm tra tên cột và căn lề - 1. Truy cập vào màn hình AF100<br>2. Quan sát header cột `ステータス`",
  'AF100-124': "Kiểm tra tên cột và căn lề - 1. Truy cập vào màn hình AF100<br>2. Quan sát header cột `カテゴリ`",
  'AF100-125': "Kiểm tra tên cột và căn lề - 1. Truy cập vào màn hình AF100<br>2. Quan sát header cột `値段`",
  'AF100-126': "Kiểm tra tên cột và căn lề - 1. Truy cập vào màn hình AF100<br>2. Quan sát header cột `演出種類`",
  'AF100-127': "Kiểm tra tên cột và căn lề - 1. Truy cập vào màn hình AF100<br>2. Quan sát header cột `作成者`",
  'AF100-128': "Kiểm tra tên cột và căn lề - 1. Truy cập vào màn hình AF100<br>2. Quan sát header cột `作成日`",
  'AF100-129': "Kiểm tra tên cột và căn lề - 1. Truy cập vào màn hình AF100<br>2. Quan sát header cột `変更日`",
  'AF100-130': "Kiểm tra thứ tự cột - 1. Truy cập vào màn hình AF100<br>2. Quan sát hàng header",
  'AF100-131': "Kiểm tra cột đã bỏ khỏi màn - 1. Truy cập vào màn hình AF100<br>2. Quan sát hàng header",
  'AF100-132': "Kiểm tra cột không có sort - 1. Truy cập vào màn hình AF100<br>2. Click header `ID`",
  'AF100-133': "Kiểm tra cột không có sort - 1. Truy cập vào màn hình AF100<br>2. Click header `ギフト名`",
  'AF100-134': "Kiểm tra mapping dữ liệu - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột `ID` dòng G1",
  'AF100-135': "Kiểm tra hiển thị icon - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột `ギフト名` dòng G1",
  'AF100-136': "Kiểm tra icon bị lỗi - 1. Truy cập vào màn hình AF100<br>2. Chặn request ảnh icon của G1 (404)<br>3. Quan sát cột `ギフト名` dòng G1",
  'AF100-137': "Kiểm tra tỷ lệ ảnh - 1. Truy cập vào màn hình AF100<br>2. Quan sát icon gift các dòng",
  'AF100-138': "Kiểm tra hiển thị tên - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột `ギフト名` dòng G1",
  'AF100-139': "Kiểm tra tên dài - 1. Truy cập vào màn hình AF100<br>2. Seed gift tên 100 ký tự<br>3. Quan sát cột `ギフト名` dòng đó",
  'AF100-140': "Kiểm tra tooltip tên dài - 1. Truy cập vào màn hình AF100<br>2. Seed gift tên 100 ký tự<br>3. Rê chuột vào tên đã bị cắt",
  'AF100-141': "Kiểm tra hiển thị gift công khai - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột `ステータス` dòng G1",
  'AF100-142': "Kiểm tra hiển thị gift không công khai - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột `ステータス` dòng G2",
  'AF100-143': "Kiểm tra hiển thị tên category - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột `カテゴリ` dòng G1",
  'AF100-144': "Kiểm tra gift không có category - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột `カテゴリ` dòng G3",
  'AF100-145': "Kiểm tra định dạng giá - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột `値段` dòng G3",
  'AF100-146': "Kiểm tra giá tối thiểu - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột `値段` dòng G6",
  'AF100-147': "Kiểm tra giá tối đa - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột `値段` dòng G5",
  'AF100-148': "Kiểm tra hiển thị gift thường - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột `演出種類` dòng G1",
  'AF100-149': "Kiểm tra hiển thị gift shutter - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột `演出種類` dòng G3",
  'AF100-150': "Kiểm tra hiển thị gift continuous - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột `演出種類` dòng G4",
  'AF100-151': "Kiểm tra hiển thị người tạo - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột `作成者` dòng G1",
  'AF100-152': "Kiểm tra người tạo đã bị xóa - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột `作成者` dòng gift có `creator` = null",
  'AF100-153': "Kiểm tra định dạng ngày tạo - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột `作成日` dòng G1",
  'AF100-154': "Kiểm tra múi giờ JST - 1. Truy cập vào màn hình AF100<br>2. Đổi múi giờ máy sang `America/New_York`<br>3. Quan sát cột `作成日` dòng G1",
  'AF100-155': "Kiểm tra gift chưa từng sửa - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột `変更日` dòng gift chưa sửa",
  'AF100-156': "Kiểm tra cập nhật sau khi sửa gift - 1. Truy cập vào màn hình AF100<br>2. Click Edit G2, đổi tên rồi lưu ở AF300<br>3. Quay lại AF100, quan sát cột `変更日` dòng G2",
  'AF100-157': "Kiểm tra số dòng tối đa mỗi trang - 1. Truy cập vào màn hình AF100<br>2. Quan sát bảng ở trang 1 khi có > 10 gift",
  'AF100-158': "Kiểm tra mapping 1 dòng với API - 1. Truy cập vào màn hình AF100<br>2. So sánh các cột của dòng G1 với `data[]` của `GET /gift/`",
  'AF100-159': "Kiểm tra chiều rộng cột nhiều dữ liệu - 1. Truy cập vào màn hình AF100<br>2. Quan sát bảng khi 作成者, tên gift dài",
  'AF100-160': "Kiểm tra trạng thái mặc định - 1. Truy cập vào màn hình AF100<br>2. Quan sát header `値段`",
  'AF100-161': "Kiểm tra click lần 1 - 1. Truy cập vào màn hình AF100<br>2. Click header `値段` 1 lần",
  'AF100-162': "Kiểm tra click lần 2 - 1. Truy cập vào màn hình AF100<br>2. Click header `値段` 2 lần",
  'AF100-163': "Kiểm tra click lần 3 - 1. Truy cập vào màn hình AF100<br>2. Click header `値段` 3 lần",
  'AF100-164': "Kiểm tra sort toàn bộ dữ liệu - 1. Truy cập vào màn hình AF100<br>2. Click header `値段` 1 lần<br>3. Click trang 2",
  'AF100-165': "Kiểm tra tie-breaker - 1. Truy cập vào màn hình AF100<br>2. Click header `値段` 1 lần<br>3. Quan sát các dòng cùng giá 500 (G1, G2)",
  'AF100-166': "Kiểm tra icon trạng thái sort - 1. Truy cập vào màn hình AF100<br>2. Click header `値段` 1 lần<br>3. Quan sát header",
  'AF100-167': "Kiểm tra giữ sort khi đổi trang - 1. Truy cập vào màn hình AF100<br>2. Click header `値段` 1 lần<br>3. Click trang 2<br>4. Quan sát header",
  'AF100-168': "Kiểm tra sort khi đang có bộ lọc - 1. Truy cập vào màn hình AF100<br>2. Chọn `QA_AF100_Cat_A`, click `検索`<br>3. Click header `値段` 2 lần",
  'AF100-169': "Kiểm tra hiển thị - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột thao tác từng dòng",
  'AF100-170': "Kiểm tra điều hướng - 1. Truy cập vào màn hình AF100<br>2. Click icon Edit dòng G1",
  'AF100-171': "Kiểm tra dữ liệu màn đích - 1. Truy cập vào màn hình AF100<br>2. Click icon Edit dòng G1",
  'AF100-172': "Kiểm tra tooltip/con trỏ - 1. Truy cập vào màn hình AF100<br>2. Rê chuột vào icon Edit",
  'AF100-173': "Kiểm tra UI mặc định - 1. Truy cập vào màn hình AF100<br>2. Quan sát thanh phân trang khi có > 10 gift",
  'AF100-174': "Kiểm tra tổng số trang - 1. Truy cập vào màn hình AF100<br>2. Quan sát số trang cuối trên thanh phân trang",
  'AF100-175': "Kiểm tra page size - 1. Truy cập vào màn hình AF100<br>2. Quan sát số dòng ở trang 1",
  'AF100-176': "Kiểm tra chuyển trang bằng số trang - 1. Truy cập vào màn hình AF100<br>2. Click số trang `2`",
  'AF100-177': "Kiểm tra nút `次>>` - 1. Truy cập vào màn hình AF100<br>2. Click `次>>`",
  'AF100-178': "Kiểm tra nút `<<前` - 1. Truy cập vào màn hình AF100<br>2. Click số trang `3`<br>3. Click `<<前`",
  'AF100-179': "Kiểm tra click số trang cuối - 1. Truy cập vào màn hình AF100<br>2. Click số trang cuối",
  'AF100-180': "Kiểm tra disable `<<前` ở trang 1 - 1. Truy cập vào màn hình AF100<br>2. Quan sát thanh phân trang ở trang 1",
  'AF100-181': "Kiểm tra disable `次>>` ở trang cuối - 1. Truy cập vào màn hình AF100<br>2. Click số trang cuối<br>3. Quan sát thanh phân trang",
  'AF100-182': "Kiểm tra biên 0 bản ghi - 1. Truy cập vào màn hình AF100<br>2. Nhập `zzzznomatch9876`, click `検索`",
  'AF100-183': "Kiểm tra biên đúng 10 bản ghi - 1. Truy cập vào màn hình AF100<br>2. Chọn category `QA_AF100_Cat_P10` (đúng 10 gift)<br>3. Click `検索`",
  'AF100-184': "Kiểm tra biên 11 bản ghi - 1. Truy cập vào màn hình AF100<br>2. Chọn category `QA_AF100_Cat_P11` (đúng 11 gift)<br>3. Click `検索`",
  'AF100-185': "Kiểm tra giữ bộ lọc khi chuyển trang - 1. Truy cập vào màn hình AF100<br>2. Chọn category `QA_AF100_Cat_P11`, click `検索`<br>3. Click số trang `2`",
  'AF100-186': "Kiểm tra rút gọn số trang - 1. Truy cập vào màn hình AF100<br>2. Mở màn khi có > 7 trang (≥ 80 gift)",
  'AF100-187': "Kiểm tra nhập số trang tại `…` - 1. Truy cập vào màn hình AF100<br>2. Click `…`<br>3. Nhập `7`, nhấn Enter",
  'AF100-188': "Kiểm tra chặn ký tự chữ tại ô nhập trang - 1. Truy cập vào màn hình AF100<br>2. Click `…`<br>3. Nhập `abc`",
  'AF100-189': "Kiểm tra sửa tham số page trên URL - 1. Truy cập vào màn hình AF100<br>2. Thêm `?page=-1` vào URL AF100, nhấn Enter",
  'AF100-190': "Kiểm tra loading khi chuyển trang - 1. Truy cập vào màn hình AF100<br>2. Giả lập API chậm 3 giây<br>3. Click số trang `2`",
  'AF100-191': "Kiểm tra text Empty State - 1. Truy cập vào màn hình AF100<br>2. Nhập `zzzznomatch9876`, click `検索`",
  'AF100-192': "Kiểm tra Empty State khi chưa có gift nào - 1. Truy cập vào màn hình AF100<br>2. Mở màn khi DB không có gift",
  'AF100-193': "Kiểm tra loading khi Init - 1. Truy cập vào màn hình AF100<br>2. Giả lập API chậm 3 giây<br>3. Mở màn AF100",
  'AF100-194': "Kiểm tra lỗi 500 khi Init - 1. Truy cập vào màn hình AF100<br>2. Giả lập `GET /gift/` trả 500<br>3. Mở màn AF100",
  'AF100-195': "Kiểm tra lỗi 503 khi search - 1. Truy cập vào màn hình AF100<br>2. Giả lập `GET /gift/` trả 503<br>3. Click `検索`",
  'AF100-196': "Kiểm tra mất mạng khi search - 1. Truy cập vào màn hình AF100<br>2. Ngắt kết nối mạng<br>3. Click `検索`",
  'AF100-197': "Kiểm tra lỗi khi chuyển trang - 1. Truy cập vào màn hình AF100<br>2. Giả lập `GET /gift/` trả 500 ở lần gọi thứ 2<br>3. Click số trang `2`",
  'AF100-198': "Kiểm tra lỗi tải category - 1. Truy cập vào màn hình AF100<br>2. Giả lập `GET /gift/category/` trả 500<br>3. Mở màn AF100",
  'AF100-199': "Kiểm tra hover - 1. Truy cập vào màn hình AF100<br>2. Rê chuột vào nút `検索`",
  'AF100-200': "Kiểm tra hover - 1. Truy cập vào màn hình AF100<br>2. Rê chuột vào nút `クリア`",
  'AF100-201': "Kiểm tra con trỏ chuột - 1. Truy cập vào màn hình AF100<br>2. Rê chuột vào nút `新規登録`",
  'AF100-202': "Kiểm tra trạng thái focus - 1. Truy cập vào màn hình AF100<br>2. Click vào ô search",
  'AF100-203': "Kiểm tra màu placeholder - 1. Truy cập vào màn hình AF100<br>2. Quan sát placeholder ô search",
  'AF100-204': "Kiểm tra vị trí icon `X` - 1. Truy cập vào màn hình AF100<br>2. Nhập `abc`<br>3. Quan sát icon `X`",
  'AF100-205': "Kiểm tra giao diện danh sách option - 1. Truy cập vào màn hình AF100<br>2. Click pulldown category<br>3. Rê chuột qua từng option",
  'AF100-206': "Kiểm tra giao diện danh sách option - 1. Truy cập vào màn hình AF100<br>2. Click pulldown status<br>3. Rê chuột qua từng option",
  'AF100-207': "Kiểm tra giao diện danh sách option - 1. Truy cập vào màn hình AF100<br>2. Click pulldown 演出種類<br>3. Rê chuột qua từng option",
  'AF100-208': "Kiểm tra thứ tự phím Tab khối search - 1. Truy cập vào màn hình AF100<br>2. Nhấn Tab liên tục từ ô search",
  'AF100-209': "Kiểm tra highlight dòng khi hover - 1. Truy cập vào màn hình AF100<br>2. Rê chuột qua các dòng bảng",
  'AF100-210': "Kiểm tra font chữ tiếng Nhật - 1. Truy cập vào màn hình AF100<br>2. Quan sát toàn bộ text tiếng Nhật trong bảng",
  'AF100-211': "Kiểm tra style header bảng - 1. Truy cập vào màn hình AF100<br>2. Quan sát hàng header",
  'AF100-212': "Kiểm tra cuộn bảng khi nhiều cột - 1. Truy cập vào màn hình AF100<br>2. Thu nhỏ cửa sổ rộng 1024px<br>3. Cuộn ngang bảng",
  'AF100-213': "Kiểm tra màu hiển thị trạng thái - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột `ステータス` dòng `公開` và `非公開`",
  'AF100-214': "Kiểm tra con trỏ chuột trên header - 1. Truy cập vào màn hình AF100<br>2. Rê chuột vào header `値段`",
  'AF100-215': "Kiểm tra giao diện icon sort - 1. Truy cập vào màn hình AF100<br>2. Click header `値段` lần lượt 3 lần<br>3. Quan sát icon",
  'AF100-216': "Kiểm tra giao diện tooltip - 1. Truy cập vào màn hình AF100<br>2. Rê chuột vào tên đã bị cắt `...`",
  'AF100-217': "Kiểm tra giao diện icon - 1. Truy cập vào màn hình AF100<br>2. Quan sát và rê chuột vào icon Edit",
  'AF100-218': "Kiểm tra giao diện icon - 1. Truy cập vào màn hình AF100<br>2. Quan sát và rê chuột vào icon Delete",
  'AF100-219': "Kiểm tra highlight trang hiện tại - 1. Truy cập vào màn hình AF100<br>2. Click số trang `2`<br>3. Quan sát thanh phân trang",
  'AF100-220': "Kiểm tra style nút disabled - 1. Truy cập vào màn hình AF100<br>2. Quan sát `<<前` ở trang 1",
  'AF100-221': "Kiểm tra hiệu ứng loading - 1. Truy cập vào màn hình AF100<br>2. Giả lập API chậm 3 giây<br>3. Click `検索`",
  'AF100-222': "Kiểm tra giao diện Empty State - 1. Truy cập vào màn hình AF100<br>2. Nhập `zzzznomatch9876`, click `検索`",
  'AF100-223': "Kiểm tra giao diện breadcrumb - 1. Truy cập vào màn hình AF100<br>2. Quan sát breadcrumb",
  'AF100-224': "Kiểm tra giao diện hover menu - 1. Truy cập vào màn hình AF100<br>2. Rê chuột vào menu con `ギフト登録`",
  'AF100-225': "Kiểm tra đóng popup bằng phím Esc - 1. Truy cập vào màn hình AF100<br>2. Click icon Delete<br>3. Nhấn phím Esc",
  'AF100-226': "Kiểm tra focus trong popup - 1. Truy cập vào màn hình AF100<br>2. Click icon Delete<br>3. Nhấn Tab liên tục",
  'AF100-227': "Kiểm tra vị trí và thời gian hiển thị thông báo - 1. Truy cập vào màn hình AF100<br>2. Click icon Delete, click `削除`<br>3. Quan sát thông báo CMMSG14",
  'AF100-228': "Kiểm tra hiển thị màn hình 1920px - 1. Truy cập vào màn hình AF100<br>2. Đặt cửa sổ rộng 1920px",
  'AF100-229': "Kiểm tra hiển thị không xuống dòng - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột `作成日`, `変更日`",
  'AF100-230': "Kiểm tra spinner khi tải ảnh - 1. Truy cập vào màn hình AF100<br>2. Giả lập tải ảnh chậm<br>3. Quan sát cột `ギフト名`",
  'AF100-231': "Kiểm tra tên category dài - 1. Truy cập vào màn hình AF100<br>2. Tạo category tên 50 ký tự<br>3. Click pulldown category",
  'AF100-232': "Kiểm tra hiển thị - 1. Truy cập vào màn hình AF100<br>2. Quan sát cột thao tác từng dòng",
  'AF100-233': "Kiểm tra mở popup xác nhận - 1. Truy cập vào màn hình AF100<br>2. Click icon Delete dòng `QA_AF100_Del_01`",
  'AF100-234': "Kiểm tra text nút trong popup - 1. Truy cập vào màn hình AF100<br>2. Click icon Delete dòng `QA_AF100_Del_02`<br>3. Quan sát nút trong popup",
  'AF100-235': "Kiểm tra nút Cancel - 1. Truy cập vào màn hình AF100<br>2. Click icon Delete dòng `QA_AF100_Del_03`<br>3. Click `キャンセル`",
  'AF100-236': "Kiểm tra icon `X` đóng popup - 1. Truy cập vào màn hình AF100<br>2. Click icon Delete dòng `QA_AF100_Del_03`<br>3. Click icon `X` của popup",
  'AF100-237': "Kiểm tra gọi API khi xác nhận xóa - 1. Truy cập vào màn hình AF100<br>2. Click icon Delete dòng `QA_AF100_Del_04`<br>3. Click `削除`",
  'AF100-238': "Kiểm tra thông báo xóa thành công - 1. Truy cập vào màn hình AF100<br>2. Click icon Delete dòng `QA_AF100_Del_05`<br>3. Click `削除`",
  'AF100-239': "Kiểm tra danh sách sau khi xóa - 1. Truy cập vào màn hình AF100<br>2. Click icon Delete dòng `QA_AF100_Del_06`<br>3. Click `削除`",
  'AF100-240': "Kiểm tra tổng số bản ghi sau khi xóa - 1. Truy cập vào màn hình AF100<br>2. Ghi nhận số trang, xóa 1 gift của trang cuối chỉ có 1 dòng",
  'AF100-241': "Kiểm tra xóa dòng cuối của trang cuối - 1. Truy cập vào màn hình AF100<br>2. Click trang cuối (chỉ 1 dòng)<br>3. Xóa dòng đó, click `削除`",
  'AF100-242': "Kiểm tra giữ điều kiện search sau khi xóa - 1. Truy cập vào màn hình AF100<br>2. Nhập `QA_AF100_Del`, click `検索`<br>3. Xóa `QA_AF100_Del_07`",
  'AF100-243': "Kiểm tra chống double click nút xác nhận - 1. Truy cập vào màn hình AF100<br>2. Click icon Delete dòng `QA_AF100_Del_08`<br>3. Double click nhanh `削除`",
  'AF100-244': "Kiểm tra xóa gift shutter - 1. Truy cập vào màn hình AF100<br>2. Click icon Delete dòng gift `シャッター演出` `QA_AF100_Del_09`<br>3. Click `削除`",
  'AF100-245': "Kiểm tra xóa gift 非公開 - 1. Truy cập vào màn hình AF100<br>2. Click icon Delete dòng gift `非公開` `QA_AF100_Del_10`<br>3. Click `削除`",
  'AF100-246': "Kiểm tra search gift đã xóa theo ID - 1. Truy cập vào màn hình AF100<br>2. Xóa `QA_AF100_Del_11`<br>3. Nhập ID của gift vừa xóa, click `検索`",
  'AF100-247': "Kiểm tra xóa thất bại do lỗi server - 1. Truy cập vào màn hình AF100<br>2. Giả lập `DELETE /gift/{gift_id}/` trả 500<br>3. Click icon Delete, click `削除`",
  'AF100-248': "Kiểm tra xóa gift đã bị xóa bởi admin khác - 1. Truy cập vào màn hình AF100<br>2. Mở AF100 ở 2 tab, xóa `QA_AF100_Del_12` ở tab 1<br>3. Xóa `QA_AF100_Del_12` ở tab 2",
  'AF100-249': "Kiểm tra mất mạng khi xóa - 1. Truy cập vào màn hình AF100<br>2. Click icon Delete, ngắt mạng<br>3. Click `削除`",
  'AF100-250': "Kiểm tra token hết hạn khi xóa - 1. Truy cập vào màn hình AF100<br>2. Click icon Delete, xóa access token<br>3. Click `削除`",
  'AF100-251': "Kiểm tra phân quyền xóa - 1. Truy cập vào màn hình AF100<br>2. Đăng nhập role `監視員`<br>3. Click icon Delete, click `削除`",
  'AF100-252': "Kiểm tra giao diện popup xác nhận - 1. Truy cập vào màn hình AF100<br>2. Click icon Delete<br>3. Quan sát popup",
  'AF100-253': "Kiểm tra xóa mềm trong DB - 1. Truy cập vào màn hình AF100<br>2. Xóa gift `QA_AF100_Del_13`<br>3. Truy vấn SELECT bảng gift (read-only) theo ID",
  'AF100-254': "Kiểm tra lịch sử mua gift - 1. Truy cập vào màn hình AF100<br>2. Xóa gift đã có lịch sử mua<br>3. Mở màn lịch sử mua gift của user đã mua",
  'AF100-255': "Kiểm tra màn livestream I600 - 1. Truy cập vào màn hình AF100<br>2. Xóa gift đang 公開<br>3. Vào lại phòng live ở I600",
};

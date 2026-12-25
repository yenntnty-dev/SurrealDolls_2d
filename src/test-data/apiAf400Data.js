// API test data cho AF400 (Gift Category Manager). Ma trận Data-Driven (Rule 05 - 5.5): mỗi phần tử = 1 ca testcase_api/AF400_api.md.
// Ca nào không mô tả được bằng bảng dữ liệu (nhiều bước / song song / DB) nằm trong `tests/api/af400.api.spec.js` (nhóm "custom").
// GHI CHÚ: kỳ vọng bám cột "Expected HTTP Status" của testcase. Swagger chỉ khai báo 200/422; 401/403/404/405/409 là GIẢ ĐỊNH (A9..A14).
import { STATUS, HTTP_METHODS, CONTENT_TYPES } from '../utils/constants.js';
import { shortId, repeatChar } from '../utils/helpers.js';
import { charsets, injectionPayloads } from './commonData.js';
import { af400Env, factories, nameRules } from './af400Data.js';

const apiRoot = `${af400Env.apiPrefix.replace(/\/?$/, '/')}gift/category/`;

export const apiConfig = {
  maxPages: 60,
  maxItemsPerPage: 100,
  responseBudgetMs: 2000,
  concurrentList: 50,
  tokenTtlSeconds: 3600,
  oversizedBodyBytes: 2 * 1024 * 1024,
  oversizedQueryLength: 9000,
  doubleSubmitWindowMs: 1000,
  fixtureLetters: ['A', 'B', 'C', 'D', 'E'],
  badApiVersion: 'v99',
  unknownResource: 'categoryx',
};

/** Builder URL (không nối chuỗi thủ công trong spec). */
export const apiEndpoints = {
  collection: () => apiRoot,
  item: (id) => `${apiRoot}${id}`,
  sort: (id) => `${apiRoot}sort-order/${id}`,
  withoutTrailingSlash: () => apiRoot.replace(/\/$/, ''),
  unknownResource: () => apiRoot.replace(/category\/$/, `${apiConfig.unknownResource}/`),
  badVersion: () => apiRoot.replace(/v\d+(?=\/gift)/, apiConfig.badApiVersion),
  itemWithExtraSegment: (id) => `${apiRoot}${id}/${shortId(3)}`,
};

// ---------------------------------------------------------------------------
// Token giả lập (không cần tài khoản thật): hết hạn / môi trường khác / bị sửa chữ ký
// ---------------------------------------------------------------------------
const base64Url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const unsignedJwt = (claims) => `${base64Url({ alg: 'HS256', typ: 'JWT' })}.${base64Url(claims)}.${shortId(32)}`;
const nowSeconds = () => Math.floor(Date.now() / 1000);

export const tokenFactories = {
  expired: () => unsignedJwt({ sub: shortId(6), exp: nowSeconds() - apiConfig.tokenTtlSeconds }),
  otherEnvironment: () => unsignedJwt({ sub: shortId(6), iss: `stg-${shortId(4)}`, exp: nowSeconds() + apiConfig.tokenTtlSeconds }),
  tampered: (token) => `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`,
};

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

/** Chế độ xác thực -> { headers, params }. `tokens` = { admin, viewer, agency }. */
export const authModes = {
  admin: (t) => ({ headers: bearer(t.admin) }),
  none: () => ({ headers: {} }),
  empty: () => ({ headers: { Authorization: '' } }),
  bearerOnly: () => ({ headers: { Authorization: 'Bearer' } }),
  basic: (t) => ({ headers: { Authorization: `Basic ${t.admin}` } }),
  noScheme: (t) => ({ headers: { Authorization: t.admin } }),
  garbage: () => ({ headers: { Authorization: 'Bearer invalid.token.value' } }),
  tampered: (t) => ({ headers: bearer(tokenFactories.tampered(t.admin)) }),
  expired: () => ({ headers: bearer(tokenFactories.expired()) }),
  otherEnvironment: () => ({ headers: bearer(tokenFactories.otherEnvironment()) }),
  // Header Authorization lặp lại được gộp thành 1 giá trị phân cách bằng dấu phẩy (đúng cách HTTP gộp header trùng)
  duplicateHeader: (t) => ({ headers: { Authorization: `Bearer ${t.admin}, Bearer invalid` } }),
  urlToken: (t) => ({ headers: {}, params: { access_token: t.admin } }),
  lowerScheme: (t) => ({ headers: { Authorization: `bearer ${t.admin}` } }),
  lowerHeaderName: (t) => ({ headers: { authorization: `Bearer ${t.admin}` } }),
  viewer: (t) => ({ headers: bearer(t.viewer) }),
  agency: (t) => ({ headers: bearer(t.agency) }),
};

export const contentTypes = {
  json: CONTENT_TYPES.json,
  jsonUtf8: CONTENT_TYPES.jsonUtf8,
  text: CONTENT_TYPES.text,
  xml: CONTENT_TYPES.xml,
  form: 'application/x-www-form-urlencoded',
};

/** Giá trị path param đặc biệt (key -> chuỗi dùng trong URL). Id thật (A..E, X) do fixture cấp. */
export const pathTargets = {
  missing: () => String(900000000 + Math.floor(Math.random() * 90000000)),
  zero: () => '0',
  negative: () => '-1',
  letters: () => 'abc',
  decimal: () => '1.5',
  huge: () => '99999999999999999999',
  special: () => '@%23$',
  space: () => '%201',
  sql: () => '1%20OR%201=1',
};

export const sortBodies = {
  at: (position) => ({ new_sort_order: position }),
};

const okOnly = [STATUS.OK];
const unauthorized = [STATUS.UNAUTHORIZED];
const unprocessable = [STATUS.UNPROCESSABLE];
const forbiddenOrUnauthorized = [STATUS.FORBIDDEN, STATUS.UNAUTHORIZED];
const NOT_FOUND = 404;
const CONFLICT = 409;
const URI_TOO_LONG = 414;
const notFound = [NOT_FOUND];
const notFoundOrUnprocessable = [NOT_FOUND, STATUS.UNPROCESSABLE];
const methodNotAllowed = [STATUS.METHOD_NOT_ALLOWED];
const conflict = [CONFLICT];

const validationChecks = ['errorShape', 'noStack'];
const xssShort = '<svg onload=a(1)>';
const xssLong = '<img src=x onerror=alert(1)>';
const sqlDrop = `';DROP TABLE x;--`;

/** Mặc định body theo endpoint (Data Factory). */
export const defaultBodies = {
  create: (ctx) => ({ name: ctx.fresh() }),
  patch: (ctx) => ({ name: ctx.fresh() }),
  sort: (ctx) => sortBodies.at(ctx.pos(2)),
};

// ---------------------------------------------------------------------------
// Ma trận tên (STR-*) dùng chung cho POST (createId) và PATCH (patchId)
// ---------------------------------------------------------------------------
export const nameMatrix = [
  { key: 'letters', createId: 'AF400-API-100', patchId: 'AF400-API-185', title: 'chữ cái', make: () => factories.base('_abc') },
  { key: 'digits', createId: 'AF400-API-101', title: 'chỉ số', make: () => factories.digits() },
  { key: 'special', createId: 'AF400-API-102', patchId: 'AF400-API-186', title: 'ký tự đặc biệt', make: () => factories.special() },
  { key: 'middleSpace', createId: 'AF400-API-103', patchId: 'AF400-API-187', title: 'khoảng trắng ở giữa', make: () => factories.withMiddleSpace() },
  { key: 'trim', createId: 'AF400-API-104', patchId: 'AF400-API-188', title: 'khoảng trắng đầu/cuối (lưu bản đã trim)', make: () => `  ${factories.base()}  `, shown: (value) => value.trim() },
  { key: 'oneChar', createId: 'AF400-API-105', patchId: 'AF400-API-189', title: '1 ký tự (min)', make: () => factories.oneChar() },
  { key: 'half20', createId: 'AF400-API-106', patchId: 'AF400-API-190', title: '20 ký tự half-width (max)', make: () => factories.halfWidth(nameRules.maxLength) },
  { key: 'japanese', createId: 'AF400-API-107', patchId: 'AF400-API-191', title: 'tiếng Nhật', make: () => `ギフト${shortId(4)}` },
  { key: 'vietnamese', createId: 'AF400-API-108', title: 'tiếng Việt có dấu', make: () => `Quà tặng ${shortId(4)}` },
  { key: 'emoji', createId: 'AF400-API-109', patchId: 'AF400-API-192', title: 'emoji', make: () => factories.emoji(1) },
  { key: 'full20', createId: 'AF400-API-112', patchId: 'AF400-API-195', title: '20 ký tự full-width (đếm theo ký tự)', make: () => factories.fullWidth(nameRules.maxLength) },
  { key: 'html', createId: 'AF400-API-120', patchId: 'AF400-API-201', title: 'chứa HTML (lưu nguyên văn/escape)', make: () => factories.html() },
  { key: 'wildcard', createId: 'AF400-API-121', title: 'chứa wildcard % và _', make: () => `QA_%_${shortId(4)}` },
];

/** Tên bị từ chối (422). */
export const rejectedNameMatrix = [
  { key: 'half21', createId: 'AF400-API-111', patchId: 'AF400-API-194', title: '21 ký tự half-width (max + 1)', make: () => factories.halfWidth(nameRules.overMax), checks: [] },
  { key: 'full21', createId: 'AF400-API-113', patchId: 'AF400-API-196', title: '21 ký tự full-width', make: () => factories.fullWidth(nameRules.overMax), checks: [] },
  { key: 'emoji21', createId: 'AF400-API-114', title: '21 emoji, không lỗi 500', make: () => factories.emoji(nameRules.overMax), checks: ['noStack'] },
  { key: 'number', createId: 'AF400-API-115', patchId: 'AF400-API-197', title: 'sai kiểu: số', make: () => Number(factories.digits()), checks: ['errorShape', 'noStack'] },
  { key: 'boolean', createId: 'AF400-API-116', patchId: 'AF400-API-198', title: 'sai kiểu: boolean', make: () => true, checks: ['errorShape', 'noStack'] },
  { key: 'array', createId: 'AF400-API-117', patchId: 'AF400-API-199', title: 'sai kiểu: mảng', make: () => [shortId(3)], checks: ['errorShape', 'noStack'] },
  { key: 'object', createId: 'AF400-API-118', title: 'sai kiểu: object', make: () => ({}), checks: ['errorShape', 'noStack'] },
];

// ---------------------------------------------------------------------------
// Bảng ca request (table-driven). Trường:
//   id, ep (list|create|detail|patch|remove|sort), title
//   fx: none | five | one      (fixture tự tạo qua API admin, tự dọn sau test)
//   auth: key của authModes (mặc định admin)           need: viewer | agency (skip nếu thiếu tài khoản)
//   target: A..E | X | key của pathTargets            deleteTarget: xóa target trước khi gửi (id đã xóa)
//   method / url: ghi đè method / URL           query / body / raw + contentType
//   status: mảng status chấp nhận                      checks: tên check (xem spec) hoặc object { loc, type }
// ---------------------------------------------------------------------------
const row = (id, ep, title, options = {}) => ({ id: `AF400-API-${id}`, ep, title, ...options });

const authBad = (id, ep, title, auth, extra = {}) => row(id, ep, title, { auth, status: unauthorized, checks: ['noData'], ...extra });

export const requestCases = [
  // ===== 1. GET /gift/category/ =====
  row('001', 'list', 'Token Master Admin hợp lệ lấy danh sách (schema)', { fx: 'five', status: okOnly, checks: ['listSchema'] }),
  authBad('002', 'list', 'Thiếu header Authorization', 'none'),
  authBad('003', 'list', 'Authorization rỗng', 'empty'),
  authBad('004', 'list', 'Chỉ có scheme Bearer', 'bearerOnly'),
  authBad('005', 'list', 'Sai scheme Basic', 'basic'),
  authBad('006', 'list', 'Thiếu scheme', 'noScheme'),
  authBad('007', 'list', 'Token sai định dạng', 'garbage'),
  authBad('008', 'list', 'Token bị sửa 1 ký tự (sai chữ ký)', 'tampered'),
  authBad('009', 'list', 'Token đã hết hạn', 'expired'),
  authBad('010', 'list', 'Token của môi trường khác gọi Dev', 'otherEnvironment'),
  authBad('011', 'list', '2 header Authorization (1 sai)', 'duplicateHeader'),
  authBad('012', 'list', 'Token trên URL, không có header', 'urlToken'),
  row('013', 'list', 'Scheme viết thường bearer (200 hoặc 401 nếu BE strict)', { auth: 'lowerScheme', status: [STATUS.OK, STATUS.UNAUTHORIZED] }),
  row('014', 'list', 'Tên header viết thường authorization', { auth: 'lowerHeaderName', status: okOnly }),
  row('015', 'list', 'Role Master Admin xem danh sách', { status: okOnly, checks: ['listNotEmptyArray'] }),
  row('016', 'list', 'Role 監視員 xem danh sách', { auth: 'viewer', need: 'viewer', status: okOnly, checks: ['listNotEmptyArray'] }),
  row('017', 'list', 'Token Agency gọi API Admin', { auth: 'agency', need: 'agency', status: forbiddenOrUnauthorized, checks: ['noData'] }),
  row('018', 'list', 'Tên field trong data[] khớp Swagger', { fx: 'five', status: okOnly, checks: ['listFieldNames'] }),
  row('019', 'list', 'Kiểu dữ liệu từng field', { fx: 'five', status: okOnly, checks: ['listFieldTypes'] }),
  row('020', 'list', 'Field bắt buộc không null', { fx: 'five', status: okOnly, checks: ['listRequiredNotNull'] }),
  row('021', 'list', 'Header Content-Type của response', { status: okOnly, checks: ['contentTypeJson'] }),
  row('024', 'list', 'Thứ tự mặc định theo sort_order tăng dần', { fx: 'five', status: okOnly, checks: ['sortedAscending'] }),
  row('026', 'list', 'Không lộ dữ liệu nhạy cảm', { fx: 'five', status: okOnly, checks: ['noSensitive'] }),
  row('027', 'list', 'Không lộ stack trace khi lỗi (page=abc)', { query: () => ({ page: 'abc' }), status: unprocessable, checks: ['noStack'] }),
  row('028', 'list', 'Định dạng body lỗi nhất quán (page=abc)', { query: () => ({ page: 'abc' }), status: unprocessable, checks: ['errorShape'] }),
  row('030', 'list', 'Category không có gift trả gift_count = 0', { fx: 'five', status: okOnly, checks: ['fixtureGiftCountZero'] }),
  row('035', 'list', 'Không gửi items_per_page', { status: okOnly }),
  row('036', 'list', 'items_per_page rỗng (200 dùng mặc định hoặc 422)', { query: () => ({ items_per_page: '' }), status: [STATUS.OK, STATUS.UNPROCESSABLE] }),
  row('037', 'list', 'items_per_page = -1', { query: () => ({ items_per_page: -1 }), status: unprocessable, checks: ['errorShape'] }),
  row('038', 'list', 'items_per_page = 0', { query: () => ({ items_per_page: 0 }), status: unprocessable, checks: ['errorShape'] }),
  row('039', 'list', 'items_per_page = 1', { fx: 'five', query: () => ({ items_per_page: 1 }), status: okOnly, checks: [{ lengthIs: 1 }, 'hasMoreTrue'] }),
  row('040', 'list', 'items_per_page = 5', { fx: 'five', query: () => ({ items_per_page: 5 }), status: okOnly, checks: [{ lengthIs: 5 }] }),
  row('041', 'list', 'items_per_page = 100 (max)', { query: () => ({ items_per_page: apiConfig.maxItemsPerPage }), status: okOnly, checks: [{ lengthAtMost: apiConfig.maxItemsPerPage }] }),
  row('042', 'list', 'items_per_page = 101 (max + 1)', { query: () => ({ items_per_page: apiConfig.maxItemsPerPage + 1 }), status: unprocessable, checks: ['errorShape'] }),
  row('044', 'list', 'items_per_page = 2147483648, không lỗi 500', { query: () => ({ items_per_page: 2147483648 }), status: unprocessable, checks: ['noStack'] }),
  row('045', 'list', 'items_per_page thập phân', { query: () => ({ items_per_page: 1.5 }), status: unprocessable, checks: ['errorShape'] }),
  row('046', 'list', 'items_per_page là chữ', { query: () => ({ items_per_page: 'abc' }), status: unprocessable, checks: ['errorShape'] }),
  row('047', 'list', 'items_per_page ký tự đặc biệt', { query: () => ({ items_per_page: '@#' }), status: unprocessable, checks: ['errorShape'] }),
  row('048', 'list', 'items_per_page = null', { query: () => ({ items_per_page: 'null' }), status: unprocessable, checks: ['errorShape'] }),
  row('049', 'list', 'page = 1', { fx: 'five', query: () => ({ page: 1 }), status: okOnly, checks: ['firstIsSmallestSortOrder'] }),
  row('052', 'list', 'Trang vượt quá trang cuối', { query: () => ({ items_per_page: apiConfig.maxItemsPerPage, page: 999 }), status: okOnly, checks: ['emptyData'] }),
  row('053', 'list', 'page = 0', { query: () => ({ page: 0 }), status: unprocessable, checks: ['errorShape'] }),
  row('054', 'list', 'page = -1', { query: () => ({ page: -1 }), status: unprocessable, checks: ['errorShape'] }),
  row('055', 'list', 'page là chữ', { query: () => ({ page: 'abc' }), status: unprocessable, checks: ['errorShape'] }),
  row('056', 'list', 'page thập phân', { query: () => ({ page: 1.5 }), status: unprocessable, checks: ['errorShape'] }),
  row('057', 'list', 'page = null', { query: () => ({ page: 'null' }), status: unprocessable, checks: ['errorShape'] }),
  row('058', 'list', 'page = 2147483648 (200 data rỗng hoặc 422, không 500)', { query: () => ({ page: 2147483648 }), status: [STATUS.OK, STATUS.UNPROCESSABLE], checks: ['emptyIfOk'] }),
  row('061', 'list', 'Tham số hợp lệ + không hợp lệ: loc chỉ ra page', { query: () => ({ items_per_page: 5, page: 'abc' }), status: unprocessable, checks: [{ locIncludes: 'page' }] }),
  row('063', 'list', 'Gọi PUT trên /gift/category/', { method: HTTP_METHODS.PUT, body: () => ({ name: factories.base() }), status: methodNotAllowed }),
  row('064', 'list', 'Gọi PATCH trên /gift/category/', { method: HTTP_METHODS.PATCH, body: () => ({ name: factories.base() }), status: methodNotAllowed }),
  row('065', 'list', 'Gọi DELETE trên /gift/category/ (không category nào bị xóa)', { fx: 'five', method: HTTP_METHODS.DELETE, status: methodNotAllowed, checks: ['fixturesUnchanged'] }),
  row('067', 'list', 'Phiên bản API không tồn tại', { url: () => apiEndpoints.badVersion(), status: notFound, checks: ['jsonBody'] }),
  row('068', 'list', 'Endpoint không tồn tại', { url: () => apiEndpoints.unknownResource(), status: notFound, checks: ['jsonBody'] }),
  row('069', 'list', 'GET không gửi Content-Type', { status: okOnly }),
  row('070', 'list', 'URL quá dài', { query: () => ({ x: repeatChar(apiConfig.oversizedQueryLength) }), status: [URI_TOO_LONG, STATUS.BAD_REQUEST] }),
  row('071', 'list', 'Thời gian phản hồi bình thường', { fx: 'five', status: okOnly, checks: ['fastResponse'] }),

  // ===== 2. POST /gift/category/ =====
  row('073', 'create', 'Thiếu header Authorization', { auth: 'none', status: unauthorized, checks: ['notCreated'] }),
  row('074', 'create', 'Token sai định dạng', { auth: 'garbage', status: unauthorized, checks: ['notCreated'] }),
  row('075', 'create', 'Token đã hết hạn', { auth: 'expired', status: unauthorized, checks: ['notCreated'] }),
  row('076', 'create', 'Token Agency gọi API Admin', { auth: 'agency', need: 'agency', status: forbiddenOrUnauthorized, checks: ['notCreated'] }),
  row('077', 'create', 'Role 監視員 thực hiện thao tác', { auth: 'viewer', need: 'viewer', status: okOnly }),
  row('078', 'create', 'Không gửi Content-Type', { raw: (ctx) => JSON.stringify({ name: ctx.fresh() }), contentType: 'none', status: unprocessable, checks: ['errorShape', 'notCreated'] }),
  row('079', 'create', 'Content-Type rỗng', { raw: (ctx) => JSON.stringify({ name: ctx.fresh() }), contentType: 'empty', status: unprocessable, checks: ['errorShape', 'notCreated'] }),
  row('080', 'create', 'Content-Type: text/plain', { raw: (ctx) => JSON.stringify({ name: ctx.fresh() }), contentType: 'text', status: unprocessable, checks: ['errorShape', 'notCreated'] }),
  row('081', 'create', 'Content-Type: text/xml', { raw: (ctx) => `<name>${ctx.fresh()}</name>`, contentType: 'xml', status: unprocessable, checks: ['errorShape', 'notCreated'] }),
  row('082', 'create', 'Header JSON nhưng body form-urlencoded', { raw: (ctx) => new URLSearchParams({ name: ctx.fresh() }).toString(), contentType: 'json', status: unprocessable, checks: ['errorShape', 'notCreated'] }),
  row('083', 'create', 'Content-Type: application/json; charset=utf-8', { raw: (ctx) => JSON.stringify({ name: ctx.fresh() }), contentType: 'jsonUtf8', status: okOnly, checks: ['createdListed'] }),
  row('084', 'create', 'Body không phải JSON', { raw: () => shortId(12), contentType: 'json', status: unprocessable, checks: ['errorShape', 'notCreated'] }),
  row('085', 'create', 'JSON thiếu ngoặc đóng', { raw: (ctx) => `{"name":"${ctx.fresh()}"`, contentType: 'json', status: unprocessable, checks: ['errorShape', 'notCreated'] }),
  row('086', 'create', 'JSON dấu phẩy thừa', { raw: (ctx) => `{"name":"${ctx.fresh()}",}`, contentType: 'json', status: unprocessable, checks: ['errorShape', 'notCreated'] }),
  row('087', 'create', 'JSON dùng nháy đơn', { raw: (ctx) => `{'name':'${ctx.fresh()}'}`, contentType: 'json', status: unprocessable, checks: ['errorShape', 'notCreated'] }),
  row('088', 'create', 'Không có body', { raw: () => undefined, contentType: 'json', status: unprocessable, checks: ['errorShape', 'notCreated'] }),
  row('089', 'create', 'Body {}', { body: () => ({}), status: unprocessable, checks: ['errorShape', 'notCreated'] }),
  row('090', 'create', 'Body null', { raw: () => 'null', contentType: 'json', status: unprocessable, checks: ['errorShape', 'notCreated'] }),
  row('091', 'create', 'Body là mảng', { body: (ctx) => [{ name: ctx.fresh() }], status: unprocessable, checks: ['errorShape', 'notCreated'] }),
  row('092', 'create', 'Body là chuỗi', { raw: () => JSON.stringify(shortId(3)), contentType: 'json', status: unprocessable, checks: ['errorShape', 'notCreated'] }),
  row('093', 'create', 'Key name trùng lặp trong JSON (dùng giá trị cuối)', { raw: (ctx) => `{"name":"${ctx.fresh()}","name":"${ctx.fresh()}"}`, contentType: 'json', status: okOnly, checks: ['createdListed'] }),
  row('094', 'create', 'Payload quá lớn (2 MB)', { raw: () => JSON.stringify({ name: repeatChar(apiConfig.oversizedBodyBytes) }), contentType: 'json', status: [STATUS.PAYLOAD_TOO_LARGE, STATUS.UNPROCESSABLE], checks: ['noStack'] }),
  row('095', 'create', 'Thiếu key name', { body: () => ({ other: shortId(3) }), status: unprocessable, checks: [{ loc: ['body', 'name'], type: 'missing' }] }),
  row('096', 'create', 'name = null', { body: () => ({ name: null }), status: unprocessable, checks: ['errorShape', 'notCreated'] }),
  row('097', 'create', 'name rỗng', { body: () => ({ name: '' }), status: [STATUS.UNPROCESSABLE, STATUS.BAD_REQUEST], checks: ['notCreated'] }),
  row('098', 'create', 'name chỉ khoảng trắng', { body: () => ({ name: factories.spaces() }), status: [STATUS.UNPROCESSABLE, STATUS.BAD_REQUEST], checks: ['notCreated'] }),
  row('099', 'create', 'Field thừa không có trong đặc tả', { body: (ctx) => ({ name: ctx.fresh(), foo: shortId(3) }), status: okOnly, checks: ['createdListed'] }),
  row('119', 'create', 'name chứa ký tự điều khiển/xuống dòng (từ chối hoặc loại bỏ, không 500)', { body: (ctx) => ({ name: ctx.fresh(charsets.controlChars) }), status: [STATUS.OK, STATUS.BAD_REQUEST, STATUS.UNPROCESSABLE], checks: ['noStack'] }),
  row('122', 'create', 'Tạo thành công trả MessageResponse', { status: okOnly, checks: ['messageResponse', 'createdListed'] }),
  row('123', 'create', 'Dữ liệu được lưu (list + DB)', { status: okOnly, checks: ['createdListed', 'dbSingleByName'] }),
  row('124', 'create', 'Trường tự sinh: id, sort_order = max + 1, gift_count = 0', { status: okOnly, checks: ['createdAutoFields'] }),
  row('125', 'create', 'Client gửi field id và sort_order bị bỏ qua', { body: (ctx) => ({ name: ctx.fresh(), id: ctx.foreignId(), sort_order: 1 }), status: okOnly, checks: ['createdAutoFields', 'createdIdIgnored'] }),
  row('126', 'create', 'Tên trùng category đã có', { fx: 'one', body: (ctx) => ({ name: ctx.names.X }), status: conflict, checks: ['singleByNameX'] }),
  row('127', 'create', 'Tên trùng sau khi trim', { fx: 'one', body: (ctx) => ({ name: ` ${ctx.names.X} ` }), status: conflict, checks: ['singleByNameX'] }),
  row('131', 'create', 'Tạo mới không ảnh hưởng category khác', { fx: 'five', status: okOnly, checks: ['fixturesUnchanged'] }),
  row('132', 'create', 'SQL injection trong name (lưu nguyên văn hoặc 422)', { body: () => ({ name: factories.sql() }), status: [STATUS.OK, STATUS.UNPROCESSABLE], checks: ['noStack', 'listStillWorks'] }),
  row('133', 'create', 'SQL injection DROP TABLE (bảng còn nguyên)', { body: () => ({ name: `${sqlDrop}${shortId(3)}` }), status: okOnly, checks: ['listStillWorks'] }),
  row('134', 'create', 'NoSQL injection trong name', { body: () => ({ name: injectionPayloads.noSqlNotEqual }), status: unprocessable, checks: ['errorShape', 'notCreated'] }),
  row('135', 'create', 'Stored XSS dài hơn 20 ký tự bị từ chối', { body: () => ({ name: xssLong }), status: unprocessable, checks: ['notCreated'] }),
  row('136', 'create', 'Stored XSS rút gọn ≤ 20 ký tự', { body: () => ({ name: xssShort }), status: okOnly, checks: ['createdListed'] }),
  row('137', 'create', 'Mass assignment gift_count', { body: (ctx) => ({ name: ctx.fresh(), gift_count: 99 }), status: okOnly, checks: ['createdGiftCountZero'] }),
  row('138', 'create', 'Không lộ stack trace khi lỗi (body `{`)', { raw: () => '{', contentType: 'json', status: unprocessable, checks: ['noStack'] }),
  row('139', 'create', 'Định dạng body lỗi nhất quán', { body: () => ({}), status: unprocessable, checks: ['errorShape'] }),
  row('140', 'create', 'Gọi POST trên /gift/category/{category_id}', { fx: 'five', method: HTTP_METHODS.POST, url: (ctx) => apiEndpoints.item(ctx.ids.A), body: () => ({ name: factories.base() }), status: methodNotAllowed, checks: ['fixturesUnchanged'] }),
  row('141', 'create', 'Thời gian phản hồi tạo mới', { status: okOnly, checks: ['fastResponse'] }),

  // ===== 3. GET /gift/category/{category_id} =====
  row('142', 'detail', 'Thiếu header Authorization', { fx: 'five', auth: 'none', status: unauthorized, checks: ['noData'] }),
  row('143', 'detail', 'Token sai định dạng', { fx: 'five', auth: 'garbage', status: unauthorized, checks: ['noData'] }),
  row('144', 'detail', 'Token đã hết hạn', { fx: 'five', auth: 'expired', status: unauthorized, checks: ['noData'] }),
  row('145', 'detail', 'Token Agency gọi API Admin', { fx: 'five', auth: 'agency', need: 'agency', status: forbiddenOrUnauthorized, checks: ['noData'] }),
  row('146', 'detail', 'Role 監視員 xem chi tiết', { fx: 'five', auth: 'viewer', need: 'viewer', status: okOnly, checks: ['detailOfTarget'] }),
  row('147', 'detail', 'Id hợp lệ', { fx: 'five', status: okOnly, checks: ['detailOfTarget'] }),
  row('148', 'detail', 'Id không tồn tại', { target: 'missing', status: notFound, checks: ['noStack'] }),
  row('149', 'detail', 'Id = 0', { target: 'zero', status: notFound }),
  row('150', 'detail', 'Id âm (404 hoặc 422)', { target: 'negative', status: notFoundOrUnprocessable, checks: ['noStack'] }),
  row('151', 'detail', 'Id là chữ', { target: 'letters', status: unprocessable, checks: ['errorShape'] }),
  row('152', 'detail', 'Id thập phân', { target: 'decimal', status: unprocessable, checks: ['errorShape'] }),
  row('153', 'detail', 'Id quá lớn (404 hoặc 422)', { target: 'huge', status: notFoundOrUnprocessable, checks: ['noStack'] }),
  row('154', 'detail', 'Id ký tự đặc biệt (422 hoặc 404)', { target: 'special', status: notFoundOrUnprocessable, checks: ['noStack'] }),
  row('155', 'detail', 'Id có khoảng trắng (422 hoặc 404)', { target: 'space', status: notFoundOrUnprocessable, checks: ['noStack'] }),
  row('156', 'detail', 'Id có số 0 đứng đầu (200 cùng kết quả hoặc 404)', { fx: 'five', url: (ctx) => apiEndpoints.item(`000${ctx.ids.A}`), status: [STATUS.OK, NOT_FOUND], checks: ['zeroPaddedSameAsA'] }),
  row('157', 'detail', 'Id chứa SQL', { target: 'sql', status: unprocessable, checks: ['noStack'] }),
  row('158', 'detail', 'Id của category đã xóa', { fx: 'one', deleteTarget: true, status: notFound }),
  row('159', 'detail', 'Thêm segment thừa', { fx: 'five', url: (ctx) => apiEndpoints.itemWithExtraSegment(ctx.ids.A), status: notFound }),
  row('160', 'detail', 'Tên field khớp Swagger', { fx: 'five', status: okOnly, checks: ['detailFieldNames'] }),
  row('161', 'detail', 'Kiểu dữ liệu từng field', { fx: 'five', status: okOnly, checks: ['detailFieldTypes'] }),
  row('162', 'detail', 'Dữ liệu khớp DB', { fx: 'five', status: okOnly, checks: ['detailMatchesDb'] }),
  row('164', 'detail', 'Định dạng body lỗi 422', { target: 'letters', status: unprocessable, checks: ['errorShape'] }),
  row('165', 'detail', 'Không lộ stack trace khi lỗi', { target: 'letters', status: unprocessable, checks: ['noStack'] }),
  row('166', 'detail', 'Gọi POST trên /gift/category/{category_id}', { fx: 'five', method: HTTP_METHODS.POST, body: () => ({ name: factories.base() }), status: methodNotAllowed }),
  row('167', 'detail', 'Thời gian phản hồi', { fx: 'five', status: okOnly, checks: ['fastResponse'] }),

  // ===== 4. PATCH /gift/category/{category_id} =====
  row('168', 'patch', 'Thiếu header Authorization', { fx: 'five', auth: 'none', status: unauthorized }),
  row('169', 'patch', 'Token sai định dạng', { fx: 'five', auth: 'garbage', status: unauthorized }),
  row('170', 'patch', 'Token đã hết hạn', { fx: 'five', auth: 'expired', status: unauthorized }),
  row('171', 'patch', 'Token Agency gọi API Admin', { fx: 'five', auth: 'agency', need: 'agency', status: forbiddenOrUnauthorized }),
  row('172', 'patch', 'Role 監視員 thực hiện thao tác', { fx: 'five', auth: 'viewer', need: 'viewer', status: okOnly }),
  row('173', 'patch', 'Content-Type: text/plain', { fx: 'five', raw: (ctx) => JSON.stringify({ name: ctx.fresh() }), contentType: 'text', status: unprocessable, checks: ['errorShape'] }),
  row('174', 'patch', 'Không gửi Content-Type', { fx: 'five', raw: (ctx) => JSON.stringify({ name: ctx.fresh() }), contentType: 'none', status: unprocessable, checks: ['errorShape'] }),
  row('175', 'patch', 'JSON thiếu ngoặc đóng', { fx: 'five', raw: (ctx) => `{"name":"${ctx.fresh()}"`, contentType: 'json', status: unprocessable, checks: ['errorShape'] }),
  row('176', 'patch', 'Không có body', { fx: 'five', raw: () => undefined, contentType: 'json', status: unprocessable, checks: ['errorShape'] }),
  row('177', 'patch', 'Body null', { fx: 'five', raw: () => 'null', contentType: 'json', status: unprocessable, checks: ['errorShape'] }),
  row('178', 'patch', 'Body là mảng', { fx: 'five', body: (ctx) => [{ name: ctx.fresh() }], status: unprocessable, checks: ['errorShape'] }),
  row('179', 'patch', 'Body {}', { fx: 'five', body: () => ({}), status: unprocessable, checks: [{ loc: ['body', 'name'] }] }),
  row('180', 'patch', 'Thiếu key name', { fx: 'five', body: () => ({ sort_order: 2 }), status: unprocessable, checks: [{ loc: ['body', 'name'], type: 'missing' }] }),
  row('181', 'patch', 'name = null', { fx: 'five', body: () => ({ name: null }), status: unprocessable, checks: ['errorShape'] }),
  row('182', 'patch', 'name rỗng', { fx: 'five', body: () => ({ name: '' }), status: unprocessable }),
  row('183', 'patch', 'name chỉ khoảng trắng', { fx: 'five', body: () => ({ name: factories.spaces() }), status: unprocessable }),
  row('184', 'patch', 'Field thừa không có trong đặc tả', { fx: 'five', body: (ctx) => ({ name: ctx.fresh(), foo: shortId(3) }), status: okOnly }),
  row('200', 'patch', 'name chứa ký tự điều khiển (từ chối hoặc loại bỏ, không 500)', { fx: 'five', body: (ctx) => ({ name: ctx.fresh(charsets.controlChars) }), status: [STATUS.OK, STATUS.BAD_REQUEST, STATUS.UNPROCESSABLE], checks: ['noStack'] }),
  row('205', 'patch', 'sort_order hợp lệ = 3', { fx: 'five', body: (ctx) => ({ name: ctx.fresh(), sort_order: 3 }), status: okOnly }),
  row('206', 'patch', 'sort_order = 0 (200 hoặc 422)', { fx: 'five', body: (ctx) => ({ name: ctx.fresh(), sort_order: 0 }), status: [STATUS.OK, STATUS.UNPROCESSABLE], checks: ['noStack'] }),
  row('207', 'patch', 'sort_order = -1 (không lưu số âm)', { fx: 'five', body: (ctx) => ({ name: ctx.fresh(), sort_order: -1 }), status: [STATUS.UNPROCESSABLE, STATUS.OK], checks: ['noNegativeSortOrder'] }),
  row('208', 'patch', 'sort_order = 1.5', { fx: 'five', body: (ctx) => ({ name: ctx.fresh(), sort_order: 1.5 }), status: unprocessable, checks: ['errorShape'] }),
  row('209', 'patch', 'sort_order là chữ', { fx: 'five', body: (ctx) => ({ name: ctx.fresh(), sort_order: 'abc' }), status: unprocessable, checks: ['errorShape'] }),
  row('210', 'patch', 'sort_order = true', { fx: 'five', body: (ctx) => ({ name: ctx.fresh(), sort_order: true }), status: unprocessable, checks: ['errorShape'] }),
  row('211', 'patch', 'sort_order = 2147483648', { fx: 'five', body: (ctx) => ({ name: ctx.fresh(), sort_order: 2147483648 }), status: unprocessable, checks: ['noStack'] }),
  row('212', 'patch', 'sort_order = null', { fx: 'five', body: (ctx) => ({ name: ctx.fresh(), sort_order: null }), status: unprocessable, checks: ['errorShape'] }),
  row('216', 'patch', 'Id không tồn tại', { target: 'missing', body: (ctx) => ({ name: ctx.fresh() }), status: notFound }),
  row('217', 'patch', 'Sửa category đã bị xóa (không tạo lại)', { fx: 'one', deleteTarget: true, body: (ctx) => ({ name: ctx.fresh() }), status: notFound, checks: ['targetStillGone'] }),
  row('220', 'patch', 'Sửa không ảnh hưởng category khác', { fx: 'five', body: (ctx) => ({ name: ctx.fresh() }), status: okOnly, checks: ['otherFixturesUnchanged'] }),
  row('223', 'patch', 'SQL injection trong name', { fx: 'five', body: () => ({ name: factories.sql() }), status: [STATUS.OK, STATUS.UNPROCESSABLE], checks: ['noStack'] }),
  row('224', 'patch', 'Stored XSS ≤ 20 ký tự', { fx: 'five', body: () => ({ name: xssShort }), status: okOnly, checks: [{ detailNameIs: xssShort }] }),
  row('225', 'patch', 'Mass assignment gift_count', { fx: 'five', body: (ctx) => ({ name: ctx.fresh(), gift_count: 99 }), status: okOnly, checks: ['targetGiftCountUnchanged'] }),
  row('226', 'patch', 'Id không tồn tại (PATH-002)', { target: 'missing', body: () => ({ name: factories.base() }), status: notFound }),
  row('227', 'patch', 'Id = 0', { target: 'zero', body: () => ({ name: factories.base() }), status: notFound }),
  row('228', 'patch', 'Id âm (404 hoặc 422)', { target: 'negative', body: () => ({ name: factories.base() }), status: notFoundOrUnprocessable }),
  row('229', 'patch', 'Id là chữ', { target: 'letters', body: () => ({ name: factories.base() }), status: unprocessable, checks: ['errorShape'] }),
  row('230', 'patch', 'Id thập phân', { target: 'decimal', body: () => ({ name: factories.base() }), status: unprocessable, checks: ['errorShape'] }),
  row('231', 'patch', 'Id quá lớn', { target: 'huge', body: () => ({ name: factories.base() }), status: notFound }),
  row('232', 'patch', 'Gọi PUT thay vì PATCH', { fx: 'five', method: HTTP_METHODS.PUT, body: (ctx) => ({ name: ctx.fresh() }), status: methodNotAllowed }),
  row('233', 'patch', 'Định dạng body lỗi 422', { fx: 'five', body: () => ({}), status: unprocessable, checks: ['errorShape'] }),
  row('234', 'patch', 'Không lộ stack trace khi lỗi (body `{`)', { fx: 'five', raw: () => '{', contentType: 'json', status: unprocessable, checks: ['noStack'] }),

  // ===== 5. DELETE /gift/category/{category_id} =====
  row('235', 'remove', 'Thiếu header Authorization', { fx: 'one', auth: 'none', status: unauthorized, checks: ['targetStillExists'] }),
  row('236', 'remove', 'Token sai định dạng', { fx: 'one', auth: 'garbage', status: unauthorized, checks: ['targetStillExists'] }),
  row('237', 'remove', 'Token đã hết hạn', { fx: 'one', auth: 'expired', status: unauthorized, checks: ['targetStillExists'] }),
  row('238', 'remove', 'Token Agency gọi API Admin', { fx: 'one', auth: 'agency', need: 'agency', status: forbiddenOrUnauthorized, checks: ['targetStillExists'] }),
  row('239', 'remove', 'Role 監視員 thực hiện thao tác', { fx: 'one', auth: 'viewer', need: 'viewer', status: okOnly }),
  row('240', 'remove', 'Xóa thành công category không có gift', { fx: 'one', status: okOnly, checks: ['messageResponse'] }),
  row('241', 'remove', 'Category biến mất sau xóa (GET detail 404)', { fx: 'one', status: okOnly, checks: ['detailGoneAfter'] }),
  row('242', 'remove', 'Category không còn trong list, total_count giảm 1', { fx: 'one', status: okOnly, checks: ['listLacksTarget', 'totalDecreasedByOne'] }),
  row('243', 'remove', 'DB không còn bản ghi (xóa cứng)', { fx: 'one', status: okOnly, checks: ['dbGone'] }),
  row('244', 'remove', 'Xóa lần 2 cùng id', { fx: 'one', deleteTarget: true, status: notFound }),
  row('245', 'remove', 'Id không tồn tại', { target: 'missing', status: notFound }),
  row('246', 'remove', 'Id là chữ', { target: 'letters', status: unprocessable, checks: ['errorShape'] }),
  row('247', 'remove', 'Id = 0', { target: 'zero', status: notFound }),
  row('248', 'remove', 'Id âm (404 hoặc 422)', { target: 'negative', status: notFoundOrUnprocessable, checks: ['noStack'] }),
  row('249', 'remove', 'Id thập phân', { target: 'decimal', status: unprocessable, checks: ['errorShape'] }),
  row('250', 'remove', 'Id quá lớn (404 hoặc 422)', { target: 'huge', status: notFoundOrUnprocessable, checks: ['noStack'] }),
  row('251', 'remove', 'Id chứa SQL, không category nào bị xóa', { fx: 'five', target: 'sql', status: unprocessable, checks: ['fixturesUnchanged'] }),
  row('252', 'remove', 'Gọi DELETE trên collection', { fx: 'five', url: () => apiEndpoints.collection(), status: methodNotAllowed, checks: ['fixturesUnchanged'] }),
  row('255', 'remove', 'Xóa không ảnh hưởng gift_count category khác', { fx: 'five', status: okOnly, checks: ['otherFixturesUnchanged'] }),
  row('256', 'remove', 'sort_order còn lại liên tục sau xóa (C)', { fx: 'five', target: 'C', status: okOnly, checks: ['fixtureSortContiguous', 'dbSortUnique'] }),
  row('258', 'remove', 'Body gửi kèm được bỏ qua', { fx: 'one', body: () => ({ name: shortId(3) }), status: okOnly, checks: ['detailGoneAfter'] }),
  row('260', 'remove', 'Định dạng body lỗi 422', { target: 'letters', status: unprocessable, checks: ['errorShape'] }),
  row('261', 'remove', 'Không lộ stack trace khi lỗi', { target: 'letters', status: unprocessable, checks: ['noStack'] }),
  row('262', 'remove', 'Thời gian phản hồi xóa', { fx: 'one', status: okOnly, checks: ['fastResponse'] }),

  // ===== 6. PUT /gift/category/sort-order/{category_id} =====
  row('263', 'sort', 'Thiếu header Authorization', { fx: 'five', auth: 'none', status: unauthorized, checks: ['groupOrderIs:ABCDE'] }),
  row('264', 'sort', 'Token sai định dạng', { fx: 'five', auth: 'garbage', status: unauthorized, checks: ['groupOrderIs:ABCDE'] }),
  row('265', 'sort', 'Token đã hết hạn', { fx: 'five', auth: 'expired', status: unauthorized, checks: ['groupOrderIs:ABCDE'] }),
  row('266', 'sort', 'Token Agency gọi API Admin', { fx: 'five', auth: 'agency', need: 'agency', status: forbiddenOrUnauthorized, checks: ['groupOrderIs:ABCDE'] }),
  row('267', 'sort', 'Role 監視員 thực hiện thao tác', { fx: 'five', auth: 'viewer', need: 'viewer', status: okOnly }),
  row('268', 'sort', 'Content-Type: text/plain', { fx: 'five', raw: (ctx) => JSON.stringify(sortBodies.at(ctx.pos(2))), contentType: 'text', status: unprocessable, checks: ['errorShape', 'groupOrderIs:ABCDE'] }),
  row('269', 'sort', 'JSON thiếu ngoặc đóng', { fx: 'five', raw: (ctx) => `{"new_sort_order":${ctx.pos(2)}`, contentType: 'json', status: unprocessable, checks: ['errorShape', 'groupOrderIs:ABCDE'] }),
  row('270', 'sort', 'Không có body', { fx: 'five', raw: () => undefined, contentType: 'json', status: unprocessable, checks: ['errorShape', 'groupOrderIs:ABCDE'] }),
  row('271', 'sort', 'Body {}', { fx: 'five', body: () => ({}), status: unprocessable, checks: ['errorShape', 'groupOrderIs:ABCDE'] }),
  row('272', 'sort', 'Body null', { fx: 'five', raw: () => 'null', contentType: 'json', status: unprocessable, checks: ['errorShape', 'groupOrderIs:ABCDE'] }),
  row('273', 'sort', 'Thiếu key new_sort_order', { fx: 'five', body: () => ({ other: 1 }), status: unprocessable, checks: [{ loc: ['body', 'new_sort_order'], type: 'missing' }] }),
  row('274', 'sort', 'new_sort_order = null', { fx: 'five', body: () => ({ new_sort_order: null }), status: unprocessable, checks: ['errorShape'] }),
  row('275', 'sort', 'Dùng tên field cũ sort_order', { fx: 'five', body: (ctx) => ({ sort_order: ctx.pos(2) }), status: unprocessable, checks: ['errorShape', 'groupOrderIs:ABCDE'] }),
  row('276', 'sort', 'Field thừa cùng new_sort_order hợp lệ', { fx: 'five', body: (ctx) => ({ new_sort_order: ctx.pos(2), foo: shortId(3) }), status: okOnly }),
  row('277', 'sort', 'Giá trị hợp lệ = vị trí 3 trong nhóm', { fx: 'five', body: (ctx) => sortBodies.at(ctx.pos(3)), status: okOnly, checks: ['groupOrderIs:BCADE'] }),
  row('278', 'sort', 'Min = 1 (lên đầu danh sách)', { fx: 'five', body: () => sortBodies.at(1), status: okOnly, checks: ['targetIsFirstOfAll'] }),
  row('279', 'sort', 'new_sort_order = 0', { fx: 'five', body: () => sortBodies.at(0), status: unprocessable, checks: ['errorShape', 'groupOrderIs:ABCDE'] }),
  row('280', 'sort', 'new_sort_order = -1', { fx: 'five', body: () => sortBodies.at(-1), status: unprocessable, checks: ['errorShape', 'groupOrderIs:ABCDE'] }),
  row('281', 'sort', 'new_sort_order = 1.5', { fx: 'five', body: () => sortBodies.at(1.5), status: unprocessable, checks: ['errorShape', 'groupOrderIs:ABCDE'] }),
  row('282', 'sort', 'new_sort_order là chữ', { fx: 'five', body: () => sortBodies.at('abc'), status: unprocessable, checks: ['errorShape', 'groupOrderIs:ABCDE'] }),
  row('283', 'sort', 'new_sort_order dạng chuỗi số (200 ép kiểu hoặc 422)', { fx: 'five', body: (ctx) => sortBodies.at(String(ctx.pos(2))), status: [STATUS.OK, STATUS.UNPROCESSABLE], checks: ['noStack'] }),
  row('284', 'sort', 'new_sort_order = true', { fx: 'five', body: () => sortBodies.at(true), status: unprocessable, checks: ['errorShape', 'groupOrderIs:ABCDE'] }),
  row('285', 'sort', 'new_sort_order = 2147483648 (422 hoặc xử lý an toàn)', { fx: 'five', body: () => sortBodies.at(2147483648), status: [STATUS.UNPROCESSABLE, STATUS.OK], checks: ['noStack', 'sortOrderUnique'] }),
  row('286', 'sort', 'new_sort_order cực lớn', { fx: 'five', raw: () => '{"new_sort_order":99999999999999999999}', contentType: 'json', status: unprocessable, checks: ['noStack'] }),
  row('287', 'sort', 'new_sort_order rỗng ""', { fx: 'five', body: () => sortBodies.at(''), status: unprocessable, checks: ['errorShape', 'groupOrderIs:ABCDE'] }),
  row('288', 'sort', 'Vị trí cuối (= tổng số category)', { fx: 'five', body: (ctx) => sortBodies.at(ctx.totalBefore), status: okOnly, checks: ['targetIsLastOfAll'] }),
  row('289', 'sort', 'Vượt vị trí cuối (N + 1): chặn về cuối hoặc 422', { fx: 'five', body: (ctx) => sortBodies.at(ctx.totalBefore + 1), status: [STATUS.OK, STATUS.UNPROCESSABLE], checks: ['noStack', 'sortOrderUnique'] }),
  row('290', 'sort', 'Id không tồn tại', { target: 'missing', body: () => sortBodies.at(1), status: notFound }),
  row('291', 'sort', 'Id = 0', { target: 'zero', body: () => sortBodies.at(1), status: notFound }),
  row('292', 'sort', 'Id âm (404 hoặc 422)', { target: 'negative', body: () => sortBodies.at(1), status: notFoundOrUnprocessable }),
  row('293', 'sort', 'Id là chữ', { target: 'letters', body: () => sortBodies.at(1), status: unprocessable, checks: ['errorShape'] }),
  row('294', 'sort', 'Id thập phân', { target: 'decimal', body: () => sortBodies.at(1), status: unprocessable, checks: ['errorShape'] }),
  row('295', 'sort', 'Id của category đã xóa', { fx: 'one', deleteTarget: true, body: () => sortBodies.at(1), status: notFound }),
  row('296', 'sort', 'Kéo xuống: A vị trí 1 -> 3', { fx: 'five', body: (ctx) => sortBodies.at(ctx.pos(3)), status: okOnly, checks: ['groupOrderIs:BCADE', 'outsideGroupUnchanged'] }),
  row('297', 'sort', 'Kéo lên: E vị trí 5 -> 2', { fx: 'five', target: 'E', body: (ctx) => sortBodies.at(ctx.pos(2)), status: okOnly, checks: ['groupOrderIs:AEBCD'] }),
  row('298', 'sort', 'Đổi chỗ 2 category liền kề (B xuống vị trí 3)', { fx: 'five', target: 'B', body: (ctx) => sortBodies.at(ctx.pos(3)), status: okOnly, checks: ['groupOrderIs:ACBDE'] }),
  row('299', 'sort', 'Thả đúng vị trí hiện tại (B vị trí 2)', { fx: 'five', target: 'B', body: (ctx) => sortBodies.at(ctx.pos(2)), status: okOnly, checks: ['groupOrderIs:ABCDE', 'fixtureSortOrdersUnchanged'] }),
  row('301', 'sort', 'sort_order liên tục sau khi đổi thứ tự (DB)', { fx: 'five', body: (ctx) => sortBodies.at(ctx.pos(3)), status: okOnly, checks: ['fixtureSortContiguous', 'dbSortUnique'] }),
  row('304', 'sort', 'Gửi cùng request 2 lần liên tiếp', { fx: 'five', repeat: 2, body: (ctx) => sortBodies.at(ctx.pos(3)), status: okOnly, checks: ['groupOrderIs:BCADE'] }),
  row('306', 'sort', 'Thứ tự mới phản ánh ở list (data[0] = E)', { fx: 'five', target: 'E', body: () => sortBodies.at(1), status: okOnly, checks: ['targetIsFirstOfAll'] }),
  row('307', 'sort', 'Chỉ category bị kéo và nhóm bị dịch đổi sort_order', { fx: 'five', target: 'B', body: (ctx) => sortBodies.at(ctx.pos(1)), status: okOnly, checks: ['groupOrderIs:BACDE', 'outsideRangeUnchanged'] }),
  row('308', 'sort', 'Gọi PATCH thay vì PUT', { fx: 'five', method: HTTP_METHODS.PATCH, body: (ctx) => sortBodies.at(ctx.pos(2)), status: methodNotAllowed, checks: ['groupOrderIs:ABCDE'] }),
  row('309', 'sort', 'Gọi POST trên sort-order', { fx: 'five', method: HTTP_METHODS.POST, body: (ctx) => sortBodies.at(ctx.pos(2)), status: methodNotAllowed, checks: ['groupOrderIs:ABCDE'] }),
  row('310', 'sort', 'Gọi DELETE trên sort-order (category A còn nguyên)', { fx: 'five', method: HTTP_METHODS.DELETE, status: methodNotAllowed, checks: ['fixturesUnchanged'] }),
  row('311', 'sort', 'Định dạng body lỗi 422', { fx: 'five', body: () => ({}), status: unprocessable, checks: ['errorShape'] }),
  row('312', 'sort', 'Không lộ stack trace khi lỗi (body `{`)', { fx: 'five', raw: () => '{', contentType: 'json', status: unprocessable, checks: ['noStack'] }),
  row('313', 'sort', 'Thời gian phản hồi', { fx: 'five', body: (ctx) => sortBodies.at(ctx.pos(2)), status: okOnly, checks: ['fastResponse'] }),
];

/** Chuyển nameMatrix thành các ca request (POST + PATCH) – 1 ca cho mỗi ID. */
const matrixRows = (items, status) => items.flatMap((item) => {
  const out = [];
  if (item.createId) {
    out.push({
      id: item.createId,
      ep: 'create',
      title: `name: ${item.title}`,
      body: (ctx) => ({ name: ctx.value(item) }),
      status,
      checks: status === okOnly ? ['createdListedAs'] : ['notCreated', ...(item.checks ?? [])],
      nameItem: item,
    });
  }
  if (item.patchId) {
    out.push({
      id: item.patchId,
      ep: 'patch',
      fx: 'five',
      title: `name: ${item.title}`,
      body: (ctx) => ({ name: ctx.value(item) }),
      status,
      checks: status === okOnly ? ['detailNameAs'] : (item.checks ?? []),
      nameItem: item,
    });
  }
  return out;
});

export const nameRequestCases = [...matrixRows(nameMatrix, okOnly), ...matrixRows(rejectedNameMatrix, unprocessable)];

export const sensitiveKeyPattern = /password|passwd|secret|token|hash/i;
export const stackTracePattern = /Traceback|at \S+ \(|\.py"|\.java:|node_modules|SQLSTATE|psycopg|sqlalchemy|\/usr\/|\/app\//i;
export const fieldNames = {
  category: ['id', 'name', 'sort_order', 'gift_count'],
  listEnvelope: ['data', 'total_count', 'has_more'],
};

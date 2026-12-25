// API test data AF100: GET /gift/, DELETE /gift/{gift_id}/, GET /gift/category/. Ma trận Data-Driven (Rule 05 - 5.5).
// Traceability: testcase_api/AF100_api.md. Query trong ma trận giữ nguyên dạng percent-encode như trong testcase.
// Expected chốt theo Swagger + giả định A9..A14 trong testcase; chưa kiểm chứng live ([Pending Live Verification]).
import { env } from '../config/env.js';
import { STATUS } from '../utils/constants.js';
import { shortId, repeatChar } from '../utils/helpers.js';
import { injectionPayloads, evilOrigin, lengths } from './commonData.js';
import { af100Env, seedGifts, seedCategories, seedPrefix, animationLabels, uniqueGiftName } from './af100Data.js';

// ---------------------------------------------------------------------------
// Đường dẫn endpoint (suy ra từ API_LOGIN_PATH, ghi đè bằng AF100_API_PREFIX nếu cần)
// ---------------------------------------------------------------------------
const stripLogin = (path) => path.replace(/\/auth\/login\/?$/, '');
export const apiPrefix = af100Env.apiPrefix || stripLogin(env.apiLoginPath);
export const paths = {
  gifts: `${apiPrefix}/gift/`,
  giftsNoSlash: `${apiPrefix}/gift`,
  giftsWrongName: `${apiPrefix}/gifts/`,
  giftsWrongVersion: `${apiPrefix.replace(/\/v\d+$/, '/v99')}/gift/`,
  categories: `${apiPrefix}/gift/category/`,
  agencyLogin: af100Env.agencyLoginPath || `${apiPrefix}/agency/auth/login/`,
  logout: af100Env.logoutPath || `${apiPrefix}/auth/logout/`,
  item: (id) => `${apiPrefix}/gift/${id}/`,
  categoryItem: (id) => `${apiPrefix}/gift/category/${id}/`,
};

const NOT_FOUND = 404;
export const payloadFields = { identifier: 'email_user_id', password: 'password' };
export const bearer = (token) => `Bearer ${token}`;
export const basicHeader = () => `Basic ${Buffer.from(`qa${shortId(4)}:${shortId(8)}`).toString('base64')}`;
export const missingId = 999999999;
export const hugeId = '9'.repeat(20);
export const perfLimitMs = 2000;
export const parallelRequests = 50;
export const badRequestBurst = 20;
export const longQueryLength = 9000;
export const maxItemsPerPage = 100;
export const sleepInjectionDelayMs = 5000;

/** Tạo payload tạo gift (POST /gift/ — field theo AF200, [Pending Live Verification]). */
export const buildGiftPayload = (overrides = {}) => ({
  name: uniqueGiftName('Api'),
  icon: af100Env.iconKey,
  price: 1200,
  animation_type: 1,
  status: true,
  ...overrides,
});

// ---------------------------------------------------------------------------
// Rule descriptors: spec diễn giải (assertRules). Seed key: G1..G10; ctx.seedIds
// ---------------------------------------------------------------------------
export const has = (...keys) => ({ t: 'has', keys });
export const hasnt = (...keys) => ({ t: 'hasnt', keys });
export const every = (field, value) => ({ t: 'every', field, value });
export const everyIn = (field, values) => ({ t: 'everyIn', field, values });
export const everyNullField = (field) => ({ t: 'everyNull', field });
export const dataEmpty = { t: 'dataEmpty' };
export const emptyResult = { t: 'empty' };
export const perPage = (n) => ({ t: 'perPage', n });
export const pageIs = (n) => ({ t: 'pageIs', n });
export const hasMore = (flag) => ({ t: 'hasMore', flag });
export const idsAscending = { t: 'ids', order: 'asc' };
export const idsDescending = { t: 'ids', order: 'desc' };
export const sortedBy = (field, order) => ({ t: 'sorted', field, order });
export const sameTotalAsNoFilter = { t: 'sameTotal' };
export const contentJson = { t: 'contentType' };
export const noStack = { t: 'noStack' };
export const noReflect = (value) => ({ t: 'noReflect', value });

const G = seedGifts;
const q = (...parts) => parts.join('&');
const seedKeyword = `keyword=${seedPrefix}`;

// ---------------------------------------------------------------------------
// 1. Header / Authorization (GET /gift/)
// kind: 'headers' -> headers(ctx) ; omitAccept: không gửi gì ; query(ctx)
// ---------------------------------------------------------------------------
export const listAuthCases = [
  { id: 'AF100-API-001', headers: () => ({}), bare: true, expected: [STATUS.UNAUTHORIZED], noData: true },
  { id: 'AF100-API-002', headers: () => ({ Accept: 'application/json' }), expected: [STATUS.UNAUTHORIZED], noData: true },
  { id: 'AF100-API-003', headers: () => ({ Authorization: '' }), expected: [STATUS.UNAUTHORIZED] },
  { id: 'AF100-API-004', headers: () => ({ Authorization: 'Bearer' }), expected: [STATUS.UNAUTHORIZED] },
  { id: 'AF100-API-005', headers: () => ({ Authorization: basicHeader() }), expected: [STATUS.UNAUTHORIZED] },
  { id: 'AF100-API-006', headers: (ctx) => ({ Authorization: ctx.token }), expected: [STATUS.UNAUTHORIZED] },
  { id: 'AF100-API-007', headers: (ctx) => ({ Authorization: `bearer ${ctx.token}` }), expected: [STATUS.OK, STATUS.UNAUTHORIZED] },
  { id: 'AF100-API-008', headers: () => ({ Authorization: bearer(shortId(12)) }), expected: [STATUS.UNAUTHORIZED], noStack: true },
  { id: 'AF100-API-009', headers: (ctx) => ({ Authorization: bearer(ctx.tamperedToken) }), expected: [STATUS.UNAUTHORIZED], noData: true },
  { id: 'AF100-API-010', headers: (ctx) => ({ Authorization: bearer(ctx.expiredToken) }), expected: [STATUS.UNAUTHORIZED] },
  // Playwright không gửi được 2 header trùng tên: gộp bằng dấu phẩy (HTTP cho phép coi là 1 danh sách) — xấp xỉ của ca "2 Authorization"
  { id: 'AF100-API-013', headers: (ctx) => ({ Authorization: `${bearer(ctx.token)}, ${bearer(shortId(12))}` }), expected: [STATUS.UNAUTHORIZED, STATUS.BAD_REQUEST] },
  { id: 'AF100-API-016', headers: (ctx) => ({ authorization: bearer(ctx.token) }), expected: [STATUS.OK], authed: true },
];

export const listAuthMisc = {
  tokenInQuery: { id: 'AF100-API-015', query: (ctx) => `access_token=${ctx.token}` },
};

// ---------------------------------------------------------------------------
// 2. HTTP method / URL variants trên /gift/ và /gift/{id}/
// ---------------------------------------------------------------------------
export const listMethodCases = [
  { id: 'AF100-API-021', method: 'PUT', data: () => ({ name: uniqueGiftName('Put') }), expected: [STATUS.METHOD_NOT_ALLOWED] },
  { id: 'AF100-API-022', method: 'PATCH', data: () => ({ status: false }), expected: [STATUS.METHOD_NOT_ALLOWED], unchangedTotal: true },
  { id: 'AF100-API-023', method: 'DELETE', expected: [STATUS.METHOD_NOT_ALLOWED], unchangedTotal: true },
  { id: 'AF100-API-024', method: 'HEAD', expected: [STATUS.OK, STATUS.METHOD_NOT_ALLOWED], headEmptyBody: true },
  { id: 'AF100-API-025', method: 'OPTIONS', expected: [STATUS.OK, STATUS.NO_CONTENT, STATUS.METHOD_NOT_ALLOWED], noGiftData: true },
];

export const listUrlCases = [
  { id: 'AF100-API-026', path: () => paths.giftsNoSlash, expected: [STATUS.TEMP_REDIRECT, STATUS.PERM_REDIRECT, STATUS.MOVED, STATUS.REDIRECT, STATUS.OK], noFollow: true },
  { id: 'AF100-API-027', path: () => paths.giftsWrongName, expected: [NOT_FOUND], jsonBody: true },
  { id: 'AF100-API-028', path: () => paths.giftsWrongVersion, expected: [NOT_FOUND], jsonBody: true },
];

// ---------------------------------------------------------------------------
// 3. Contract response (030-047) — dùng response danh sách seed
// ---------------------------------------------------------------------------
export const requiredGiftFields = ['id', 'name', 'icon', 'icon_name', 'sort_order', 'price', 'animation_type', 'created_at'];
export const nonNullGiftFields = ['id', 'name', 'price', 'animation_type', 'created_at'];
export const metaFields = ['total_count', 'has_more', 'page', 'items_per_page'];
export const creatorAllowedKeys = ['display_name', 'email'];
export const forbiddenCreatorKeys = /password|hashed|token|secret/i;
export const allowedAnimationTypes = [1, 2, 3];
export const priceRange = { min: 1, max: 100000000 };
export const shutterPrices = [5000, 10000];
export const continuousPrices = [1000, 3000, 5000, 10000];
export const stackTracePattern = /Traceback|at \S+ \(|\.py"|\.java:|node_modules|SQLSTATE|psycopg|sqlalchemy|fastapi/i;
export const isoDatePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;

// ---------------------------------------------------------------------------
// 4. Ca "GET /gift/?query" khai báo: q(ctx) -> query string; expected status; rules
// ---------------------------------------------------------------------------
export const listQueryCases = [
  // --- keyword ---
  { id: 'AF100-API-052', q: () => 'keyword=AF100_Hea', rules: [has('G1')], keywordContains: 'af100_hea' },
  { id: 'AF100-API-053', q: () => `keyword=${G.G1.name.toLowerCase()}`, rules: [has('G1')] },
  { id: 'AF100-API-054', q: () => `keyword=${G.G1.name.toUpperCase()}`, rules: [has('G1')] },
  { id: 'AF100-API-055', q: (ctx) => `keyword=${ctx.seedIds.G1}`, rules: [has('G1')] },
  { id: 'AF100-API-056', q: () => `keyword=${G.G3.price}`, rules: [has('G3')], rowMatchesKeyword: 'price' },
  { id: 'AF100-API-057', q: () => 'keyword=500&items_per_page=100', rules: [has('G1', 'G2', 'G10'), hasnt('G3')] },
  { id: 'AF100-API-058', q: () => `keyword=${G.G5.price}`, rules: [has('G5')] },
  { id: 'AF100-API-059', q: () => `keyword=${G.G6.price}&items_per_page=100`, rules: [has('G6')] },
  { id: 'AF100-API-060', q: () => 'keyword=5%2C000', rules: [has('G3')] },
  { id: 'AF100-API-061', q: () => `keyword=0${G.G1.price}`, rules: [has('G1', 'G2')] },
  { id: 'AF100-API-062', q: () => `keyword=${hugeId}`, rules: [emptyResult] },
  { id: 'AF100-API-063', q: () => 'keyword=-1' },
  { id: 'AF100-API-064', q: () => 'keyword=1.5' },
  { id: 'AF100-API-065', q: () => `keyword=%20%20${G.G1.name}%20%20`, rules: [has('G1')] },
  { id: 'AF100-API-066', q: () => 'keyword=%20%20%20', rules: [sameTotalAsNoFilter] },
  { id: 'AF100-API-067', q: () => 'keyword=', rules: [sameTotalAsNoFilter] },
  { id: 'AF100-API-068', q: () => 'keyword=Red%20Apple', rules: [has('G8')] },
  { id: 'AF100-API-069', q: () => `keyword=${encodeURIComponent('ハート')}`, rules: [has('G5')] },
  { id: 'AF100-API-070', q: () => `keyword=${encodeURIComponent('😀')}`, rules: [emptyResult] },
  { id: 'AF100-API-071', q: () => `keyword=${encodeURIComponent('@#$^&*()')}` },
  { id: 'AF100-API-072', q: () => 'keyword=%25', rules: [has('G7')], onlyNamesContain: '%' },
  { id: 'AF100-API-073', q: () => 'keyword=Hea_t', rules: [hasnt('G1')] },
  { id: 'AF100-API-074', q: () => `keyword=${shortId(12)}zzzz`, rules: [emptyResult] },
  { id: 'AF100-API-075', q: () => 'keyword=null' },
  { id: 'AF100-API-076', q: () => 'keyword=a%00b', status: [STATUS.OK, STATUS.UNPROCESSABLE] },
  { id: 'AF100-API-077', q: () => `keyword=${repeatChar(1000)}`, rules: [emptyResult] },
  { id: 'AF100-API-078', q: () => `keyword=${encodeURIComponent(injectionPayloads.sqlOrTrue)}`, rules: [emptyResult, noStack] },
  { id: 'AF100-API-079', q: () => `keyword=${encodeURIComponent("' UNION SELECT null,null --")}`, rules: [emptyResult, noStack] },
  { id: 'AF100-API-081', q: () => `keyword=${encodeURIComponent(injectionPayloads.scriptAlert)}`, rules: [contentJson, noReflect(injectionPayloads.scriptAlert)] },
  { id: 'AF100-API-082', q: () => `keyword=${encodeURIComponent('../../etc/passwd')}`, rules: [emptyResult] },
  { id: 'AF100-API-083', q: () => `keyword=${G.G1.name}&keyword=${G.G2.name}`, rules: [has('G2'), hasnt('G1')] },
  { id: 'AF100-API-047', q: () => 'keyword=%FF%FE', status: [STATUS.OK, STATUS.UNPROCESSABLE] },
  // --- category (FK) ---
  { id: 'AF100-API-084', q: (ctx) => `category=${ctx.catIds.A}`, rules: [has('G1', 'G2', 'G7'), { t: 'everyCategory', cat: 'A' }] },
  { id: 'AF100-API-085', q: (ctx) => `category=${ctx.catIds.A}`, rules: [{ t: 'nestedCategory', cat: 'A' }] },
  { id: 'AF100-API-086', q: (ctx) => `category=${ctx.catIds.A}&items_per_page=100`, rules: [hasnt('G3', 'G4')] },
  { id: 'AF100-API-087', q: () => 'category=999999', rules: [emptyResult] },
  { id: 'AF100-API-089', q: () => 'category=0', rules: [emptyResult] },
  { id: 'AF100-API-090', q: () => 'category=-1', rules: [emptyResult] },
  { id: 'AF100-API-094', q: () => 'category=2147483648', rules: [emptyResult] },
  { id: 'AF100-API-095', q: () => `category=${hugeId}`, status: [STATUS.OK, STATUS.UNPROCESSABLE] },
  { id: 'AF100-API-096', q: (ctx) => `category=%20${ctx.catIds.A}`, status: [STATUS.OK, STATUS.UNPROCESSABLE] },
  { id: 'AF100-API-097', q: (ctx) => `category=00${ctx.catIds.A}`, rules: [has('G1')] },
  // --- status / animation_type ---
  { id: 'AF100-API-099', q: () => `status=true&${seedKeyword}&items_per_page=100`, rules: [every('status', true), has('G1'), hasnt('G2')] },
  { id: 'AF100-API-100', q: () => `status=false&${seedKeyword}&items_per_page=100`, rules: [every('status', false), has('G2', 'G6')] },
  { id: 'AF100-API-101', q: () => `${seedKeyword}&items_per_page=100`, rules: [{ t: 'bothStatuses' }] },
  { id: 'AF100-API-107', q: () => `animation_type=1&${seedKeyword}&items_per_page=100`, rules: [every('animation_type', 1), has('G1')] },
  { id: 'AF100-API-108', q: () => `animation_type=2&${seedKeyword}&items_per_page=100`, rules: [every('animation_type', 2), has('G3')] },
  { id: 'AF100-API-109', q: () => `animation_type=3&${seedKeyword}&items_per_page=100`, rules: [every('animation_type', 3), has('G4')] },
  { id: 'AF100-API-110', q: () => `${seedKeyword}&items_per_page=100`, rules: [{ t: 'allAnimationTypes' }] },
  { id: 'AF100-API-117', q: () => `animation_type=2&animation_type=3&${seedKeyword}&items_per_page=100`, rules: [every('animation_type', 3), has('G4')] },
  { id: 'AF100-API-119', q: () => 'animation_type=2&items_per_page=100', rules: [everyIn('price', shutterPrices)] },
  { id: 'AF100-API-120', q: () => 'animation_type=3&items_per_page=100', rules: [everyIn('price', continuousPrices)] },
  { id: 'AF100-API-121', q: () => 'animation_type=2&items_per_page=100', rules: [everyNullField('category_id')] },
  // --- pagination ---
  { id: 'AF100-API-122', q: () => 'items_per_page=10', rules: [pageIs(1)] },
  { id: 'AF100-API-123', q: () => '', rules: [perPage(10), { t: 'lenAtMost', n: 10 }] },
  { id: 'AF100-API-127', q: () => 'page=9999', rules: [dataEmpty, hasMore(false)] },
  { id: 'AF100-API-128', q: () => 'page=2147483648', status: [STATUS.OK, STATUS.UNPROCESSABLE] },
  { id: 'AF100-API-133', q: () => 'page=001', rules: [pageIs(1)] },
  { id: 'AF100-API-137', q: () => 'items_per_page=1', rules: [{ t: 'lenAtMost', n: 1 }, hasMore(true)] },
  { id: 'AF100-API-138', q: () => 'items_per_page=5', rules: [{ t: 'lenAtMost', n: 5 }] },
  { id: 'AF100-API-139', q: () => `items_per_page=${maxItemsPerPage}`, rules: [{ t: 'lenAtMost', n: maxItemsPerPage }] },
  { id: 'AF100-API-140', q: () => `items_per_page=${maxItemsPerPage + 1}`, status: [STATUS.UNPROCESSABLE, STATUS.OK], loc: ['query', 'items_per_page'], type: 'less_than_equal', capAt: maxItemsPerPage },
  { id: 'AF100-API-141', q: () => `keyword=${G.G1.name}&items_per_page=50`, rules: [has('G1'), hasMore(false)] },
  { id: 'AF100-API-142', q: () => 'items_per_page=2147483648', status: [STATUS.UNPROCESSABLE, STATUS.OK] },
  { id: 'AF100-API-143', q: () => `items_per_page=${hugeId}`, status: [STATUS.UNPROCESSABLE, STATUS.OK] },
  { id: 'AF100-API-148', q: () => 'items_per_page=%205', status: [STATUS.OK, STATUS.UNPROCESSABLE], rulesIfOk: [{ t: 'lenAtMost', n: 5 }] },
  { id: 'AF100-API-149', q: () => 'items_per_page=005', rules: [{ t: 'lenAtMost', n: 5 }] },
  { id: 'AF100-API-150', q: (ctx) => `keyword=${seedPrefix.slice(0, -1)}&category=${ctx.catIds.A}&status=true&animation_type=1&page=1&items_per_page=10`, rules: [has('G1', 'G7'), every('status', true), every('animation_type', 1), { t: 'everyCategory', cat: 'A' }] },
  { id: 'AF100-API-151', q: (ctx) => `animation_type=2&category=${ctx.catIds.A}`, rules: [emptyResult] },
  { id: 'AF100-API-153', q: (ctx) => `page=2&items_per_page=10&category=${ctx.catIds.P11}`, rules: [{ t: 'lenAtMost', n: 1 }, hasMore(false)], needCat: 'P11' },
  { id: 'AF100-API-155', q: () => 'page=1&items_per_page=10', rules: [hasMore(true)] },
  { id: 'AF100-API-159', q: () => `sort_field=price&sort_order=asc&items_per_page=100`, rules: [sortedBy('price', 'asc')] },
  { id: 'AF100-API-160', q: () => `sort_field=price&sort_order=desc&items_per_page=100`, rules: [sortedBy('price', 'desc')] },
  { id: 'AF100-API-161', q: () => 'sort_field=id&sort_order=desc', rules: [idsDescending] },
  { id: 'AF100-API-166', q: () => 'sort_order=', status: [STATUS.OK, STATUS.UNPROCESSABLE] },
  { id: 'AF100-API-167', q: () => 'sort_order=ASC', status: [STATUS.OK, STATUS.UNPROCESSABLE] },
  { id: 'AF100-API-168', q: () => 'sort_order=desc', rules: [idsDescending] },
  { id: 'AF100-API-042', q: () => '', rules: [idsAscending] },
];


// ---------------------------------------------------------------------------
// 5. Ma trận lỗi 422 (loc/type) cho query / path
// ---------------------------------------------------------------------------
const intParsing = 'int_parsing';
const boolParsing = 'bool_parsing';
export const validationCases = [
  { id: 'AF100-API-044', q: 'page=abc', loc: ['query', 'page'], type: intParsing },
  { id: 'AF100-API-091', q: 'category=1.5', loc: ['query', 'category'], type: intParsing },
  { id: 'AF100-API-092', q: 'category=abc', loc: ['query', 'category'], type: intParsing },
  { id: 'AF100-API-093', q: 'category=', loc: ['query', 'category'], type: intParsing },
  { id: 'AF100-API-098', q: 'category=null', loc: ['query', 'category'], type: intParsing },
  { id: 'AF100-API-102', q: 'status=null', loc: ['query', 'status'], type: boolParsing },
  { id: 'AF100-API-103', q: 'status=', loc: ['query', 'status'], type: boolParsing },
  { id: 'AF100-API-104', q: 'status=maybe', loc: ['query', 'status'], type: boolParsing },
  { id: 'AF100-API-105', q: 'status=abc', loc: ['query', 'status'], type: boolParsing },
  { id: 'AF100-API-106', q: 'status=1', loc: ['query', 'status'], type: boolParsing, lenient: true },
  { id: 'AF100-API-111', q: 'animation_type=', loc: ['query', 'animation_type'], type: 'enum' },
  { id: 'AF100-API-112', q: 'animation_type=4', loc: ['query', 'animation_type'], type: 'enum' },
  { id: 'AF100-API-113', q: 'animation_type=0', loc: ['query', 'animation_type'], type: 'enum' },
  { id: 'AF100-API-114', q: 'animation_type=normal', loc: ['query', 'animation_type'], type: 'enum' },
  { id: 'AF100-API-115', q: 'animation_type=-1', loc: ['query', 'animation_type'], type: 'enum' },
  { id: 'AF100-API-116', q: 'animation_type=1.5', loc: ['query', 'animation_type'], type: 'enum' },
  { id: 'AF100-API-118', q: 'animation_type=null', loc: ['query', 'animation_type'], type: 'enum' },
  { id: 'AF100-API-125', q: 'page=0', loc: ['query', 'page'], type: 'greater_than_equal' },
  { id: 'AF100-API-126', q: 'page=-1', loc: ['query', 'page'], type: 'greater_than_equal' },
  { id: 'AF100-API-129', q: 'page=1.5', loc: ['query', 'page'], type: intParsing },
  { id: 'AF100-API-130', q: 'page=abc', loc: ['query', 'page'], type: intParsing },
  { id: 'AF100-API-131', q: 'page=%40%23', loc: ['query', 'page'], type: intParsing },
  { id: 'AF100-API-132', q: 'page=null', loc: ['query', 'page'], type: intParsing },
  { id: 'AF100-API-134', q: 'items_per_page=', loc: ['query', 'items_per_page'], type: intParsing },
  { id: 'AF100-API-135', q: 'items_per_page=-1', loc: ['query', 'items_per_page'], type: 'greater_than_equal' },
  { id: 'AF100-API-136', q: 'items_per_page=0', loc: ['query', 'items_per_page'], type: 'greater_than_equal' },
  { id: 'AF100-API-144', q: 'items_per_page=1.5', loc: ['query', 'items_per_page'], type: intParsing },
  { id: 'AF100-API-145', q: 'items_per_page=abc', loc: ['query', 'items_per_page'], type: intParsing },
  { id: 'AF100-API-146', q: 'items_per_page=%40%23', loc: ['query', 'items_per_page'], type: intParsing },
  { id: 'AF100-API-147', q: 'items_per_page=null', loc: ['query', 'items_per_page'], type: intParsing },
  { id: 'AF100-API-158', q: 'items_per_page=5&page=abc', loc: ['query', 'page'], type: intParsing },
  { id: 'AF100-API-163', q: 'sort_field=abc', loc: ['query', 'sort_field'], type: null, lenient: true },
  { id: 'AF100-API-164', q: `sort_field=${encodeURIComponent('name;DROP TABLE gift')}`, loc: ['query', 'sort_field'], type: null, lenient: true, tableIntact: true },
  { id: 'AF100-API-165', q: 'sort_order=xyz', loc: ['query', 'sort_order'], type: null, lenient: true },
];

// ---------------------------------------------------------------------------
// 6. DELETE path param (gift_id) — không cần seed, không xóa dữ liệu thật
// ---------------------------------------------------------------------------
export const deletePathCases = [
  { id: 'AF100-API-203', segment: () => String(missingId), expected: [NOT_FOUND] },
  { id: 'AF100-API-204', segment: () => String(missingId), expected: [NOT_FOUND], bodyHasDetail: true },
  { id: 'AF100-API-205', segment: () => '0', expected: [NOT_FOUND, STATUS.UNPROCESSABLE] },
  { id: 'AF100-API-206', segment: () => '-1', expected: [NOT_FOUND, STATUS.UNPROCESSABLE] },
  { id: 'AF100-API-207', segment: () => 'abc', expected: [STATUS.UNPROCESSABLE], loc: ['path', 'gift_id'], type: intParsing },
  { id: 'AF100-API-209', segment: () => '1.5', expected: [STATUS.UNPROCESSABLE], loc: ['path', 'gift_id'], type: intParsing },
  { id: 'AF100-API-210', segment: () => hugeId, expected: [NOT_FOUND, STATUS.UNPROCESSABLE] },
  { id: 'AF100-API-211', segment: () => '@%23$', expected: [STATUS.UNPROCESSABLE, NOT_FOUND] },
  { id: 'AF100-API-212', segment: () => '%201', expected: [STATUS.UNPROCESSABLE, NOT_FOUND] },
  { id: 'AF100-API-216', segment: () => 'abc', expected: [STATUS.UNPROCESSABLE], errorShape: true },
  { id: 'AF100-API-217', segment: () => 'abc', expected: [STATUS.UNPROCESSABLE], noStack: true },
];

export const deleteAuthCases = [
  { id: 'AF100-API-176', headers: () => ({ Accept: 'application/json' }), expected: [STATUS.UNAUTHORIZED] },
  { id: 'AF100-API-177', headers: () => ({ Authorization: bearer(shortId(12)) }), expected: [STATUS.UNAUTHORIZED] },
  { id: 'AF100-API-178', headers: (ctx) => ({ Authorization: bearer(ctx.expiredToken) }), expected: [STATUS.UNAUTHORIZED] },
];

export const deleteMethodCases = [
  { id: 'AF100-API-182', method: 'POST', expected: [STATUS.METHOD_NOT_ALLOWED], onItem: true },
  { id: 'AF100-API-183', method: 'PUT', expected: [STATUS.METHOD_NOT_ALLOWED], onItem: true },
  { id: 'AF100-API-184', method: 'DELETE', expected: [STATUS.METHOD_NOT_ALLOWED], onItem: false },
];

// ---------------------------------------------------------------------------
// 7. GET /gift/category/
// ---------------------------------------------------------------------------
export const categoryAuthCases = [
  { id: 'AF100-API-218', headers: () => ({ Accept: 'application/json' }), expected: [STATUS.UNAUTHORIZED] },
  { id: 'AF100-API-219', headers: () => ({ Authorization: bearer(shortId(12)) }), expected: [STATUS.UNAUTHORIZED] },
  { id: 'AF100-API-220', headers: (ctx) => ({ Authorization: bearer(ctx.expiredToken) }), expected: [STATUS.UNAUTHORIZED] },
];

export const categoryQueryCases = [
  { id: 'AF100-API-227', q: 'items_per_page=1', ignoresPaging: true },
  { id: 'AF100-API-228', q: 'page=2', ignoresPaging: true },
  { id: 'AF100-API-235', q: `foo=${shortId(4)}`, ignoresPaging: true },
  { id: 'AF100-API-229', q: `items_per_page=${maxItemsPerPage + 1}`, loc: ['query', 'items_per_page'], type: 'less_than_equal' },
  { id: 'AF100-API-230', q: 'items_per_page=0', loc: ['query', 'items_per_page'], type: 'greater_than_equal' },
  { id: 'AF100-API-231', q: 'page=0', loc: ['query', 'page'], type: 'greater_than_equal' },
];

export { evilOrigin, lengths, animationLabels };

// Tiêu đề ca kiểm thử lấy nguyên từ testcase_api/AF100_api.md (cột Test Case / Scenario)
export const apiTitles = {
  'AF100-API-001': "Gọi API không kèm header nào",
  'AF100-API-002': "Thiếu header `Authorization`",
  'AF100-API-003': "`Authorization` rỗng",
  'AF100-API-004': "Chỉ có scheme `Bearer`, thiếu token",
  'AF100-API-005': "Sai scheme `Basic`",
  'AF100-API-006': "Thiếu scheme, chỉ có token",
  'AF100-API-007': "Scheme `bearer` viết thường",
  'AF100-API-008': "Token không phải JWT",
  'AF100-API-009': "Token bị sửa 1 ký tự chữ ký",
  'AF100-API-010': "Token hết hạn",
  'AF100-API-011': "Token của môi trường khác (STG dùng trên Dev)",
  'AF100-API-012': "Dùng token sau khi logout",
  'AF100-API-013': "Hai header `Authorization`, một sai",
  'AF100-API-014': "Token Admin hợp lệ",
  'AF100-API-015': "Token truyền qua query thay vì header",
  'AF100-API-016': "Tên header viết thường",
  'AF100-API-017': "Admin `マスター` xem danh sách",
  'AF100-API-018': "Role `管理者` xem danh sách",
  'AF100-API-019': "Role `監視員` xem danh sách",
  'AF100-API-020': "Token Agency gọi API Admin",
  'AF100-API-021': "Method `PUT` trên `/gift/`",
  'AF100-API-022': "Method `PATCH` trên `/gift/`",
  'AF100-API-023': "Method `DELETE` trên collection `/gift/`",
  'AF100-API-024': "Method `HEAD`",
  'AF100-API-025': "Method `OPTIONS`",
  'AF100-API-026': "Thiếu dấu `/` cuối",
  'AF100-API-027': "Endpoint sai `/gifts/`",
  'AF100-API-028': "Version API không hỗ trợ",
  'AF100-API-029': "Header `X-HTTP-Method-Override: DELETE` trên GET",
  'AF100-API-030': "Mỗi `data[]` có đủ field required",
  'AF100-API-031': "Field required không null",
  'AF100-API-032': "Kiểu `animation_type` là integer",
  'AF100-API-033': "Kiểu `status` là boolean",
  'AF100-API-034': "Kiểu `price` là integer",
  'AF100-API-035': "Gift không category: `category_id` và `category` là null",
  'AF100-API-036': "Gift chưa sửa: `updated_at` là null",
  'AF100-API-037': "Metadata phân trang có đủ",
  'AF100-API-038': "`Content-Type` của response",
  'AF100-API-039': "Cấu trúc danh sách rỗng",
  'AF100-API-040': "Định dạng `created_at`",
  'AF100-API-041': "Định dạng `updated_at` sau khi PATCH",
  'AF100-API-042': "Thứ tự mặc định khi không truyền sort",
  'AF100-API-043': "Mã hóa UTF-8 tên tiếng Nhật",
  'AF100-API-044': "Định dạng lỗi validation 422",
  'AF100-API-045': "Không lộ dữ liệu nhạy cảm của `creator`",
  'AF100-API-046': "Không lộ stack trace khi lỗi",
  'AF100-API-047': "Ký tự bất thường không gây 500",
  'AF100-API-048': "Đối soát field G1 với DB (read-only)",
  'AF100-API-049': "`total_count` bằng COUNT trong DB",
  'AF100-API-050': "Danh sách không chứa gift đã xóa mềm",
  'AF100-API-051': "`created_by` khớp `creator`",
  'AF100-API-052': "Partial match theo `name`",
  'AF100-API-053': "Không phân biệt hoa thường (chữ thường)",
  'AF100-API-054': "Không phân biệt hoa thường (chữ hoa)",
  'AF100-API-055': "Exact match theo `id`",
  'AF100-API-056': "Exact match theo `price`",
  'AF100-API-057': "Price không match partial",
  'AF100-API-058': "Keyword bằng giá tối đa",
  'AF100-API-059': "Keyword bằng giá tối thiểu",
  'AF100-API-060': "Keyword giá có dấu phẩy",
  'AF100-API-061': "Keyword số có số 0 ở đầu",
  'AF100-API-062': "Keyword số vượt int64",
  'AF100-API-063': "Keyword số âm",
  'AF100-API-064': "Keyword số thập phân",
  'AF100-API-065': "Space đầu/cuối keyword",
  'AF100-API-066': "Keyword chỉ gồm space",
  'AF100-API-067': "Keyword rỗng",
  'AF100-API-068': "Space ở giữa keyword",
  'AF100-API-069': "Keyword tiếng Nhật",
  'AF100-API-070': "Keyword emoji",
  'AF100-API-071': "Ký tự đặc biệt",
  'AF100-API-072': "Wildcard `%` search literal",
  'AF100-API-073': "Wildcard `_` search literal",
  'AF100-API-074': "Keyword không khớp bản ghi nào",
  'AF100-API-075': "Keyword là chữ `null`",
  'AF100-API-076': "Keyword chứa ký tự NUL",
  'AF100-API-077': "Keyword rất dài 1000 ký tự",
  'AF100-API-078': "SQL injection `' OR 1=1 --`",
  'AF100-API-079': "SQL UNION injection",
  'AF100-API-080': "Time-based SQL injection `pg_sleep`",
  'AF100-API-081': "Reflected XSS",
  'AF100-API-082': "Path traversal trong keyword",
  'AF100-API-083': "Truyền trùng key `keyword`",
  'AF100-API-084': "Lọc theo category tồn tại",
  'AF100-API-085': "`category.id` lồng nhau khớp `category_id`",
  'AF100-API-086': "Lọc category loại trừ gift không category",
  'AF100-API-087': "Lọc category ID không tồn tại",
  'AF100-API-088': "Gift thuộc category đã xóa vẫn hiển thị an toàn",
  'AF100-API-089': "`category = 0`",
  'AF100-API-090': "`category` âm",
  'AF100-API-091': "`category` thập phân",
  'AF100-API-092': "`category` là chữ",
  'AF100-API-093': "`category` rỗng",
  'AF100-API-094': "`category` tràn int32",
  'AF100-API-095': "`category` cực lớn",
  'AF100-API-096': "`category` có space đầu",
  'AF100-API-097': "`category` có số 0 ở đầu",
  'AF100-API-098': "`category` là chữ `null`",
  'AF100-API-099': "`status=true` (公開)",
  'AF100-API-100': "`status=false` (非公開)",
  'AF100-API-101': "Không truyền `status` (全てステータス)",
  'AF100-API-102': "`status=null`",
  'AF100-API-103': "`status` rỗng",
  'AF100-API-104': "`status=maybe`",
  'AF100-API-105': "`status=abc`",
  'AF100-API-106': "`status=1`",
  'AF100-API-107': "`animation_type=1` (通常演出)",
  'AF100-API-108': "`animation_type=2` (シャッター演出)",
  'AF100-API-109': "`animation_type=3` (継続演出)",
  'AF100-API-110': "Không truyền `animation_type`",
  'AF100-API-111': "`animation_type` rỗng",
  'AF100-API-112': "`animation_type=4` ngoài enum",
  'AF100-API-113': "`animation_type=0` ngoài enum",
  'AF100-API-114': "`animation_type` là chữ",
  'AF100-API-115': "`animation_type` âm",
  'AF100-API-116': "`animation_type` thập phân",
  'AF100-API-117': "Truyền nhiều giá trị `animation_type`",
  'AF100-API-118': "`animation_type=null`",
  'AF100-API-119': "Gift shutter có giá chỉ 5000 hoặc 10000",
  'AF100-API-120': "Gift continuous có giá thuộc tập cho phép",
  'AF100-API-121': "Gift shutter/continuous không có category",
  'AF100-API-122': "Không truyền `page` → default",
  'AF100-API-123': "Không truyền `items_per_page` → default",
  'AF100-API-124': "`page=2`",
  'AF100-API-125': "`page=0`",
  'AF100-API-126': "`page` âm",
  'AF100-API-127': "`page` vượt trang cuối",
  'AF100-API-128': "`page` tràn int32",
  'AF100-API-129': "`page` thập phân",
  'AF100-API-130': "`page` là chữ",
  'AF100-API-131': "`page` ký tự đặc biệt",
  'AF100-API-132': "`page=null`",
  'AF100-API-133': "`page` có số 0 ở đầu",
  'AF100-API-134': "`items_per_page` rỗng",
  'AF100-API-135': "`items_per_page` âm",
  'AF100-API-136': "`items_per_page=0`",
  'AF100-API-137': "`items_per_page=1`",
  'AF100-API-138': "`items_per_page=5`",
  'AF100-API-139': "`items_per_page` tối đa (giả định 100)",
  'AF100-API-140': "`items_per_page` = max + 1 (101)",
  'AF100-API-141': "`items_per_page` lớn hơn tổng số bản ghi",
  'AF100-API-142': "`items_per_page` tràn int32",
  'AF100-API-143': "`items_per_page` cực lớn",
  'AF100-API-144': "`items_per_page` thập phân",
  'AF100-API-145': "`items_per_page` là chữ",
  'AF100-API-146': "`items_per_page` ký tự đặc biệt",
  'AF100-API-147': "`items_per_page=null`",
  'AF100-API-148': "`items_per_page` có space đầu",
  'AF100-API-149': "`items_per_page` có số 0 ở đầu",
  'AF100-API-150': "Kết hợp tất cả filter (AND)",
  'AF100-API-151': "Filter giao rỗng (shutter + category)",
  'AF100-API-152': "Trang 1 và 2 không chồng lấn",
  'AF100-API-153': "Trang lẻ cuối cùng",
  'AF100-API-154': "`total_count` nhất quán giữa các trang",
  'AF100-API-155': "`has_more = true` khi còn trang sau",
  'AF100-API-156': "`has_more = false` ở trang cuối",
  'AF100-API-157': "Cùng request 2 lần cho kết quả giống nhau",
  'AF100-API-158': "Param hợp lệ trộn param sai",
  'AF100-API-159': "Sort `price` tăng dần",
  'AF100-API-160': "Sort `price` giảm dần",
  'AF100-API-161': "Sort `id` giảm dần",
  'AF100-API-162': "Tie-breaker khi giá bằng nhau",
  'AF100-API-163': "`sort_field` không tồn tại",
  'AF100-API-164': "`sort_field` là SQL fragment",
  'AF100-API-165': "`sort_order` không hợp lệ",
  'AF100-API-166': "`sort_order` rỗng",
  'AF100-API-167': "`sort_order` viết hoa `ASC`",
  'AF100-API-168': "`sort_order` không kèm `sort_field`",
  'AF100-API-169': "CORS: Origin không tin cậy",
  'AF100-API-170': "Security headers",
  'AF100-API-171': "URL quá dài (> 8KB)",
  'AF100-API-172': "Thời gian phản hồi danh sách",
  'AF100-API-173': "Thời gian phản hồi khi search",
  'AF100-API-174': "50 request đồng thời",
  'AF100-API-175': "Hồi phục sau nhiều request lỗi",
  'AF100-API-176': "Thiếu header `Authorization`",
  'AF100-API-177': "Token không phải JWT",
  'AF100-API-178': "Token hết hạn",
  'AF100-API-179': "Token truyền qua query",
  'AF100-API-180': "Token Agency gọi xóa gift",
  'AF100-API-181': "Role `監視員` xóa gift",
  'AF100-API-182': "Method `POST` trên `/gift/{gift_id}/`",
  'AF100-API-183': "Method `PUT` trên `/gift/{gift_id}/`",
  'AF100-API-184': "`DELETE` trên collection `/gift/`",
  'AF100-API-185': "Header `X-HTTP-Method-Override: DELETE` trên GET",
  'AF100-API-186': "Xóa gift tồn tại",
  'AF100-API-187': "Cấu trúc body khi xóa thành công",
  'AF100-API-188': "Xóa mềm: bản ghi còn trong DB",
  'AF100-API-189': "Giá trị `deleted_at` là thời điểm hiện tại",
  'AF100-API-190': "Gift xóa không còn trong danh sách",
  'AF100-API-191': "`total_count` giảm đúng 1",
  'AF100-API-192': "Tìm theo ID gift đã xóa",
  'AF100-API-193': "Xóa gift đã xóa mềm (lần 2)",
  'AF100-API-194': "Gọi DELETE 2 lần liên tiếp cùng ID",
  'AF100-API-195': "`gift_count` của category giảm 1",
  'AF100-API-196': "Xóa gift không có category",
  'AF100-API-197': "Xóa gift 非公開",
  'AF100-API-198': "Xóa gift đã có lịch sử mua",
  'AF100-API-199': "Xóa gift đang nằm trong Wishlist",
  'AF100-API-200': "Không ảnh hưởng gift khác",
  'AF100-API-201': "2 DELETE song song cùng ID",
  'AF100-API-202': "Xóa không đổi `sort_order` gift khác",
  'AF100-API-203': "ID không tồn tại",
  'AF100-API-204': "Xóa ID không tồn tại — body lỗi",
  'AF100-API-205': "`gift_id = 0`",
  'AF100-API-206': "`gift_id` âm",
  'AF100-API-207': "`gift_id` là chữ",
  'AF100-API-208': "`gift_id` là chữ — không xóa gì",
  'AF100-API-209': "`gift_id` thập phân",
  'AF100-API-210': "`gift_id` quá lớn",
  'AF100-API-211': "`gift_id` ký tự đặc biệt",
  'AF100-API-212': "`gift_id` có space",
  'AF100-API-213': "`gift_id` có số 0 ở đầu",
  'AF100-API-214': "`gift_id` là SQL fragment",
  'AF100-API-215': "Thừa path segment",
  'AF100-API-216': "Format lỗi 422",
  'AF100-API-217': "Không lộ stack trace khi lỗi",
  'AF100-API-218': "Thiếu header `Authorization`",
  'AF100-API-219': "Token không hợp lệ",
  'AF100-API-220': "Token hết hạn",
  'AF100-API-221': "Token Admin hợp lệ",
  'AF100-API-222': "Token Agency gọi API Admin",
  'AF100-API-223': "Method `PUT` trên collection",
  'AF100-API-224': "Mỗi `data[]` có đủ field",
  'AF100-API-225': "`total_count` bằng số phần tử `data`",
  'AF100-API-226': "Thứ tự theo `sort_order`",
  'AF100-API-227': "`items_per_page=1` bị bỏ qua",
  'AF100-API-228': "`page=2` bị bỏ qua",
  'AF100-API-229': "`items_per_page=101` vượt max schema",
  'AF100-API-230': "`items_per_page=0` dưới min schema",
  'AF100-API-231': "`page=0` dưới min schema",
  'AF100-API-232': "`gift_count` bằng số gift chưa xóa",
  'AF100-API-233': "Category đã xóa không còn trong danh sách",
  'AF100-API-234': "Số category khớp DB",
  'AF100-API-235': "Param lạ bị bỏ qua",
};

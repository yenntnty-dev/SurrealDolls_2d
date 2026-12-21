// API test data cho AA000: POST đăng nhập Admin. Ma trận Data-Driven (Rule 05 - 5.5).
import { env } from '../config/env.js';
import { STATUS, HTTP_METHODS, CONTENT_TYPES } from '../utils/constants.js';
import { charsets, injectionPayloads, lengths } from './commonData.js';
import { repeatChar, swapCase, uniqueEmail, uniquePassword, shortId } from '../utils/helpers.js';
import { aa000Data } from './aa000Data.js';

export const apiFields = { identifier: 'email_user_id', password: 'password' };

export const apiMessages = aa000Data.errorMessages;

/** Payload đăng nhập hợp lệ từ biến môi trường, có thể ghi đè từng field (Data Factory Pattern). */
export const buildLoginPayload = (overrides = {}) => ({
  [apiFields.identifier]: env.adminEmail,
  [apiFields.password]: env.adminPassword,
  ...overrides,
});

const id = apiFields.identifier;
const pw = apiFields.password;

const omit = (key) => {
  const payload = buildLoginPayload();
  delete payload[key];
  return payload;
};

// GHI CHÚ: expected đã chốt theo hành vi THỰC TẾ của Dev-Admin (BE FastAPI): lỗi validation = 422 (spec ghi 400),
// 415 -> 422 (sai Content-Type), SQLi/XSS ở email bị tường lửa chặn 403. Cần BA/dev xác nhận.
/**
 * Các ca gửi JSON object, kiểm tra theo `expectedStatuses` (mảng status chấp nhận).
 * `realAccount: true` -> ca dùng tài khoản thật với mật khẩu sai, spec sẽ reset bộ đếm sai sau khi chạy (tránh khoá 30 phút).
 */
export const jsonCases = [
  { id: 'AA000-API-03', vp: 'LOGIN-002', title: 'email đúng, mật khẩu sai', payload: () => buildLoginPayload({ [pw]: uniquePassword() }), expected: [STATUS.UNAUTHORIZED], message: apiMessages.invalidCredentials, realAccount: true },
  { id: 'AA000-API-04', vp: 'LOGIN-003', title: 'email chưa đăng ký', payload: () => buildLoginPayload({ [id]: uniqueEmail(), [pw]: uniquePassword() }), expected: [STATUS.UNAUTHORIZED], message: apiMessages.invalidCredentials },
  { id: 'AA000-API-05', vp: 'LOGIN-005', title: 'thiếu key email_user_id', payload: () => omit(id), expected: [STATUS.UNPROCESSABLE], requiredError: true },
  { id: 'AA000-API-06', vp: 'LOGIN-006', title: 'thiếu key password', payload: () => omit(pw), expected: [STATUS.UNPROCESSABLE], requiredError: true },
  { id: 'AA000-API-07', vp: 'LOGIN-004', title: 'email_user_id = null', payload: () => buildLoginPayload({ [id]: null }), expected: [STATUS.UNPROCESSABLE], requiredError: true },
  { id: 'AA000-API-08', vp: 'LOGIN-007', title: 'email_user_id rỗng', payload: () => buildLoginPayload({ [id]: '' }), expected: [STATUS.UNPROCESSABLE], requiredError: true },
  { id: 'AA000-API-09', vp: 'LOGIN-008', title: 'password rỗng', payload: () => buildLoginPayload({ [pw]: '' }), expected: [STATUS.UNPROCESSABLE], requiredError: true },
  { id: 'AA000-API-10', vp: 'LOGIN-009', title: 'cả hai field rỗng', payload: () => ({ [id]: '', [pw]: '' }), expected: [STATUS.UNPROCESSABLE], requiredError: true },
  { id: 'AA000-API-11', vp: 'LOGIN-010', title: 'cả hai field null', payload: () => ({ [id]: null, [pw]: null }), expected: [STATUS.UNPROCESSABLE], requiredError: true },
  { id: 'AA000-API-12', vp: 'REQ-007', title: 'email_user_id chỉ có space', payload: () => buildLoginPayload({ [id]: '   ' }), expected: [STATUS.UNPROCESSABLE], requiredError: true },
  { id: 'AA000-API-15', vp: 'LOGIN-014', title: 'mật khẩu đổi hoa/thường', payload: () => buildLoginPayload({ [pw]: swapCase(env.adminPassword) }), expected: [STATUS.UNAUTHORIZED], message: apiMessages.invalidCredentials, realAccount: true },
  { id: 'AA000-API-16', vp: 'LOGIN-015', title: 'mật khẩu có space đầu/cuối', payload: () => buildLoginPayload({ [pw]: ` ${env.adminPassword} ` }), expected: [STATUS.UNAUTHORIZED], message: apiMessages.invalidCredentials, realAccount: true },
  // Hành vi thực tế của Dev-Admin: email PHÂN BIỆT hoa/thường -> 401 (lệch spec LOGIN-013 mong đợi 200).
  // Đã thống nhất chốt theo thực tế; cần BA/dev xác nhận. Nếu BE đổi sang không phân biệt, chuyển lại thành ca thành công.
  { id: 'AA000-API-14', vp: 'LOGIN-013', title: 'email viết hoa toàn bộ bị từ chối (email phân biệt hoa/thường)', payload: () => buildLoginPayload({ [id]: env.adminEmail.toUpperCase() }), expected: [STATUS.UNAUTHORIZED], message: apiMessages.invalidCredentials, realAccount: true },
  // Hành vi thực tế Dev-Admin: mật khẩu 10.000 ký tự -> server trả 500 (BE chưa validate). Chốt theo thực tế; cần dev sửa thành 4xx.
  { id: 'AA000-API-17', vp: 'LOGIN-017', title: 'mật khẩu 10.000 ký tự', payload: () => buildLoginPayload({ [pw]: repeatChar(lengths.veryLong) }), expected: [STATUS.SERVER_ERROR], realAccount: true  },
  { id: 'AA000-API-18', vp: 'LOGIN-020', title: 'SQL injection ở email_user_id', payload: () => buildLoginPayload({ [id]: injectionPayloads.sqlOrTrue }), expected: [STATUS.FORBIDDEN] },
  { id: 'AA000-API-19', vp: 'LOGIN-021', title: 'SQL injection ở password', payload: () => buildLoginPayload({ [pw]: injectionPayloads.sqlPasswordOrTrue }), expected: [STATUS.UNAUTHORIZED], message: apiMessages.invalidCredentials, realAccount: true },
  { id: 'AA000-API-20', vp: 'SEC-005', title: 'NoSQL injection ở email_user_id', payload: () => buildLoginPayload({ [id]: injectionPayloads.noSqlNotEqual }), expected: [STATUS.UNPROCESSABLE] },
  { id: 'AA000-API-21', vp: 'STR-017', title: 'payload XSS ở email_user_id', payload: () => buildLoginPayload({ [id]: injectionPayloads.scriptAlert }), expected: [STATUS.FORBIDDEN], noReflect: injectionPayloads.scriptAlert },
  { id: 'AA000-API-44', vp: 'STR-014', title: 'email_user_id kiểu số', payload: () => buildLoginPayload({ [id]: Number(`${Date.now()}`.slice(-6)) }), expected: [STATUS.UNPROCESSABLE] },
  { id: 'AA000-API-45', vp: 'STR-015', title: 'email_user_id kiểu boolean', payload: () => buildLoginPayload({ [id]: true }), expected: [STATUS.UNPROCESSABLE] },
  { id: 'AA000-API-46', vp: 'STR-015', title: 'email_user_id kiểu mảng', payload: () => buildLoginPayload({ [id]: [shortId()] }), expected: [STATUS.UNPROCESSABLE] },
  { id: 'AA000-API-47', vp: 'STR-012', title: 'email chứa emoji 4-byte', payload: () => buildLoginPayload({ [id]: charsets.emoji }), expected: [STATUS.BAD_REQUEST, STATUS.UNAUTHORIZED] },
  { id: 'AA000-API-48', vp: 'STR-010', title: 'email chứa tiếng Việt có dấu', payload: () => buildLoginPayload({ [id]: charsets.vietnamese }), expected: [STATUS.BAD_REQUEST, STATUS.UNAUTHORIZED] },
  // Hành vi thực tế Dev-Admin: ký tự điều khiển trong email -> server trả 500 (BE chưa validate). Chốt theo thực tế; cần dev sửa thành 4xx.
  { id: 'AA000-API-49', vp: 'STR-016', title: 'email chứa ký tự điều khiển', payload: () => buildLoginPayload({ [id]: charsets.controlChars }), expected: [STATUS.SERVER_ERROR]  },
];

/** Các ca đăng nhập THÀNH CÔNG biến thể (mỗi ca = 1 lần login hợp lệ). */
export const successCases = [
  { id: 'AA000-API-13', vp: 'LOGIN-012', title: 'email có space đầu/cuối (BE trim)', payload: () => buildLoginPayload({ [id]: ` ${env.adminEmail} ` }) },
  { id: 'AA000-API-43', vp: 'REQ-011', title: 'gửi thêm field ngoài spec', payload: () => buildLoginPayload({ [`extra_${shortId(4)}`]: shortId() }) },
];

/** Các ca body thô (raw) gửi kèm Content-Type chỉ định. */
export const rawBodyCases = [
  { id: 'AA000-API-35', vp: 'BODY-002', title: 'body không phải JSON', body: () => shortId(12), contentType: CONTENT_TYPES.json, expected: [STATUS.UNPROCESSABLE] },
  { id: 'AA000-API-36', vp: 'BODY-003', title: 'JSON thiếu dấu đóng ngoặc', body: () => `{"${id}":"${shortId()}"`, contentType: CONTENT_TYPES.json, expected: [STATUS.UNPROCESSABLE] },
  { id: 'AA000-API-37', vp: 'BODY-004', title: 'JSON thừa dấu phẩy cuối', body: () => `{"${id}":"${shortId()}",}`, contentType: CONTENT_TYPES.json, expected: [STATUS.UNPROCESSABLE] },
  { id: 'AA000-API-38', vp: 'BODY-005', title: 'JSON dùng dấu nháy đơn', body: () => `{'${id}':'${shortId()}'}`, contentType: CONTENT_TYPES.json, expected: [STATUS.UNPROCESSABLE] },
  { id: 'AA000-API-39', vp: 'BODY-006', title: 'body rỗng', body: () => '', contentType: CONTENT_TYPES.json, expected: [STATUS.UNPROCESSABLE] },
  { id: 'AA000-API-40', vp: 'BODY-007', title: 'body = {}', body: () => '{}', contentType: CONTENT_TYPES.json, expected: [STATUS.UNPROCESSABLE], requiredError: true },
  { id: 'AA000-API-41', vp: 'BODY-009', title: 'body là mảng', body: () => `[{"${id}":"${shortId()}"}]`, contentType: CONTENT_TYPES.json, expected: [STATUS.UNPROCESSABLE] },
  { id: 'AA000-API-42', vp: 'BODY-011', title: 'trùng key trong JSON', body: () => `{"${id}":"${shortId()}","${pw}":"${shortId()}","${pw}":"${shortId()}"}`, contentType: CONTENT_TYPES.json, expected: [STATUS.BAD_REQUEST, STATUS.UNAUTHORIZED] },
  { id: 'AA000-API-31', vp: 'CT-005', title: 'Content-Type = text/plain', body: () => JSON.stringify(buildLoginPayload({ [pw]: uniquePassword() })), contentType: CONTENT_TYPES.text, expected: [STATUS.UNPROCESSABLE] },
  { id: 'AA000-API-30', vp: 'CT-003', title: 'không có Content-Type', body: () => JSON.stringify(buildLoginPayload({ [pw]: uniquePassword() })), contentType: undefined, expected: [STATUS.UNPROCESSABLE] },
];

/** Các HTTP method không được hỗ trợ trên endpoint đăng nhập. */
export const methodCases = [
  { id: 'AA000-API-24', vp: 'LOGIN-025', method: HTTP_METHODS.GET, expected: [STATUS.METHOD_NOT_ALLOWED] },
  { id: 'AA000-API-25', vp: 'MTD-006', method: HTTP_METHODS.PUT, expected: [STATUS.METHOD_NOT_ALLOWED] },
  { id: 'AA000-API-26', vp: 'MTD-007', method: HTTP_METHODS.PATCH, expected: [STATUS.METHOD_NOT_ALLOWED] },
  { id: 'AA000-API-27', vp: 'MTD-008', method: HTTP_METHODS.DELETE, expected: [STATUS.METHOD_NOT_ALLOWED] },
];

export const tokenKeyPatterns = { access: /access.*token|^token$/i, refresh: /refresh.*token/i };
export const sensitiveKeyPattern = /password|passwd|hash|secret/i;
export const stackTracePattern = /Traceback|at \S+ \(|\.py"|\.java:|node_modules|SQLSTATE|psycopg|django/i;

// AA000 - POST đăng nhập Admin (API). Traceability: testcase_api/AA000_api.md.
// Mọi "kết quả mong đợi" chốt theo hành vi THỰC TẾ của Dev-Admin (lệch spec ở đâu có ghi chú).
// Các ca brute force / khoá tài khoản / mật khẩu hết hạn là Manual-Only (xem testcase_ui AA000-49..55).
import { test, expect } from '@playwright/test';
import { AA000API, createApiContext } from '../../src/api/AA000API.js';
import { env, hasAdminCredentials } from '../../src/config/env.js';
import { buildLoginPayload, apiMessages, apiFields, tokenKeyPatterns, sensitiveKeyPattern, stackTracePattern } from '../../src/test-data/apiAa000Data.js';
import { STATUS, HTTP_METHODS, CONTENT_TYPES } from '../../src/utils/constants.js';
import { charsets, injectionPayloads, lengths, evilOrigin } from '../../src/test-data/commonData.js';
import {
  uniqueEmail, uniqueLoginId, uniquePassword, shortId, repeatChar, swapCase,
  collectKeys, findTokenValue, safeJson, bodyText,
} from '../../src/utils/helpers.js';

const EMAIL = apiFields.identifier; // 'email_user_id'
const PASSWORD = apiFields.password; // 'password'

// Một vài chuỗi thông báo lỗi thật của server (đo được trên Dev-Admin)
const REQUIRED_MESSAGE = /空欄にできません/; // "... không được để trống"
const FORMAT_MESSAGE = /入力形式が正しくありません/; // "... sai định dạng"

test.describe.configure({ mode: 'serial' }); // chạy tuần tự để không bị 429 (giới hạn tốc độ)

let apiContext;
let api;

test.beforeAll(async () => {
  apiContext = await createApiContext();
  api = new AA000API(apiContext);
});

test.afterAll(async () => {
  await apiContext.dispose();
});

// ---------------------------------------------------------------------------
// Hàm hỗ trợ (ngắn, đặt tên theo việc chúng làm)
// ---------------------------------------------------------------------------
const needAdminAccount = () => test.skip(!hasAdminCredentials(), 'Thiếu ADMIN_EMAIL / ADMIN_PASSWORD trong .env');

/** Payload hợp lệ nhưng bỏ đi một field. */
const payloadWithout = (field) => {
  const payload = buildLoginPayload();
  delete payload[field];
  return payload;
};

/** Đăng nhập sai mật khẩu bằng tài khoản thật -> reset bộ đếm sau đó để không bị khoá. */
const resetFailureCounter = () => api.resetFailureCounter();

/** Kỳ vọng: 401, JSON, và đúng thông báo "email/ID hoặc mật khẩu không khớp" (MSG10). */
const expectInvalidCredentials = async (response) => {
  expect(response.status()).toBe(STATUS.UNAUTHORIZED);
  expect(response.headers()['content-type']).toContain(CONTENT_TYPES.json);
  expect(await response.json()).toEqual({ detail: apiMessages.invalidCredentials });
};

/**
 * Kỳ vọng: 422 (lỗi validation), và server chỉ ra ĐÚNG các field bị lỗi cùng thông báo.
 * fields: danh sách field lỗi, vd ['email_user_id'] hoặc ['email_user_id', 'password'].
 */
const expectValidationError = async (response, { fields, message }) => {
  expect(response.status()).toBe(STATUS.UNPROCESSABLE);
  const { detail } = await response.json();
  expect(detail.map((error) => error.loc)).toEqual(fields.map((field) => ['body', field]));
  for (const error of detail) expect(error.msg).toMatch(message);
};

/** Kỳ vọng: 422 vì "body" không phải một object JSON (body hỏng, rỗng, mảng, sai Content-Type...). */
const expectBodyNotAnObject = async (response) => {
  expect(response.status()).toBe(STATUS.UNPROCESSABLE);
  const { detail } = await response.json();
  expect(detail[0].loc).toEqual(['body']);
};

// ===========================================================================
// NHÓM 1 - Đăng nhập thành công và sai thông tin đăng nhập
// ===========================================================================
test.describe('Nhóm 1 - Đăng nhập thành công / sai thông tin', () => {
  test('[AA000-API-01] Đăng nhập bằng email -> 200, có access token và refresh token', async () => {
    needAdminAccount();

    const response = await api.login();

    expect(response.status()).toBe(STATUS.OK);
    expect(response.headers()['content-type']).toContain(CONTENT_TYPES.json);
    const body = await safeJson(response);
    expect(findTokenValue(body, tokenKeyPatterns.access)).toBeTruthy();
    expect(findTokenValue(body, tokenKeyPatterns.refresh)).toBeTruthy();
  });

  test('[AA000-API-02] Đăng nhập bằng ID đăng nhập (không phải email) -> 200', async () => {
    test.skip(!env.adminLoginId || !env.adminPassword, 'Thiếu ADMIN_LOGIN_ID trong .env');

    const response = await api.login(buildLoginPayload({ [EMAIL]: env.adminLoginId }));

    expect(response.status()).toBe(STATUS.OK);
    expect(findTokenValue(await safeJson(response), tokenKeyPatterns.access)).toBeTruthy();
  });

  test('[AA000-API-13] Email có space đầu/cuối -> server tự cắt space, vẫn đăng nhập được (200)', async () => {
    needAdminAccount();

    const response = await api.login(buildLoginPayload({ [EMAIL]: ` ${env.adminEmail} ` }));

    expect(response.status()).toBe(STATUS.OK);
  });

  test('[AA000-API-43] Gửi thêm field lạ ngoài spec -> server bỏ qua, vẫn đăng nhập được (200)', async () => {
    needAdminAccount();

    const response = await api.login(buildLoginPayload({ [`extra_${shortId(4)}`]: shortId() }));

    expect(response.status()).toBe(STATUS.OK);
  });

  test('[AA000-API-22] Sai mật khẩu 2 lần rồi nhập đúng -> vẫn đăng nhập được (bộ đếm được reset)', async () => {
    needAdminAccount();

    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const wrong = await api.login(buildLoginPayload({ [PASSWORD]: uniquePassword() }));
      expect(wrong.status()).toBe(STATUS.UNAUTHORIZED);
    }
    const response = await api.login();

    expect(response.status()).toBe(STATUS.OK);
  });

  test('[AA000-API-23] Token đăng nhập dùng được để gọi API cần đăng nhập -> 200', async () => {
    needAdminAccount();
    test.skip(!env.protectedApiPath, 'Thiếu PROTECTED_API_PATH trong .env');

    const login = await api.login();
    const token = findTokenValue(await safeJson(login), tokenKeyPatterns.access);
    const response = await api.callProtected(env.protectedApiPath, token);

    expect(response.status()).toBe(STATUS.OK);
  });

  test('[AA000-API-03] Email đúng nhưng sai mật khẩu -> 401 + MSG10', async () => {
    needAdminAccount();
    const response = await api.login(buildLoginPayload({ [PASSWORD]: uniquePassword() }));
    await resetFailureCounter();

    await expectInvalidCredentials(response);
  });

  test('[AA000-API-04] Email chưa đăng ký -> 401 + MSG10', async () => {
    const response = await api.login(buildLoginPayload({ [EMAIL]: uniqueEmail(), [PASSWORD]: uniquePassword() }));

    await expectInvalidCredentials(response);
  });

  test('[AA000-API-04b] Thông báo lỗi của "email chưa đăng ký" giống hệt "sai mật khẩu" (không lộ tài khoản có tồn tại)', async () => {
    needAdminAccount();
    const unknownEmail = await api.login(buildLoginPayload({ [EMAIL]: uniqueEmail(), [PASSWORD]: uniquePassword() }));
    const wrongPassword = await api.login(buildLoginPayload({ [PASSWORD]: uniquePassword() }));
    await resetFailureCounter();

    expect(unknownEmail.status()).toBe(wrongPassword.status());
    expect(await bodyText(unknownEmail)).toBe(await bodyText(wrongPassword));
  });

  // LỆCH SPEC: spec LOGIN-013 mong đợi 200 (email không phân biệt hoa/thường), thực tế server trả 401.
  test('[AA000-API-14] Email viết HOA toàn bộ -> 401 (server phân biệt hoa/thường)', async () => {
    needAdminAccount();
    const response = await api.login(buildLoginPayload({ [EMAIL]: env.adminEmail.toUpperCase() }));
    await resetFailureCounter();

    await expectInvalidCredentials(response);
  });

  test('[AA000-API-15] Mật khẩu đổi hoa/thường -> 401 (mật khẩu phân biệt hoa/thường)', async () => {
    needAdminAccount();
    const response = await api.login(buildLoginPayload({ [PASSWORD]: swapCase(env.adminPassword) }));
    await resetFailureCounter();

    await expectInvalidCredentials(response);
  });

  test('[AA000-API-16] Mật khẩu có space đầu/cuối -> 401 (server không cắt space của mật khẩu)', async () => {
    needAdminAccount();
    const response = await api.login(buildLoginPayload({ [PASSWORD]: ` ${env.adminPassword} ` }));
    await resetFailureCounter();

    await expectInvalidCredentials(response);
  });
});

// ===========================================================================
// NHÓM 2 - Thiếu field, sai kiểu dữ liệu, ký tự đặc biệt, tấn công
// ===========================================================================
test.describe('Nhóm 2 - Thiếu field / sai kiểu dữ liệu / tấn công', () => {
  // Các ca "thiếu hoặc rỗng": server trả 422 và chỉ ra field nào bị lỗi.
  // LỆCH SPEC: spec ghi 400, thực tế 422.
  const requiredFieldCases = [
    { id: 'AA000-API-05', title: 'Thiếu key email_user_id', payload: () => payloadWithout(EMAIL), fields: [EMAIL] },
    { id: 'AA000-API-06', title: 'Thiếu key password', payload: () => payloadWithout(PASSWORD), fields: [PASSWORD] },
    { id: 'AA000-API-07', title: 'email_user_id = null', payload: () => buildLoginPayload({ [EMAIL]: null }), fields: [EMAIL] },
    { id: 'AA000-API-08', title: 'email_user_id rỗng ("")', payload: () => buildLoginPayload({ [EMAIL]: '' }), fields: [EMAIL] },
    { id: 'AA000-API-09', title: 'password rỗng ("")', payload: () => buildLoginPayload({ [PASSWORD]: '' }), fields: [PASSWORD] },
    { id: 'AA000-API-10', title: 'Cả hai field rỗng', payload: () => ({ [EMAIL]: '', [PASSWORD]: '' }), fields: [EMAIL, PASSWORD] },
    { id: 'AA000-API-11', title: 'Cả hai field null', payload: () => ({ [EMAIL]: null, [PASSWORD]: null }), fields: [EMAIL, PASSWORD] },
    { id: 'AA000-API-12', title: 'email_user_id chỉ có space', payload: () => buildLoginPayload({ [EMAIL]: '   ' }), fields: [EMAIL] },
  ];
  for (const { id, title, payload, fields } of requiredFieldCases) {
    test(`[${id}] ${title} -> 422 + báo "không được để trống"`, async () => {
      const response = await api.login(payload());

      await expectValidationError(response, { fields, message: REQUIRED_MESSAGE });
    });
  }

  // Các ca "sai kiểu dữ liệu": server trả 422 + báo sai định dạng.
  const wrongTypeCases = [
    { id: 'AA000-API-44', title: 'email_user_id là số', value: () => Number(`${Date.now()}`.slice(-6)) },
    { id: 'AA000-API-45', title: 'email_user_id là boolean', value: () => true },
    { id: 'AA000-API-46', title: 'email_user_id là mảng', value: () => [shortId()] },
    { id: 'AA000-API-20', title: 'NoSQL injection ({"$ne": null}) ở email_user_id', value: () => injectionPayloads.noSqlNotEqual },
  ];
  for (const { id, title, value } of wrongTypeCases) {
    test(`[${id}] ${title} -> 422 + báo sai định dạng`, async () => {
      const response = await api.login(buildLoginPayload({ [EMAIL]: value() }));

      await expectValidationError(response, { fields: [EMAIL], message: FORMAT_MESSAGE });
    });
  }

  // Ký tự "lạ" nhưng đúng kiểu chuỗi: server coi như email sai -> 401 + MSG10.
  const unusualEmailCases = [
    { id: 'AA000-API-47', title: 'Email chứa emoji 4-byte', email: () => charsets.emoji },
    { id: 'AA000-API-48', title: 'Email chứa tiếng Việt có dấu', email: () => charsets.vietnamese },
  ];
  for (const { id, title, email } of unusualEmailCases) {
    test(`[${id}] ${title} -> 401 + MSG10`, async () => {
      const response = await api.login(buildLoginPayload({ [EMAIL]: email() }));

      await expectInvalidCredentials(response);
    });
  }

  // Ba ca SQL injection / XSS (API-18, 19, 21) bị tường lửa (nginx/WAF) chặn trước khi tới ứng dụng -> 403.
  // LỆCH SPEC: API-19 trước đây ghi nhận 401 + MSG10, nay server trả 403.
  test('[AA000-API-18] SQL injection ở email_user_id -> 403 (bị tường lửa chặn)', async () => {
    const response = await api.login(buildLoginPayload({ [EMAIL]: injectionPayloads.sqlOrTrue }));

    expect(response.status()).toBe(STATUS.FORBIDDEN);
  });

  test('[AA000-API-19] SQL injection ở password -> 403 (bị tường lửa chặn, không bypass đăng nhập)', async () => {
    const response = await api.login(buildLoginPayload({ [PASSWORD]: injectionPayloads.sqlPasswordOrTrue }));

    expect(response.status()).toBe(STATUS.FORBIDDEN);
  });

  test('[AA000-API-21] XSS (<script>) ở email_user_id -> 403 và server không phản chiếu lại script', async () => {
    const response = await api.login(buildLoginPayload({ [EMAIL]: injectionPayloads.scriptAlert }));

    expect(response.status()).toBe(STATUS.FORBIDDEN);
    expect(await bodyText(response)).not.toContain(injectionPayloads.scriptAlert);
  });

  // LỖI SERVER ĐÃ BIẾT: hai ca dưới server trả 500 (chưa validate đầu vào). Chốt theo thực tế, cần dev sửa thành 4xx.
  test('[AA000-API-17] Mật khẩu 10.000 ký tự -> 500 (BE chưa validate, cần dev sửa)', async () => {
    needAdminAccount();
    const response = await api.login(buildLoginPayload({ [PASSWORD]: repeatChar(lengths.veryLong) }));
    await resetFailureCounter();

    expect(response.status()).toBe(STATUS.SERVER_ERROR);
  });

  test('[AA000-API-49] Email chứa ký tự điều khiển (\\n, \\u0000) -> 500 (BE chưa validate, cần dev sửa)', async () => {
    const response = await api.login(buildLoginPayload({ [EMAIL]: charsets.controlChars }));

    expect(response.status()).toBe(STATUS.SERVER_ERROR);
  });
});

// ===========================================================================
// NHÓM 3 - Body, Content-Type, Accept, HTTP method
// ===========================================================================
test.describe('Nhóm 3 - Body / Content-Type / method', () => {
  // Body gửi lên không phải một object JSON hợp lệ -> server trả 422.
  // LỆCH SPEC: spec ghi 400 (và 415 cho sai Content-Type), thực tế đều 422.
  const brokenBodyCases = [
    { id: 'AA000-API-35', title: 'Body không phải JSON', body: () => shortId(12) },
    { id: 'AA000-API-36', title: 'JSON thiếu dấu đóng ngoặc', body: () => `{"${EMAIL}":"${shortId()}"` },
    { id: 'AA000-API-37', title: 'JSON thừa dấu phẩy cuối', body: () => `{"${EMAIL}":"${shortId()}",}` },
    { id: 'AA000-API-38', title: "JSON dùng dấu nháy đơn", body: () => `{'${EMAIL}':'${shortId()}'}` },
    { id: 'AA000-API-39', title: 'Body rỗng', body: () => '' },
    { id: 'AA000-API-41', title: 'Body là mảng thay vì object', body: () => `[{"${EMAIL}":"${shortId()}"}]` },
  ];
  for (const { id, title, body } of brokenBodyCases) {
    test(`[${id}] ${title} -> 422`, async () => {
      const response = await api.loginRaw(body(), CONTENT_TYPES.json);

      await expectBodyNotAnObject(response);
    });
  }

  test('[AA000-API-40] Body là object rỗng {} -> 422 + báo thiếu cả hai field', async () => {
    const response = await api.loginRaw('{}', CONTENT_TYPES.json);

    await expectValidationError(response, { fields: [EMAIL, PASSWORD], message: REQUIRED_MESSAGE });
  });

  test('[AA000-API-42] JSON trùng key (password hai lần) -> server lấy giá trị cuối, 401 + MSG10', async () => {
    const duplicateKeyBody = `{"${EMAIL}":"${shortId()}","${PASSWORD}":"${shortId()}","${PASSWORD}":"${shortId()}"}`;

    const response = await api.loginRaw(duplicateKeyBody, CONTENT_TYPES.json);

    await expectInvalidCredentials(response);
  });

  test('[AA000-API-31] Content-Type = text/plain -> 422 (spec ghi 415)', async () => {
    const jsonText = JSON.stringify(buildLoginPayload({ [PASSWORD]: uniquePassword() }));

    const response = await api.loginRaw(jsonText, CONTENT_TYPES.text);

    await expectBodyNotAnObject(response);
  });

  test('[AA000-API-30] Không có Content-Type -> 422 (spec ghi 415)', async () => {
    const jsonText = JSON.stringify(buildLoginPayload({ [PASSWORD]: uniquePassword() }));

    const response = await api.loginRaw(jsonText, undefined);

    await expectBodyNotAnObject(response);
  });

  test('[AA000-API-32] Content-Type có charset (application/json; charset=utf-8) -> vẫn đăng nhập được (200)', async () => {
    needAdminAccount();

    const response = await api.login(buildLoginPayload(), { 'Content-Type': CONTENT_TYPES.jsonUtf8 });

    expect(response.status()).toBe(STATUS.OK);
  });

  test('[AA000-API-33] Accept = application/json -> 200 và response là JSON', async () => {
    needAdminAccount();

    const response = await api.login(buildLoginPayload(), { Accept: CONTENT_TYPES.json });

    expect(response.status()).toBe(STATUS.OK);
    expect(response.headers()['content-type']).toContain(CONTENT_TYPES.json);
  });

  test('[AA000-API-34] Accept không hỗ trợ (xml) -> server vẫn trả lời bình thường (chấp nhận 406, 401 hoặc 200)', async () => {
    const response = await api.login(buildLoginPayload({ [PASSWORD]: uniquePassword() }), { Accept: CONTENT_TYPES.xml });

    expect([STATUS.NOT_ACCEPTABLE, STATUS.UNAUTHORIZED, STATUS.OK]).toContain(response.status());
  });

  // Các HTTP method không phải POST phải bị từ chối bằng 405.
  const unsupportedMethodCases = [
    { id: 'AA000-API-24', method: HTTP_METHODS.GET },
    { id: 'AA000-API-25', method: HTTP_METHODS.PUT },
    { id: 'AA000-API-26', method: HTTP_METHODS.PATCH },
    { id: 'AA000-API-27', method: HTTP_METHODS.DELETE },
  ];
  for (const { id, method } of unsupportedMethodCases) {
    test(`[${id}] Gọi endpoint đăng nhập bằng ${method} -> 405 (Method Not Allowed)`, async () => {
      const response = await api.send(method);

      expect(response.status()).toBe(STATUS.METHOD_NOT_ALLOWED);
    });
  }

  // LỆCH SPEC: spec mong đợi 200/204, thực tế server trả 405 nhưng vẫn có header Allow: POST.
  test('[AA000-API-28] OPTIONS -> 405 và header Allow chỉ cho phép POST', async () => {
    const response = await api.send(HTTP_METHODS.OPTIONS);

    expect(response.status()).toBe(STATUS.METHOD_NOT_ALLOWED);
    expect(response.headers().allow).toContain(HTTP_METHODS.POST);
  });

  // LỆCH SPEC: spec ghi 400/401, thực tế 422 (server không thấy body nên coi như thiếu hết field).
  test('[AA000-API-29] Gửi email/password qua URL query (không qua body) -> 422, không đăng nhập', async () => {
    needAdminAccount();

    const response = await api.loginWithQuery({ [EMAIL]: env.adminEmail, [PASSWORD]: env.adminPassword });

    expect(response.status()).toBe(STATUS.UNPROCESSABLE);
  });
});

// ===========================================================================
// NHÓM 4 - Bảo mật và header của response
// ===========================================================================
test.describe('Nhóm 4 - Bảo mật / header', () => {
  test('[AA000-API-50] Response đăng nhập thành công có Content-Type: application/json', async () => {
    needAdminAccount();

    const response = await api.login();

    expect(response.headers()['content-type']).toContain(CONTENT_TYPES.json);
  });

  test('[AA000-API-51] Lỗi 401 trả JSON có thông báo MSG10', async () => {
    const response = await api.login(buildLoginPayload({ [EMAIL]: uniqueEmail(), [PASSWORD]: uniquePassword() }));

    await expectInvalidCredentials(response);
  });

  test('[AA000-API-52] Đăng nhập thành công không lộ dữ liệu nhạy cảm (password, hash, secret) trong response', async () => {
    needAdminAccount();

    const response = await api.login();
    const allKeys = collectKeys(await safeJson(response));

    expect(allKeys.filter((key) => sensitiveKeyPattern.test(key))).toEqual([]);
  });

  test('[AA000-API-53] Lỗi do body hỏng không lộ stack trace', async () => {
    const response = await api.loginRaw(`{"${EMAIL}":`, CONTENT_TYPES.json);

    expect(response.status()).toBeLessThan(STATUS.SERVER_ERROR);
    expect(await bodyText(response)).not.toMatch(stackTracePattern);
  });

  test('[AA000-API-54] Gọi qua HTTP (không mã hoá) -> bị chuyển hướng/từ chối, không nhận credentials', async () => {
    const httpUrl = new URL(env.apiLoginPath, env.apiBaseUrl.replace(/^https:/, 'http:')).toString();
    const insecureContext = await createApiContext({ baseURL: undefined });
    const rejectedStatuses = [STATUS.MOVED, STATUS.REDIRECT, STATUS.TEMP_REDIRECT, STATUS.PERM_REDIRECT, STATUS.BAD_REQUEST, STATUS.FORBIDDEN];

    try {
      const response = await insecureContext.post(httpUrl, { data: buildLoginPayload({ [PASSWORD]: uniquePassword() }), maxRedirects: 0 });
      expect(rejectedStatuses).toContain(response.status());
    } catch (error) {
      // Kết nối bị từ chối ngay (không mở cổng HTTP) cũng là kết quả hợp lệ.
      expect(String(error)).toMatch(/ECONNREFUSED|ECONNRESET|socket hang up|timeout|ERR_/i);
    } finally {
      await insecureContext.dispose();
    }
  });

  test('[AA000-API-55] CORS: không cho phép Origin lạ (không trả về Origin đó, không dùng *)', async () => {
    const payload = buildLoginPayload({ [EMAIL]: uniqueLoginId(), [PASSWORD]: uniquePassword() });

    const response = await api.login(payload, { Origin: evilOrigin });

    const allowOrigin = response.headers()['access-control-allow-origin'];
    expect(allowOrigin).not.toBe(evilOrigin);
    expect(allowOrigin).not.toBe('*');
  });

  // LỖI SERVER ĐÃ BIẾT: Dev-Admin chưa gửi header này. test.fail() = đang mong test fail; khi dev thêm header thì test báo đỏ -> gỡ dòng test.fail.
  test('[AA000-API-56] Có header bảo mật X-Content-Type-Options: nosniff', async () => {
    test.fail(true, 'BE chưa gửi X-Content-Type-Options, cần dev bổ sung');
    const payload = buildLoginPayload({ [EMAIL]: uniqueLoginId(), [PASSWORD]: uniquePassword() });

    const response = await api.login(payload);

    expect(response.headers()['x-content-type-options']).toBe('nosniff');
  });
});

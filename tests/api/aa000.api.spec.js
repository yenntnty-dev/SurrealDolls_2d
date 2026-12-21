// AA000 - POST đăng nhập Admin (API). Traceability: testcase_api/AA000_api.md.
// Các ca brute force / khoá tài khoản / mật khẩu hết hạn là Manual-Only (xem testcase_ui AA000-49..55).
import { test, expect } from '@playwright/test';
import { AA000API, createApiContext } from '../../src/api/AA000API.js';
import { env, hasAdminCredentials } from '../../src/config/env.js';
import {
  buildLoginPayload, jsonCases, successCases, rawBodyCases, methodCases, apiMessages,
  tokenKeyPatterns, sensitiveKeyPattern, stackTracePattern, apiFields,
} from '../../src/test-data/apiAa000Data.js';
import { STATUS, HTTP_METHODS, CONTENT_TYPES } from '../../src/utils/constants.js';
import { evilOrigin } from '../../src/test-data/commonData.js';
import { uniqueEmail, uniquePassword, uniqueLoginId, collectKeys, findTokenValue, safeJson, bodyText } from '../../src/utils/helpers.js';

test.describe.configure({ mode: 'serial' });

let context;
let api;

test.beforeAll(async () => {
  context = await createApiContext();
  api = new AA000API(context);
});

test.afterAll(async () => {
  await context.dispose();
});

const needAdmin = () => test.skip(!hasAdminCredentials(), 'Thiếu ADMIN_EMAIL / ADMIN_PASSWORD trong .env');

const expectStatusIn = (response, statuses) => {
  expect(statuses, `status ${response.status()} phải thuộc ${statuses}`).toContain(response.status());
  // Mặc định không chấp nhận 5xx; chỉ bỏ qua khi ca đó chủ đích chốt 5xx theo hành vi thực tế.
  if (!statuses.includes(STATUS.SERVER_ERROR)) expect(response.status()).toBeLessThan(STATUS.SERVER_ERROR);
};

const expectRequiredError = async (response) => {
  const text = await bodyText(response);
  expect(text).toMatch(/空欄|empty|required|blank/i);
};

test.describe('AA000 API - Happy path & token', () => {
  test('[AA000-API-01] Đăng nhập bằng email trả access/refresh token', async () => {
    needAdmin();
    const response = await api.login();
    expect(response.status()).toBe(STATUS.OK);
    const body = await safeJson(response);
    expect(findTokenValue(body, tokenKeyPatterns.access)).toBeTruthy();
    expect(findTokenValue(body, tokenKeyPatterns.refresh)).toBeTruthy();
  });

  test('[AA000-API-02] Đăng nhập bằng ID đăng nhập', async () => {
    test.skip(!env.adminLoginId || !env.adminPassword, 'Thiếu ADMIN_LOGIN_ID trong .env');
    const response = await api.login(buildLoginPayload({ [apiFields.identifier]: env.adminLoginId }));
    expect(response.status()).toBe(STATUS.OK);
    expect(findTokenValue(await safeJson(response), tokenKeyPatterns.access)).toBeTruthy();
  });

  for (const tc of successCases) {
    test(`[${tc.id}] ${tc.vp}: ${tc.title}`, async () => {
      needAdmin();
      const response = await api.login(tc.payload());
      expect(response.status()).toBe(STATUS.OK);
    });
  }

  test('[AA000-API-22] Đăng nhập đúng sau 2 lần sai reset bộ đếm', async () => {
    needAdmin();
    for (let i = 0; i < 2; i += 1) {
      const wrong = await api.login(buildLoginPayload({ [apiFields.password]: uniquePassword() }));
      expect(wrong.status()).toBe(STATUS.UNAUTHORIZED);
    }
    const response = await api.login();
    expect(response.status()).toBe(STATUS.OK);
  });

  test('[AA000-API-23] Token dùng được ở API bảo vệ', async () => {
    needAdmin();
    test.skip(!env.protectedApiPath, 'Thiếu PROTECTED_API_PATH trong .env');
    const login = await api.login();
    const token = findTokenValue(await safeJson(login), tokenKeyPatterns.access);
    expect(token).toBeTruthy();
    const protectedResponse = await api.callProtected(env.protectedApiPath, token);
    expect(protectedResponse.status()).toBe(STATUS.OK);
  });
});

test.describe('AA000 API - Credentials, Required, Input, Security (Data-Driven)', () => {
  for (const tc of jsonCases) {
    test(`[${tc.id}] ${tc.vp}: ${tc.title}`, async () => {
      if (tc.realAccount) needAdmin();
      try {
        const response = await api.login(tc.payload());
        expectStatusIn(response, tc.expected);
        if (tc.message) expect(await bodyText(response)).toContain(tc.message);
        if (tc.requiredError) await expectRequiredError(response);
        if (tc.noReflect) expect(await bodyText(response)).not.toContain(tc.noReflect);
      } finally {
        if (tc.realAccount) await api.resetFailureCounter();
      }
    });
  }

  test('[AA000-API-04b] LOGIN-003: message email chưa đăng ký giống hệt sai mật khẩu', async () => {
    needAdmin();
    const unknown = await api.login(buildLoginPayload({ [apiFields.identifier]: uniqueEmail(), [apiFields.password]: uniquePassword() }));
    let wrong;
    try {
      wrong = await api.login(buildLoginPayload({ [apiFields.password]: uniquePassword() }));
    } finally {
      await api.resetFailureCounter();
    }
    expect(unknown.status()).toBe(wrong.status());
    expect(await bodyText(unknown)).toBe(await bodyText(wrong));
  });
});

test.describe('AA000 API - Body, Content-Type (Data-Driven)', () => {
  for (const tc of rawBodyCases) {
    test(`[${tc.id}] ${tc.vp}: ${tc.title}`, async () => {
      const response = await api.loginRaw(tc.body(), tc.contentType);
      expectStatusIn(response, tc.expected);
      if (tc.requiredError) await expectRequiredError(response);
    });
  }

  test('[AA000-API-32] CT-009: Content-Type có charset', async () => {
    needAdmin();
    const response = await api.login(buildLoginPayload(), { 'Content-Type': CONTENT_TYPES.jsonUtf8 });
    expect(response.status()).toBe(STATUS.OK);
  });

  test('[AA000-API-33] ACC-001: Accept = application/json', async () => {
    needAdmin();
    const response = await api.login(buildLoginPayload(), { Accept: CONTENT_TYPES.json });
    expect(response.status()).toBe(STATUS.OK);
    expect(response.headers()['content-type']).toContain(CONTENT_TYPES.json);
  });

  test('[AA000-API-34] ACC-006: Accept không hỗ trợ', async () => {
    const response = await api.login(buildLoginPayload({ [apiFields.password]: uniquePassword() }), { Accept: CONTENT_TYPES.xml });
    expectStatusIn(response, [STATUS.NOT_ACCEPTABLE, STATUS.UNAUTHORIZED, STATUS.OK]);
  });
});

test.describe('AA000 API - HTTP method', () => {
  for (const tc of methodCases) {
    test(`[${tc.id}] ${tc.vp}: ${tc.method} vào endpoint đăng nhập`, async () => {
      const response = await api.send(tc.method);
      expect(tc.expected).toContain(response.status());
    });
  }

  test('[AA000-API-28] MTD-010: OPTIONS trả 200/204 kèm Allow', async () => {
    const response = await api.send(HTTP_METHODS.OPTIONS);
    expect([STATUS.OK, STATUS.NO_CONTENT]).toContain(response.status());
    expect(response.headers().allow).toBeTruthy();
  });

  test('[AA000-API-29] LOGIN-026: credentials truyền qua URL query bị bỏ qua', async () => {
    needAdmin();
    const response = await api.loginWithQuery({ [apiFields.identifier]: env.adminEmail, [apiFields.password]: env.adminPassword });
    expectStatusIn(response, [STATUS.BAD_REQUEST, STATUS.UNAUTHORIZED]);
  });
});

test.describe('AA000 API - Response & Security headers', () => {
  test('[AA000-API-50] RESP-005: Content-Type của response đăng nhập', async () => {
    needAdmin();
    const response = await api.login();
    expect(response.headers()['content-type']).toContain(CONTENT_TYPES.json);
  });

  test('[AA000-API-51] RESP-013: body lỗi 401 là JSON có message', async () => {
    const response = await api.login(buildLoginPayload({ [apiFields.identifier]: uniqueEmail(), [apiFields.password]: uniquePassword() }));
    expect(response.status()).toBe(STATUS.UNAUTHORIZED);
    const body = await safeJson(response);
    expect(body).toBeTruthy();
    expect(JSON.stringify(body)).toContain(apiMessages.invalidCredentials);
  });

  test('[AA000-API-52] RESP-015: response thành công không lộ dữ liệu nhạy cảm', async () => {
    needAdmin();
    const response = await api.login();
    const keys = collectKeys(await safeJson(response));
    expect(keys.filter((k) => sensitiveKeyPattern.test(k))).toEqual([]);
  });

  test('[AA000-API-53] RESP-016: lỗi không lộ stack trace', async () => {
    const response = await api.loginRaw(`{"${apiFields.identifier}":`, CONTENT_TYPES.json);
    expect(response.status()).toBeLessThan(STATUS.SERVER_ERROR);
    expect(await bodyText(response)).not.toMatch(stackTracePattern);
  });

  test('[AA000-API-54] SEC-010: gọi qua HTTP không nhận credentials', async () => {
    const httpUrl = new URL(env.apiLoginPath, env.apiBaseUrl.replace(/^https:/, 'http:')).toString();
    const insecure = await createApiContext({ baseURL: undefined, maxRedirects: 0 });
    try {
      const response = await insecure.post(httpUrl, { data: buildLoginPayload({ [apiFields.password]: uniquePassword() }) });
      expect([STATUS.MOVED, STATUS.REDIRECT, STATUS.TEMP_REDIRECT, STATUS.PERM_REDIRECT, STATUS.BAD_REQUEST, STATUS.FORBIDDEN]).toContain(response.status());
    } catch (error) {
      expect(String(error)).toMatch(/ECONNREFUSED|ECONNRESET|socket hang up|timeout|ERR_/i); // bị từ chối là hợp lệ
    } finally {
      await insecure.dispose();
    }
  });

  test('[AA000-API-55] SEC-011: CORS không cho phép Origin không tin cậy', async () => {
    const response = await api.login(buildLoginPayload({ [apiFields.identifier]: uniqueLoginId(), [apiFields.password]: uniquePassword() }), { Origin: evilOrigin });
    const allowOrigin = response.headers()['access-control-allow-origin'];
    expect(allowOrigin).not.toBe(evilOrigin);
    expect(allowOrigin).not.toBe('*');
  });

  test('[AA000-API-56] SEC-013: header bảo mật X-Content-Type-Options', async () => {
    const response = await api.login(buildLoginPayload({ [apiFields.identifier]: uniqueLoginId(), [apiFields.password]: uniquePassword() }));
    expect(response.headers()['x-content-type-options']).toBe('nosniff');
  });
});

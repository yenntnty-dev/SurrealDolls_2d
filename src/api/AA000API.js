// API client AA000: đóng gói request tới POST đăng nhập Admin. Trả về raw response, KHÔNG expect (Rule 05 - Giai đoạn 3).
import { request as playwrightRequest } from '@playwright/test';
import { env } from '../config/env.js';
import { HTTP_METHODS, CONTENT_TYPES } from '../utils/constants.js';
import { buildLoginPayload } from '../test-data/apiAa000Data.js';
import { timeouts } from '../test-data/commonData.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const createApiContext = async (extra = {}) =>
  playwrightRequest.newContext({
    baseURL: env.apiBaseUrl,
    httpCredentials: env.basicAuthUser
      ? { username: env.basicAuthUser, password: env.basicAuthPass, send: 'always' }
      : undefined,
    timeout: timeouts.request,
    ...extra,
  });

export class AA000API {
  constructor(context) {
    this.context = context;
    this.path = env.apiLoginPath;
    this.lastCallAt = 0;
  }

  /** Giãn cách request vào endpoint đăng nhập; gặp 429 thì chờ (Retry-After) rồi thử lại. */
  async #paced(call) {
    for (let attempt = 0; ; attempt += 1) {
      const wait = this.lastCallAt + timeouts.apiMinInterval - Date.now();
      if (wait > 0) await sleep(wait);
      const response = await call();
      this.lastCallAt = Date.now();
      if (response.status() !== 429 || attempt >= timeouts.api429Retries) return response;
      const retryAfter = Number(response.headers()['retry-after']) * 1000;
      await sleep(retryAfter || timeouts.api429Backoff);
    }
  }

  /** POST JSON object (Content-Type: application/json do Playwright tự set). */
  login(payload = buildLoginPayload(), headers = {}) {
    return this.#paced(() => this.context.post(this.path, { data: payload, headers }));
  }

  /** POST body thô, tự chọn Content-Type (hoặc bỏ trống). */
  loginRaw(body, contentType, headers = {}) {
    const merged = { ...headers };
    if (contentType) merged['Content-Type'] = contentType;
    return this.#paced(() => this.context.fetch(this.path, { method: HTTP_METHODS.POST, data: body, headers: merged }));
  }

  /** Gửi method bất kỳ vào endpoint đăng nhập. */
  send(method, options = {}) {
    return this.#paced(() => this.context.fetch(this.path, { method, ...options }));
  }

  loginWithQuery(params) {
    return this.#paced(() => this.context.post(this.path, { params }));
  }

  /** Reset bộ đếm đăng nhập sai bằng một lần đăng nhập hợp lệ (tránh khoá tài khoản dùng chung). */
  async resetFailureCounter() {
    return this.login(buildLoginPayload(), { 'Content-Type': CONTENT_TYPES.json });
  }

  callProtected(path, accessToken) {
    return this.context.get(path, { headers: { Authorization: `Bearer ${accessToken}` } });
  }
}

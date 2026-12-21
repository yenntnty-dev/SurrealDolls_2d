// Page Object AA000 - Login Admin. CHỈ chứa locator & action, không có expect (Rule 05 - Giai đoạn 3).
import { aa000Data } from '../test-data/aa000Data.js';
import { env } from '../config/env.js';

export class AA000Page {
  constructor(page) {
    this.page = page;
    const { labels, placeholders, selectors } = aa000Data;
    // Static locators: tham chiếu 100% qua biến tập trung
    this.emailInput = page.getByPlaceholder(placeholders.emailOrId);
    this.passwordInput = page.getByPlaceholder(placeholders.password);
    this.title = page.locator(selectors.cardTitle);
    this.loginButton = page.getByRole('button', { name: labels.loginButton, exact: true });
    this.forgotPasswordLink = page.getByText(labels.forgotPassword, { exact: true });
    this.errorBanner = page.locator(selectors.errorBanner);
    this.fieldErrors = page.locator(selectors.fieldError);
  }

  // ---- Dynamic locators (tham số hóa) ----
  getLabel(text) {
    return this.page.getByText(text, { exact: true });
  }

  getFieldGroup(labelText) {
    return this.page.locator(aa000Data.selectors.fieldGroup).filter({ hasText: labelText });
  }

  getFieldError(labelText) {
    return this.getFieldGroup(labelText).locator(aa000Data.selectors.fieldError);
  }

  // ---- Actions ----
  async goto() {
    await this.page.goto(aa000Data.routes.login);
  }

  async fillEmail(value) {
    await this.emailInput.fill(value);
  }

  async fillPassword(value) {
    await this.passwordInput.fill(value);
  }

  async submit() {
    await this.loginButton.click();
  }

  async submitAndWaitResponse() {
    const [response] = await Promise.all([this.waitLoginResponse(), this.submit()]);
    return response;
  }

  waitLoginResponse() {
    return this.page.waitForResponse(
      (resp) => resp.url().includes(env.apiLoginPath) && resp.request().method() === 'POST',
    );
  }

  /** Điền form và bấm ログイン, trả về response của API đăng nhập. */
  async login(identifier, password) {
    await this.fillEmail(identifier);
    await this.fillPassword(password);
    return this.submitAndWaitResponse();
  }

  async loginWithEnter(identifier, password) {
    await this.fillEmail(identifier);
    await this.fillPassword(password);
    const [response] = await Promise.all([this.waitLoginResponse(), this.passwordInput.press('Enter')]);
    return response;
  }

  async getErrorText() {
    return (await this.errorBanner.first().innerText()).trim();
  }
}

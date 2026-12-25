// Page Object AF500 - GIFT Animation Type (演出種類). AF500 không có màn riêng: class này điều khiển control 演出種類
// trên AF200 (tạo), AF300 (sửa) và AF100 (filter + cột). CHỈ chứa locator & action, không có expect (Rule 05 - Giai đoạn 3).
// [Pending Live Verification] Toàn bộ locator suy luận từ label tiếng Nhật trong testcase, cần đối chiếu DOM Dev-Admin.
import * as af500Data from '../test-data/af500Data.js';
import { AA000Page } from './AA000Page.js';
import { env } from '../config/env.js';

const { labels, placeholders, selectors, columns, routes, animationLabelByValue } = af500Data;

export class AF500Page {
  constructor(page) {
    this.page = page;
    // ---- Form tạo/sửa (AF200 / AF300) ----
    this.radios = page.getByRole('radio');
    this.animationTypeLabel = page.getByText(labels.animationType, { exact: true });
    this.nameInput = page.getByPlaceholder(placeholders.name);
    this.sortOrderInput = page.locator(selectors.sortOrderInput);
    this.priceInput = page.locator(selectors.priceInput);
    this.priceSelect = page.locator(selectors.priceSelect);
    this.priceError = page.locator(selectors.priceError);
    this.categoryPulldown = page.locator(selectors.categoryPulldown);
    this.categoryPlus = page.locator(selectors.categoryPlus);
    this.contentZone = page.locator(selectors.contentZone);
    this.contentFileInput = page.locator(selectors.contentFileInput);
    this.contentFileName = page.locator(selectors.contentFileName);
    this.iconFileInput = page.locator(selectors.iconFileInput);
    this.options = page.locator(selectors.option);
    this.registerButton = page.getByRole('button', { name: labels.register, exact: true });
    this.updateButton = page.getByRole('button', { name: labels.update, exact: true });
    // ---- Danh sách (AF100) ----
    this.keywordInput = page.locator(selectors.keywordInput);
    this.animationFilter = page.locator(selectors.animationFilter);
    this.statusFilter = page.locator(selectors.statusFilter);
    this.categoryFilter = page.locator(selectors.categoryFilter);
    this.searchButton = page.getByRole('button', { name: labels.search, exact: true });
    this.clearButton = page.getByRole('button', { name: labels.clear, exact: true });
    this.tableHeaders = page.locator(selectors.tableHeader);
    this.rows = page.locator(selectors.tableRow);
    this.emptyState = page.getByText(labels.noData);
    this.nextPageButton = page.locator(selectors.nextPageButton);
  }

  /** Mở một browser context/page mới có baseURL + Basic Auth theo cấu hình (dùng trong beforeAll). */
  static async openSession(browser) {
    const context = await browser.newContext({
      baseURL: env.baseUrl,
      httpCredentials: env.basicAuthUser
        ? { username: env.basicAuthUser, password: env.basicAuthPass, send: 'always' }
        : undefined,
    });
    return new AF500Page(await context.newPage());
  }

  async close() {
    await this.page.context().close();
  }

  // ---- Dynamic locators (tham số hóa) ----
  getRadio(label) {
    return this.page.getByRole('radio', { name: label });
  }

  getRadioText(label) {
    return this.page.getByText(label, { exact: true });
  }

  getOption(text) {
    return this.page.getByRole('option', { name: text, exact: true });
  }

  getMessage(text) {
    return this.page.getByText(text).first();
  }

  getRowByText(text) {
    return this.rows.filter({ hasText: text }).first();
  }

  // ---- Điều hướng & phiên đăng nhập ----
  async login() {
    const login = new AA000Page(this.page);
    await login.goto();
    await login.login(env.adminEmail, env.adminPassword);
    await this.page.waitForURL((url) => !routes.signInPattern.test(url.pathname));
  }

  async #open(route, readyLocator) {
    await this.page.goto(route);
    if (routes.signInPattern.test(new URL(this.page.url()).pathname)) {
      await this.login();
      await this.page.goto(route);
    }
    await readyLocator.waitFor();
  }

  /** AF200 - màn tạo gift. */
  gotoCreate() {
    return this.#open(routes.create, this.radios.first());
  }

  /** AF100 - danh sách gift. */
  gotoList() {
    return this.#open(routes.list, this.searchButton);
  }

  /** AF300 - từ AF100 tìm gift theo tên rồi bấm icon Edit. */
  async gotoEditByName(name) {
    await this.gotoList();
    await this.search({ keyword: name });
    await this.getRowByText(name).locator(selectors.rowEditButton).first().click();
    await this.radios.first().waitFor();
  }

  // ---- Form: radio 演出種類 ----
  async chooseType(label) {
    await this.getRadio(label).check();
  }

  async clickTypeText(label) {
    await this.getRadioText(label).click();
  }

  async getRadioLabels() {
    return (await this.radios.evaluateAll((els) => els.map((el) => (el.labels?.[0] ?? el.closest('label') ?? el).innerText.trim()))).filter(Boolean);
  }

  // ---- Form: giá ----
  async isPriceFreeText() {
    return (await this.priceInput.isVisible()) && (await this.priceSelect.count()) === 0;
  }

  async fillPrice(value) {
    await this.priceInput.fill(String(value));
  }

  async typePrice(text) {
    await this.priceInput.pressSequentially(text);
  }

  async choosePrice(optionText) {
    await this.priceSelect.click();
    await this.getOption(optionText).click();
  }

  /** Mở pulldown giá, đọc text các option rồi đóng lại. */
  async readPriceOptions() {
    await this.priceSelect.click();
    const texts = (await this.options.allInnerTexts()).map((t) => t.trim());
    await this.page.keyboard.press('Escape');
    return texts;
  }

  // ---- Form: category & content ----
  async readCategoryOptions() {
    await this.categoryPulldown.click();
    const texts = (await this.options.allInnerTexts()).map((t) => t.trim());
    await this.page.keyboard.press('Escape');
    return texts;
  }

  /** Chọn category đầu tiên trong danh sách; trả về tên đã chọn (null nếu chưa có category nào). */
  async chooseFirstCategory() {
    await this.categoryPulldown.click();
    const first = this.options.first();
    if ((await this.options.count()) === 0) {
      await this.page.keyboard.press('Escape');
      return null;
    }
    const name = (await first.innerText()).trim();
    await first.click();
    return name;
  }

  async uploadContent(file) {
    await this.contentFileInput.setInputFiles(file);
  }

  async uploadIcon(file) {
    await this.iconFileInput.setInputFiles(file);
  }

  async isContentDisabled() {
    const zoneDisabled = (await this.contentZone.getAttribute('aria-disabled')) === 'true'
      || (await this.contentZone.getAttribute('data-disabled')) !== null;
    const inputDisabled = (await this.contentFileInput.count()) > 0 && (await this.contentFileInput.first().isDisabled());
    return zoneDisabled || inputDisabled;
  }

  async isControlDisabled(control) {
    if (control === 'content') return this.isContentDisabled();
    const locator = control === 'category' ? this.categoryPulldown : this.categoryPlus;
    return locator.first().isDisabled();
  }

  // ---- Form: nhập chung & submit ----
  async fillBasics({ name, sortOrder, icon }) {
    await this.nameInput.fill(name);
    if (sortOrder !== undefined) await this.sortOrderInput.fill(String(sortOrder));
    await this.uploadIcon(icon);
  }

  waitGiftWrite(method) {
    return this.page.waitForResponse(
      (resp) => resp.request().method() === method && af500Data.isGiftCollectionUrl(resp.url()),
    );
  }

  waitGiftUpdate() {
    return this.page.waitForResponse(
      (resp) => resp.request().method() === 'PATCH' && af500Data.isGiftItemUrl(resp.url()),
    );
  }

  async submitCreate() {
    const [response] = await Promise.all([this.waitGiftWrite('POST'), this.registerButton.click()]);
    return response;
  }

  async submitUpdate() {
    const [response] = await Promise.all([this.waitGiftUpdate(), this.updateButton.click()]);
    return response;
  }

  async clickRegister() {
    await this.registerButton.click();
  }

  async clickUpdate() {
    await this.updateButton.click();
  }

  // ---- Danh sách: filter / bảng ----
  waitListResponse() {
    return this.page.waitForResponse(
      (resp) => resp.request().method() === 'GET' && af500Data.isGiftCollectionUrl(resp.url()),
    );
  }

  async chooseFilterOption(trigger, optionText) {
    await trigger.click();
    await this.getOption(optionText).click();
  }

  async readFilterOptions() {
    await this.animationFilter.click();
    const texts = (await this.options.allInnerTexts()).map((t) => t.trim());
    await this.page.keyboard.press('Escape');
    return texts;
  }

  /** Điền bộ lọc (tất cả tùy chọn) rồi bấm 検索; trả về response GET /gift/. */
  async search({ keyword, type, status, categoryFirst = false } = {}) {
    if (keyword !== undefined) await this.keywordInput.fill(keyword);
    if (type) await this.chooseFilterOption(this.animationFilter, type);
    if (status) await this.chooseFilterOption(this.statusFilter, status);
    if (categoryFirst) {
      await this.categoryFilter.click();
      await this.options.filter({ hasNotText: labels.allCategory }).first().click();
    }
    const [response] = await Promise.all([this.waitListResponse(), this.searchButton.click()]);
    return response;
  }

  async clearFilters() {
    await this.clearButton.click();
  }

  async hasNextPage() {
    return (await this.nextPageButton.count()) > 0 && (await this.nextPageButton.first().isEnabled());
  }

  async goNextPage() {
    const [response] = await Promise.all([this.waitListResponse(), this.nextPageButton.first().click()]);
    return response;
  }

  async sortByColumn(columnName) {
    const header = this.tableHeaders.filter({ hasText: columnName }).first();
    const [response] = await Promise.all([this.waitListResponse(), header.click()]);
    return response;
  }

  async columnIndex(columnName) {
    const headers = (await this.tableHeaders.allInnerTexts()).map((t) => t.trim());
    const index = headers.findIndex((text) => text.includes(columnName));
    if (index < 0) throw new Error(`Không tìm thấy cột "${columnName}" trong header: ${headers.join(' | ')}`);
    return index;
  }

  async hasColumn(columnName) {
    return (await this.tableHeaders.filter({ hasText: columnName }).count()) > 0;
  }

  /** Text của toàn bộ ô thuộc một cột (mọi dòng đang hiển thị). */
  async getColumnTexts(columnName) {
    const index = await this.columnIndex(columnName);
    return this.rows.evaluateAll(
      (trs, i) => trs.map((tr) => (tr.children[i]?.innerText ?? '').trim()),
      index,
    );
  }

  async getCellText(row, columnName) {
    const index = await this.columnIndex(columnName);
    return (await row.locator(selectors.tableCell).nth(index).innerText()).trim();
  }

  async getRowCount() {
    return (await this.emptyState.count()) > 0 && (await this.emptyState.first().isVisible()) ? 0 : this.rows.count();
  }

  getAnimationLabel(value) {
    return animationLabelByValue[value];
  }
}

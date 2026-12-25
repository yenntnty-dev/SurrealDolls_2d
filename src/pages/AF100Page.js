// Page Object AF100 - Gift List (ギフト一覧). CHỈ chứa locator & action, không có expect (Rule 05 - Giai đoạn 3).
// Mọi selector lấy từ af100Data.selectors; locator động là phương thức có tham số. [Pending Live Verification] toàn bộ locator.
import {
  labels, placeholders, selectors, columns, messages, pulldowns, pulldownOrder, apiPatterns, routes,
} from '../test-data/af100Data.js';

export class AF100Page {
  constructor(page) {
    this.page = page;
    this.keywordInput = page.getByPlaceholder(placeholders.keyword);
    this.clearIcon = page.locator(selectors.clearIcon);
    this.searchButton = page.getByRole('button', { name: labels.search, exact: true });
    this.clearButton = page.getByRole('button', { name: labels.clear, exact: true });
    this.registerButton = page.getByRole('link', { name: labels.register }).or(page.getByRole('button', { name: labels.register }));
    this.table = page.locator(selectors.table).first();
    this.headerCells = page.locator(selectors.headerCell);
    this.rows = this.table.locator(selectors.bodyRow);
    this.emptyState = page.getByText(messages.empty);
    this.loading = page.getByText(messages.loading);
    this.toast = page.locator(selectors.toast);
    this.dialog = page.locator(selectors.dialog);
    this.dialogConfirm = this.dialog.getByRole('button', { name: labels.confirmDelete, exact: true });
    this.dialogCancel = this.dialog.getByRole('button', { name: labels.cancel, exact: true });
    this.dialogClose = page.locator(selectors.dialogClose);
    this.sidebar = page.locator(selectors.sidebar).first();
    this.breadcrumb = page.locator(selectors.breadcrumb).first();
    this.pagination = page.locator(selectors.pagination).first();
    this.prevButton = this.pagination.getByText(labels.pagePrev, { exact: true });
    this.nextButton = this.pagination.getByText(labels.pageNext, { exact: true });
    this.ellipsis = this.pagination.getByText(labels.ellipsis, { exact: true }).first();
    this.pageJumpInput = page.locator(selectors.pageJumpInput).first();
  }

  // ---- Dynamic locators (tham số hóa) ----
  getMenu(name) {
    return this.page.getByRole('link', { name, exact: true }).or(this.page.getByText(name, { exact: true })).first();
  }

  getPulldown(key) {
    return this.page.locator(selectors.pulldownTrigger).nth(pulldownOrder[key]);
  }

  getOption(label) {
    return this.page.getByRole('option', { name: label, exact: true }).or(this.page.locator(selectors.option).filter({ hasText: label })).first();
  }

  getHeader(label) {
    return this.headerCells.filter({ hasText: label }).first();
  }

  getHeaderByKey(key) {
    return this.headerCells.nth(columns[key]);
  }

  getRowByText(text) {
    return this.rows.filter({ hasText: text }).first();
  }

  getTableCell(row, columnKey) {
    return row.locator(selectors.bodyCell).nth(columns[columnKey]);
  }

  getRowIcon(row, kind) {
    return row.locator(kind === 'edit' ? selectors.iconEdit : selectors.iconDelete).first();
  }

  getPageButton(number) {
    return this.pagination.getByText(String(number), { exact: true }).first();
  }

  getActiveMenu(name) {
    return this.page.locator(selectors.activeMenuItem).filter({ hasText: name }).first();
  }

  getTooltip() {
    return this.page.locator(selectors.tooltip).first();
  }

  async formValues() {
    return this.page.locator(selectors.formInput).evaluateAll((els) => els.map((el) => el.value));
  }

  async optionTexts() {
    return (await this.page.locator(selectors.option).allInnerTexts()).map((t) => t.trim());
  }

  async cellStyle(locator, property) {
    return locator.evaluate((el, prop) => window.getComputedStyle(el)[prop], property);
  }

  getToast(text) {
    return this.toast.filter({ hasText: text }).first();
  }

  // ---- Actions ----
  async goto() {
    await this.page.goto(routes.list);
  }

  async gotoAndWaitList() {
    const [response] = await Promise.all([this.waitListResponse(), this.goto()]);
    return response;
  }

  waitListResponse(predicate = () => true) {
    return this.page.waitForResponse(
      (resp) => apiPatterns.giftList.test(resp.url()) && resp.request().method() === 'GET' && predicate(resp),
    );
  }

  async fillKeyword(value) {
    await this.keywordInput.fill(value);
  }

  async selectPulldown(key, label) {
    await this.getPulldown(key).click();
    await this.getOption(label).click();
  }

  async openPulldown(key) {
    await this.getPulldown(key).click();
  }

  async pulldownText(key) {
    return (await this.getPulldown(key).innerText()).trim();
  }

  async search() {
    const [response] = await Promise.all([this.waitListResponse(), this.searchButton.click()]);
    return response;
  }

  async clear() {
    const [response] = await Promise.all([this.waitListResponse(), this.clearButton.click()]);
    return response;
  }

  /** Điền điều kiện (chỉ các giá trị truyền vào) rồi click 検索. */
  async searchWith({ keyword, category, status, animation } = {}) {
    if (keyword !== undefined) await this.fillKeyword(keyword);
    if (category) await this.selectPulldown('category', category);
    if (status) await this.selectPulldown('status', status);
    if (animation) await this.selectPulldown('animation', animation);
    return this.search();
  }

  async clickHeader(label, times = 1) {
    for (let i = 0; i < times; i += 1) {
      const [response] = await Promise.all([this.waitListResponse(), this.getHeader(label).click()]);
      this.lastSortResponse = response;
    }
    return this.lastSortResponse;
  }

  async clickPage(number) {
    const [response] = await Promise.all([this.waitListResponse(), this.getPageButton(number).click()]);
    return response;
  }

  async rowTexts(columnKey) {
    const count = await this.rows.count();
    const texts = [];
    for (let i = 0; i < count; i += 1) texts.push((await this.getTableCell(this.rows.nth(i), columnKey).innerText()).trim());
    return texts;
  }

  async lastPageNumber() {
    const texts = await this.pagination.locator(selectors.paginationItem).allInnerTexts();
    const numbers = texts.map((t) => Number(t.trim())).filter((n) => Number.isInteger(n) && n > 0);
    return numbers.length ? Math.max(...numbers) : 1;
  }

  async deleteRow(row) {
    await this.getRowIcon(row, 'delete').click();
  }

  async confirmDelete() {
    const [response] = await Promise.all([
      this.page.waitForResponse((r) => apiPatterns.giftItem.test(r.url()) && r.request().method() === 'DELETE'),
      this.dialogConfirm.click(),
    ]);
    return response;
  }

  /** Xóa token trên trình duyệt (mô phỏng token hết hạn / đăng xuất). */
  async dropSession() {
    await this.page.context().clearCookies();
    await this.page.evaluate(() => { window.localStorage.clear(); window.sessionStorage.clear(); });
  }

  pulldownDefaultLabel(key) {
    return pulldowns[key].defaultLabel;
  }
}

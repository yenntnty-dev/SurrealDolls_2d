// Page Object AF400 - Gift Category Manage (カテゴリ一覧). CHỈ chứa locator & action, không có expect (Rule 05 - Giai đoạn 3).
// [Pending Live Verification] locator suy luận từ nhãn tiếng Nhật trong testcase; cần đối chiếu DOM Dev-Admin.
import { af400Data } from '../test-data/af400Data.js';

const { labels, selectors, columns, routes, drag, timeouts } = af400Data;

export class AF400Page {
  constructor(page) {
    this.page = page;
    // Static locators: tham chiếu 100% qua biến tập trung
    this.heading = page.getByRole('heading', { name: labels.screenTitle });
    this.columnHeader = page.getByText(labels.columnName, { exact: true });
    this.newButton = page.getByRole('button', { name: labels.newButton, exact: true });
    this.breadcrumb = page.locator(selectors.breadcrumb);
    this.searchInputs = page.locator(selectors.searchInput);
    this.rows = page.locator(selectors.row);
    this.modal = page.locator(selectors.modal);
    this.modalTitle = this.modal.locator(selectors.modalTitle).first();
    this.modalInput = this.modal.locator(selectors.modalInput).first();
    this.modalError = this.modal.locator(selectors.fieldError);
    this.modalClose = this.modal.locator(selectors.modalClose).first();
    this.backdrop = page.locator(selectors.backdrop).first();
    this.toasts = page.locator(selectors.toast);
    this.spinner = page.locator(selectors.spinner);
    this.activeMenuItem = page.locator(selectors.activeMenuItem);
  }

  // ---- Dynamic locators (tham số hóa) ----
  getSidebarMenu(name) {
    return this.page.getByRole('button', { name }).or(this.page.getByRole('link', { name })).first();
  }

  getSidebarLink(name) {
    return this.page.getByRole('link', { name }).or(this.page.getByText(name, { exact: true })).first();
  }

  getBreadcrumbItem(text) {
    return this.breadcrumb.locator(selectors.breadcrumbItem).filter({ hasText: text }).first();
  }

  getRow(name) {
    return this.rows.filter({ has: this.page.getByText(name, { exact: true }) }).first();
  }

  getCell(row, columnName) {
    return row.locator(selectors.cell).nth(columns[columnName]);
  }

  getNameCell(name) {
    return this.getRow(name).getByText(name, { exact: true });
  }

  getDragHandle(name) {
    return this.getCell(this.getRow(name), 'handle');
  }

  getGiftCount(name) {
    return this.getCell(this.getRow(name), 'giftCount');
  }

  getDeleteIcon(name) {
    return this.getCell(this.getRow(name), 'delete');
  }

  getModalButton(text) {
    return this.modal.getByRole('button', { name: text, exact: true });
  }

  getToast(text) {
    return this.toasts.filter({ hasText: text }).first();
  }

  getText(text) {
    return this.page.getByText(text, { exact: false }).first();
  }

  // ---- Actions ----
  async goto() {
    await this.page.goto(routes.screen);
  }

  async gotoAndWaitList() {
    const [response] = await Promise.all([this.waitListResponse(), this.goto()]);
    return response;
  }

  waitListResponse() {
    return this.page.waitForResponse((resp) => routes.listApi.test(resp.url()) && resp.request().method() === 'GET');
  }

  /** Điều hướng từ Sidebar: 商品管理 > ギフト管理 > ギフトカテゴリ管理. */
  async openFromSidebar() {
    await this.page.goto(routes.home);
    await this.getSidebarMenu(labels.sidebarParent).click();
    await this.getSidebarMenu(labels.sidebarGroup).click();
    await this.getSidebarLink(labels.sidebarItem).click();
  }

  async expandSidebar() {
    await this.page.goto(routes.home);
    await this.getSidebarMenu(labels.sidebarParent).click();
    await this.getSidebarMenu(labels.sidebarGroup).click();
  }

  async openCreateModal() {
    await this.newButton.click();
  }

  async openEditModal(name) {
    await this.getNameCell(name).click();
  }

  async fillModalName(value) {
    await this.modalInput.fill(value);
  }

  async clickModalButton(text) {
    await this.getModalButton(text).click();
  }

  async submitCreate(value) {
    await this.openCreateModal();
    await this.fillModalName(value);
    await this.clickModalButton(labels.addButton);
  }

  async submitEdit(currentName, value) {
    await this.openEditModal(currentName);
    await this.fillModalName(value);
    await this.clickModalButton(labels.saveButton);
  }

  async openDeleteConfirm(name) {
    await this.getDeleteIcon(name).click();
  }

  async confirmDelete() {
    await this.getModalButton(labels.deleteConfirmButton).click();
  }

  async cancelDelete() {
    await this.getModalButton(labels.cancelButton).click();
  }

  async deleteCategory(name) {
    await this.openDeleteConfirm(name);
    await this.confirmDelete();
  }

  async pressEscape() {
    await this.page.keyboard.press('Escape');
  }

  /** Click vùng nền mờ ngoài modal (góc trên-trái của backdrop, ngoài hộp thoại). */
  async clickBackdrop() {
    await this.backdrop.click({ position: { x: 1, y: 1 } });
  }

  /** Đọc tên category theo thứ tự hiển thị (các dòng đã render). */
  async getNames() {
    return this.rows.evaluateAll(
      (elements, { cell, index }) => elements.map((el) => (el.querySelectorAll(cell)[index]?.textContent ?? '').trim()),
      { cell: selectors.cell, index: columns.name },
    );
  }

  async getGiftCounts() {
    return this.rows.evaluateAll(
      (elements, { cell, index }) => elements.map((el) => (el.querySelectorAll(cell)[index]?.textContent ?? '').trim()),
      { cell: selectors.cell, index: columns.giftCount },
    );
  }

  async getRowCount() {
    return this.rows.count();
  }

  /** Cuộn dòng cuối vào view để kích hoạt infinite scroll (80-90% chiều cao). */
  async scrollToBottom() {
    await this.rows.last().scrollIntoViewIfNeeded();
    await this.page.mouse.wheel(0, 100000);
  }

  /** Cuộn tới khi số dòng không tăng nữa (đã tải hết). Trả về tổng số dòng. */
  async scrollUntilAllLoaded() {
    let previous = -1;
    let current = await this.getRowCount();
    while (current !== previous) {
      previous = current;
      await this.scrollToBottom();
      await this.page.waitForLoadState('networkidle', { timeout: timeouts.list }).catch(() => {});
      current = await this.getRowCount();
    }
    return current;
  }

  /** Kéo thả icon 6 dots của `name` tới trước/sau dòng `targetName` (mouse events tuần tự, tương thích dnd-kit/sortable). */
  async dragBefore(name, targetName) {
    await this.#dragTo(name, targetName, drag.beforeRatio);
  }

  async dragAfter(name, targetName) {
    await this.#dragTo(name, targetName, drag.afterRatio);
  }

  async #dragTo(name, targetName, ratio) {
    const handle = await this.getDragHandle(name).boundingBox();
    const target = await this.getRow(targetName).boundingBox();
    await this.page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await this.page.mouse.down();
    await this.page.mouse.move(target.x + target.width / 2, target.y + target.height * ratio, { steps: drag.steps });
    await this.page.mouse.up();
    await this.page.waitForLoadState('networkidle', { timeout: drag.settleMs }).catch(() => {});
  }
}

/** Probe pulldown `ギフトカテゴリ` ở các màn liên quan (AF200 đăng ký gift / AF300 sửa gift). */
export class GiftCategoryPulldownProbe {
  constructor(page) {
    this.page = page;
    this.options = page.locator(selectors.pulldownOption);
  }

  get trigger() {
    return this.page.getByRole('combobox', { name: labels.giftCategoryField })
      .or(this.page.getByLabel(labels.giftCategoryField)).first();
  }

  getOption(name) {
    return this.options.filter({ hasText: name }).first();
  }

  async open(path) {
    await this.page.goto(path);
    await this.trigger.click();
  }

  async getOptionTexts() {
    return (await this.options.allInnerTexts()).map((text) => text.trim());
  }
}

/** Đọc cột category của AF100 (danh sách gift). */
export class GiftListCategoryProbe {
  constructor(page) {
    this.page = page;
  }

  getCategoryText(text) {
    return this.page.getByText(text, { exact: true }).first();
  }

  async goto(path) {
    await this.page.goto(path);
  }
}

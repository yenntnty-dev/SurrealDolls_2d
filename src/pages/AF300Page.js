// Page Object AF300 - Gift Update / Delete (ギフト更新). CHỈ chứa locator & action, KHÔNG có expect (Rule 05 - Giai đoạn 3).
// Toàn bộ selector lấy từ af300Data.selectors; locator động là phương thức có tham số.
// [Pending Live Verification] Locator suy luận từ label/placeholder tiếng Nhật + shadcn/ui, cần đối chiếu DOM thật.
import * as data from '../test-data/af300Data.js';
import { aa000Data } from '../test-data/aa000Data.js';
import { AA000Page } from './AA000Page.js';
import { timeouts } from '../test-data/commonData.js';

const { labels, placeholders, selectors, routes, uploadFiles } = data;

export class AF300Page {
  constructor(page) {
    this.page = page;
    this.nameInput = page.getByPlaceholder(placeholders.name);
    this.priceInput = page.getByPlaceholder(placeholders.price);
    this.saveButton = this.actionButton(labels.save);
    this.cancelButton = this.actionButton(labels.cancel);
    this.deleteButton = this.actionButton(labels.remove);
    this.dialog = page.locator(selectors.dialog).last();
    this.popover = page.locator(selectors.popover).last();
    this.listbox = page.getByRole('listbox');
    this.breadcrumb = page.locator(selectors.breadcrumb).first();
    this.sidebar = page.locator(selectors.sidebar).first();
    this.listRows = page.locator(selectors.tableRow);
  }

  // ---- Dynamic locators (tham số hóa) ----
  /** Nút cuối form / trong dialog: dùng .last() vì dialog (portal) nằm sau form trong DOM. */
  actionButton(label) {
    return this.page.getByRole('button', { name: label, exact: true }).last();
  }

  getFieldGroup(labelText) {
    return this.page.locator(selectors.formItem).filter({ has: this.page.getByText(labelText, { exact: true }) }).first();
  }

  getFieldError(labelText) {
    return this.getFieldGroup(labelText).locator(selectors.formMessage);
  }

  /** Ô nhập số: 並び順 (label) hoặc ギフト値段 (placeholder). */
  getNumberInput(field) {
    return field === 'price' ? this.priceInput : this.getFieldGroup(labels.sort).locator(selectors.textInput).first();
  }

  getTextInput(field) {
    if (field === 'name') return this.nameInput;
    return this.getNumberInput(field);
  }

  getUploadGroup(kind) {
    return this.getFieldGroup(kind === 'icon' ? labels.icon : labels.content);
  }

  getFileLink(kind, fileName) {
    return this.getUploadGroup(kind).getByText(fileName, { exact: true });
  }

  getFileButton(kind, key) {
    const name = key === 'change' ? labels.change : labels.remove;
    return this.getUploadGroup(kind).getByRole('button', { name, exact: true });
  }

  getFileInput(kind) {
    return this.getUploadGroup(kind).locator(selectors.fileInput);
  }

  getRadio(group, label) {
    return this.page.getByRole('radio', { name: label, exact: true });
  }

  getStatusRadio(key) {
    return this.getRadio('status', key === 'public' ? labels.statusPublic : labels.statusPrivate);
  }

  getAnimationRadio(key) {
    const map = { normal: labels.animationNormal, shutter: labels.animationShutter, continuous: labels.animationContinuous };
    return this.getRadio('animation', map[key]);
  }

  get categoryPulldown() {
    return this.getFieldGroup(labels.category).locator(selectors.combobox).first();
  }

  get plusButton() {
    return this.getFieldGroup(labels.category).getByRole('button', { name: labels.plus, exact: true });
  }

  get popoverInput() {
    return this.popover.getByRole('textbox');
  }

  get popoverAdd() {
    return this.popover.getByRole('button', { name: labels.add, exact: true });
  }

  getOption(text) {
    return this.page.getByRole('option', { name: text, exact: true });
  }

  getSidebarItem(text) {
    return this.sidebar.getByText(text, { exact: true }).first();
  }

  getBreadcrumbItem(text) {
    return this.breadcrumb.getByText(text, { exact: true });
  }

  getListRow(text) {
    return this.listRows.filter({ hasText: text }).first();
  }

  getDialogButton(label) {
    return this.dialog.getByRole('button', { name: label, exact: true });
  }

  getToast(text) {
    return this.page.getByText(text);
  }

  get dialogCancelButton() {
    return this.dialog.getByRole('button', { name: labels.dialogCancelAny });
  }

  getMessage(text) {
    return this.page.getByText(text).first();
  }

  /** Map key tên -> locator dùng cho kiểm tra visible/hidden/enabled/disabled. */
  getControl(key) {
    const map = {
      form: this.nameInput,
      save: this.saveButton,
      cancel: this.cancelButton,
      remove: this.deleteButton,
      listTable: this.listRows.first(),
      charCounter: this.page.locator(selectors.charCounter),
      modal: this.page.locator(selectors.dialog).first(),
      modalImage: this.page.locator(selectors.dialog).first().locator(selectors.modalImage).first(),
      statusPublic: this.getStatusRadio('public'),
      statusPrivate: this.getStatusRadio('private'),
      animationLabel: this.page.getByText(labels.animation, { exact: true }),
      animationNormal: this.getAnimationRadio('normal'),
      animationShutter: this.getAnimationRadio('shutter'),
      animationContinuous: this.getAnimationRadio('continuous'),
      contentUpload: this.getUploadGroup('content').locator(selectors.uploadControl).first(),
      categoryPulldown: this.categoryPulldown,
      priceInput: this.priceInput,
      plusButton: this.plusButton,
      popover: this.popover,
      popoverInput: this.popoverInput,
      popoverAdd: this.popoverAdd,
      listbox: this.listbox,
      dialogClose: this.dialog.getByRole('button', { name: labels.closeButton }).first(),
      blankPage: this.page.locator(selectors.blankPage),
    };
    return map[key];
  }

  // ---- Navigation ----
  async login(identifier, password) {
    const loginPage = new AA000Page(this.page);
    await loginPage.goto();
    return loginPage.login(identifier, password);
  }

  async gotoDetail(id) {
    await this.page.goto(routes.detail(id));
  }

  async gotoList(query) {
    await this.page.goto(query ? routes.listWithKeyword(query) : routes.list);
  }

  async waitReady() {
    await this.nameInput.waitFor({ state: 'visible', timeout: timeouts.pageLoad });
  }

  async openDetail(id) {
    await this.gotoDetail(id);
    await this.waitReady();
  }

  async openFromList(giftName, keyword = giftName) {
    await this.gotoList(keyword);
    await this.getListRow(giftName).locator(selectors.rowEdit).first().click();
    await this.waitReady();
  }

  async expireToken() {
    const tokenKey = aa000Data.selectors.accessTokenStorageKey;
    await this.page.evaluate((source) => {
      const pattern = new RegExp(source, 'i');
      [localStorage, sessionStorage].forEach((store) => {
        Object.keys(store).filter((key) => pattern.test(key)).forEach((key) => store.removeItem(key));
      });
    }, tokenKey.source);
    const cookies = await this.page.context().cookies();
    const keep = cookies.filter((cookie) => !tokenKey.test(cookie.name));
    await this.page.context().clearCookies();
    if (keep.length) await this.page.context().addCookies(keep);
  }

  async logout() {
    await this.page.context().clearCookies();
    await this.page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  }

  // ---- Field actions ----
  async fillText(field, value) {
    await this.getTextInput(field).fill(value);
  }

  async clearField(field) {
    await this.getTextInput(field).fill('');
  }

  /** Gõ từng phím (để kiểm tra chặn ký tự). */
  async typeText(field, value) {
    const input = this.getTextInput(field);
    await input.fill('');
    await input.pressSequentially(value);
  }

  /** Mô phỏng paste: chèn text một lần như thao tác dán. */
  async pasteText(field, value) {
    const input = this.getTextInput(field);
    await input.fill('');
    await input.focus();
    await this.page.keyboard.insertText(value);
  }

  async chooseFile(kind, key) {
    const file = uploadFiles[key]();
    await this.getFileButton(kind, 'change').click().catch(() => {});
    await this.getFileInput(kind).setInputFiles({ name: file.name, mimeType: file.mimeType, buffer: file.buffer });
    return file;
  }

  async removeFile(kind) {
    await this.getFileButton(kind, 'remove').click();
  }

  async previewFile(kind, fileName) {
    await this.getFileLink(kind, fileName).click();
  }

  async closeModal() {
    await this.page.locator(selectors.dialog).first().getByRole('button', { name: labels.closeButton }).first().click();
  }

  async chooseStatus(key) {
    await this.getStatusRadio(key).click();
  }

  async pressArrowDownOnPublic() {
    await this.getStatusRadio('public').focus();
    await this.page.keyboard.press('ArrowDown');
  }

  async chooseAnimation(key) {
    await this.getAnimationRadio(key).click();
  }

  async choosePrice(text) {
    await this.priceInput.click();
    await this.getOption(text).click();
  }

  async openCategory() {
    await this.categoryPulldown.click();
  }

  async pickCategory(name) {
    await this.getOption(name).click();
  }

  async clearCategory() {
    await this.getFieldGroup(labels.category).getByRole('button', { name: labels.clearCategory }).first().click();
  }

  async clickOutside() {
    await this.page.mouse.click(selectors.outsidePoint.x, selectors.outsidePoint.y);
  }

  async openPopover() {
    await this.plusButton.click();
  }

  async fillPopover(value) {
    if (!(await this.popover.isVisible().catch(() => false))) await this.openPopover();
    await this.popoverInput.fill(value);
  }

  // ---- Buttons ----
  async clickSave() {
    await this.saveButton.click();
  }

  /** Bấm 保存 và chờ PATCH hoàn tất (nếu có gọi API). */
  async save(matcher) {
    const wait = this.page.waitForResponse((r) => r.request().method() === 'PATCH' && matcher.test(r.url()), { timeout: timeouts.action }).catch(() => undefined);
    await this.clickSave();
    return wait;
  }

  async doubleClickSave() {
    await this.saveButton.dblclick();
  }

  async clickDelete() {
    await this.deleteButton.click();
  }

  async confirmDelete(matcher) {
    const wait = this.page.waitForResponse((r) => r.request().method() === 'DELETE' && matcher.test(r.url()), { timeout: timeouts.action }).catch(() => undefined);
    await this.getDialogButton(labels.confirmDelete).click();
    return wait;
  }

  async doubleConfirmDelete() {
    await this.getDialogButton(labels.confirmDelete).dblclick();
  }

  async addCategory(matcher) {
    const wait = this.page.waitForResponse((r) => r.request().method() === 'POST' && matcher.test(r.url()), { timeout: timeouts.action }).catch(() => undefined);
    await this.popoverAdd.click();
    return wait;
  }

  async doubleClickAddCategory() {
    await this.popoverAdd.dblclick();
  }

  async clickMenu(key) {
    await this.getSidebarItem(key === 'list' ? labels.sidebarList : labels.sidebarRegister).click();
  }

  async clickBreadcrumb(key) {
    const text = { home: labels.crumbHome, list: labels.crumbList, current: labels.crumbCurrent }[key];
    await this.getBreadcrumbItem(text).click();
  }

  /** Làm chậm mọi request ghi (PATCH/DELETE/POST) để quan sát trạng thái loading. */
  async slowDownWrites() {
    await this.page.route(/\/gift\//, async (route) => {
      if (route.request().method() !== 'GET') await new Promise((resolve) => setTimeout(resolve, timeouts.slowResponse));
      await route.continue();
    });
  }

  async getBreadcrumbTexts() {
    return this.breadcrumb.locator(selectors.breadcrumbItem).allInnerTexts();
  }

  async getOptionTexts() {
    return (await this.page.getByRole('option').allInnerTexts()).map((text) => text.trim());
  }

  async getFieldValue(field) {
    return this.getTextInput(field).inputValue();
  }

  async getPulldownText() {
    return (await this.categoryPulldown.innerText()).trim();
  }
}

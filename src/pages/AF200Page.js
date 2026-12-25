// Page Object AF200 - Gift Create (ギフト登録). CHỈ chứa locator & action, không có expect (Rule 05 - Giai đoạn 3).
// [Pending Live Verification]: locator suy luận từ spec / nhãn tiếng Nhật, cần đối chiếu DOM thực tế Dev-Admin.
import * as af200Data from '../test-data/af200Data.js';

const { selectors, labels, placeholders, routes, urlMatchers, animationTypes } = af200Data;

export class AF200Page {
  constructor(page) {
    this.page = page;
    // ---- Static locators (tham chiếu 100% qua biến tập trung) ----
    this.title = page.locator(selectors.screenTitle);
    this.breadcrumb = page.locator(selectors.breadcrumb);
    this.sidebar = page.locator(selectors.sidebar);
    this.nameInput = page.getByPlaceholder(placeholders.name);
    this.sortOrderInput = this.getFieldGroup(labels.sortOrder).locator(selectors.textInput);
    this.priceGroup = this.getFieldGroup(labels.price);
    this.priceInput = this.priceGroup.locator(selectors.textInput);
    this.priceTrigger = this.priceGroup.locator(selectors.selectTrigger);
    this.categoryGroup = this.getFieldGroup(labels.category);
    this.categoryTrigger = this.categoryGroup.locator(selectors.selectTrigger);
    this.addCategoryButton = this.categoryGroup.locator(selectors.addCategoryButton);
    this.clearCategoryButton = this.categoryGroup.locator(selectors.clearCategory);
    this.popover = page.locator(selectors.popover);
    this.popoverInput = this.popover.locator(selectors.textInput);
    this.popoverSubmit = this.popover.getByRole('button', { name: labels.addCategorySubmit });
    this.options = page.getByRole('option');
    this.submitButton = page.getByRole('button', { name: labels.submit, exact: true });
    this.cancelButton = page.getByRole('button', { name: labels.cancel, exact: true });
    this.confirmDialog = page.locator(selectors.dialog).filter({ hasText: labels.confirmYes });
    this.confirmYes = this.confirmDialog.getByRole('button', { name: labels.confirmYes });
    this.confirmCancel = this.confirmDialog.getByRole('button', { name: labels.confirmCancel, exact: true });
    this.previewModal = page.locator(selectors.dialog).filter({ hasText: labels.previewTitle });
    this.previewClose = this.previewModal.getByRole('button', { name: labels.close });
    this.toast = page.locator(selectors.toast);
    this.fieldErrors = page.locator(selectors.fieldError);
    this.animationRadios = this.getFieldGroup(labels.animationType).getByRole('radio');
    this.statusRadios = this.getFieldGroup(labels.status).getByRole('radio');
  }

  // ---- Dynamic locators (tham số hóa) ----
  getFieldGroup(labelText) {
    return this.page.locator(selectors.fieldGroup).filter({ hasText: labelText });
  }

  getFieldError(labelText) {
    return this.getFieldGroup(labelText).locator(selectors.fieldError);
  }

  getAnimationRadio(typeKey) {
    return this.page.getByRole('radio', { name: labels.animation[typeKey], exact: true });
  }

  getStatusRadio(statusKey) {
    return this.page.getByRole('radio', { name: labels.statusOption[statusKey], exact: true });
  }

  getSidebarItem(name) {
    return this.sidebar.getByText(name, { exact: true });
  }

  getActiveSidebarItem(name) {
    return this.sidebar.locator(selectors.sidebarActiveItem).filter({ hasText: name });
  }

  getBreadcrumbItem(name) {
    return this.breadcrumb.locator(selectors.breadcrumbItem).filter({ hasText: name });
  }

  getUploadBlock(kind) {
    const group = this.getFieldGroup(kind === 'icon' ? labels.icon : labels.content);
    return {
      group,
      fileInput: group.locator(selectors.fileInput),
      uploadButton: group.getByRole('button', { name: labels.upload }),
      changeButton: group.getByRole('button', { name: labels.change }),
      removeButton: group.getByRole('button', { name: labels.remove }),
      uploadLabel: group.getByText(kind === 'icon' ? labels.iconUploadLabel : labels.contentUploadLabel),
      fileLinkLabel: group.getByText(labels.fileLink),
      requiredMark: group.locator(selectors.requiredMark),
      error: group.locator(selectors.fieldError),
    };
  }

  getFileName(kind, fileName) {
    return this.getUploadBlock(kind).group.getByText(fileName, { exact: true });
  }

  getOption(text) {
    return this.page.getByRole('option', { name: text, exact: true });
  }

  getListRow(text) {
    return this.page.locator(selectors.tableRow).filter({ hasText: text });
  }

  // ---- Actions ----
  async goto() {
    await this.page.goto(routes.create);
  }

  async waitReady() {
    await this.nameInput.waitFor({ state: 'visible', timeout: af200Data.timing.pageLoad });
  }

  async open() {
    await this.goto();
    await this.waitReady();
  }

  async selectAnimation(typeKey) {
    await this.getAnimationRadio(typeKey).click();
  }

  async selectStatus(statusKey) {
    await this.getStatusRadio(statusKey).click();
  }

  async typeInto(locator, text) {
    await locator.click();
    await locator.pressSequentially(text);
  }

  /** Mô phỏng paste: focus rồi chèn text một lần (không gõ từng phím). */
  async pasteInto(locator, text) {
    await locator.focus();
    await this.page.keyboard.insertText(text);
  }

  async fillName(value) {
    await this.nameInput.fill(value);
  }

  async fillSortOrder(value) {
    await this.sortOrderInput.fill(value);
  }

  /** Chọn giá theo kiểu演出: 通常 = nhập tự do; シャッター/継続 = chọn trong pulldown. */
  async choosePrice(typeKey, price) {
    if (animationTypes[typeKey].prices) {
      await this.priceTrigger.click();
      await this.getOption(af200Data.formatThousands(price)).click();
    } else {
      await this.priceInput.fill(String(price));
    }
  }

  async openCategoryList() {
    await this.categoryTrigger.click();
  }

  async chooseCategory(categoryName) {
    await this.openCategoryList();
    await this.getOption(categoryName).click();
  }

  async setFile(kind, file) {
    await this.getUploadBlock(kind).fileInput.setInputFiles(file);
  }

  /** Điền form hợp lệ theo dữ liệu `form` (xem buildGiftForm). */
  async fillForm(form) {
    if (form.type !== 'normal') await this.selectAnimation(form.type);
    await this.fillName(form.name);
    await this.fillSortOrder(form.sortOrder);
    await this.choosePrice(form.type, form.price);
    if (form.icon) await this.setFile('icon', form.icon);
    if (form.content) await this.setFile('content', form.content);
    if (form.categoryName) await this.chooseCategory(form.categoryName);
    if (form.status === 'private') await this.selectStatus('private');
  }

  async submit() {
    await this.submitButton.click();
  }

  /** Bấm 登録 và chờ response của POST /gift/ (trả về response). */
  async submitAndWaitCreate() {
    const [response] = await Promise.all([this.page.waitForResponse((r) => urlMatchers.giftPost(r.request())), this.submit()]);
    return response;
  }

  /** Bấm 登録 và bắt request POST /gift/ (trả về request để đọc body). */
  async submitAndCaptureRequest() {
    const [request] = await Promise.all([this.page.waitForRequest(urlMatchers.giftPost), this.submit()]);
    return request;
  }

  /** Đếm các request mà trang gửi tới matcher; trả về mảng (dùng để kiểm tra không gọi API). */
  watchRequests(matcher) {
    const seen = [];
    this.page.on('request', (request) => { if (matcher(request)) seen.push(request); });
    return seen;
  }

  async openCategoryPopover() {
    await this.addCategoryButton.click();
  }

  async addCategory(name) {
    await this.openCategoryPopover();
    await this.popoverInput.fill(name);
    await this.popoverSubmit.click();
  }

  /** Mở modal xem trước bằng cách bấm tên file đã upload. */
  async openPreview(kind, fileName) {
    await this.getFileName(kind, fileName).click();
  }
}

// UI test data cho AA000 (Login Admin). Selector, label, message tập trung tại đây (Rule 05 - 2.3).
import { charsets, injectionPayloads, lengths } from './commonData.js';
import { repeatChar, mixedCaseText } from '../utils/helpers.js';

export const aa000Data = {
  routes: {
    login: '/sign-in/',
    // Màn nội bộ bất kỳ để kiểm tra redirect khi chưa đăng nhập (AA000-4)
    protectedSample: '/',
    signInPattern: /\/sign-in/,
    // [Pending Live Verification] đường dẫn AB001 (quên mật khẩu) chưa có trong spec AA000
    forgotPasswordPattern: /forgot|reset|password/i,
  },

  labels: {
    title: 'ログイン',
    emailOrId: 'メール/ID',
    password: 'パスワード',
    forgotPassword: 'パスワードを忘れた方',
    loginButton: 'ログイン',
  },

  placeholders: {
    emailOrId: 'メールアドレス・ID入力',
    password: 'パスワード入力',
  },

  // [Pending Live Verification] selector suy luận từ spec, cần đối chiếu DOM thực tế trên Dev-Admin
  selectors: {
    cardTitle: '[data-slot="card-title"]', // tiêu đề form; tránh getByText('ログイン') trùng với nút submit
    errorBanner: '[role="alert"], .alert, .error-message, .toast-error',
    fieldGroup: '.form-group, .field, [class*="form-item"], [class*="field"]',
    fieldError: '.error, .error-text, .invalid-feedback, [class*="error"]',
    accessTokenStorageKey: /token/i,
  },

  errorMessages: {
    invalidCredentials: 'メールアドレス・IDまたはパスワードが一致しません。もう一度入力してください。', // MSG10
    passwordExpired: 'パスワードの有効期限（30日）が切れています。パスワードの再設定を行ってください。', // MSG260
    attemptsExceeded: 'ログイン試行回数が上限に達しました。しばらくしてから再度お試しください。', // MSG271
    requiredPattern: /空欄にできません/, // CMMSG29: {Field}は空欄にできません。
  },

  japaneseTextPattern: /[぀-ヿ一-龯]/,

  // Ma trận nhập liệu: ô メール/ID (AA000-11..16)
  emailInputMatrix: [
    { id: 'AA000-11', title: 'chữ hoa, chữ thường', value: () => mixedCaseText() },
    { id: 'AA000-12', title: 'ký tự số', value: () => charsets.digits },
    { id: 'AA000-13', title: 'ký tự đặc biệt', value: () => charsets.special },
    { id: 'AA000-14', title: 'space ở đầu', value: () => ` ${mixedCaseText()}` },
    { id: 'AA000-15', title: 'chuỗi rất dài', value: () => repeatChar(lengths.long) },
    { id: 'AA000-16', title: 'tiếng Nhật', value: () => charsets.japanese },
  ],

  // Ma trận nhập liệu: ô パスワード (AA000-20..22)
  passwordInputMatrix: [
    { id: 'AA000-20', title: 'ký tự đặc biệt', value: () => charsets.special },
    { id: 'AA000-21', title: 'space ở đầu và cuối', value: () => ` ${mixedCaseText()} ` },
    { id: 'AA000-22', title: 'chuỗi rất dài', value: () => repeatChar(lengths.long) },
  ],

  injection: {
    sql: injectionPayloads.sqlOrTrue,
    xss: injectionPayloads.script,
  },
  anyPasswordLength: 12,
};

// Dữ liệu dùng chung, KHÔNG phụ thuộc module khác (tránh vòng import với helpers).
export const timeouts = {
  test: 60000,
  expect: 10000,
  pageLoad: 15000,
  action: 10000,
  request: 20000,
  slowResponse: 1500, // độ trễ giả lập để kiểm tra trạng thái loading
  longPoll: 4000,
  apiMinInterval: 600, // nghỉ tối thiểu giữa 2 request vào endpoint đăng nhập (tránh bị 429 do giới hạn tốc độ)
  api429Retries: 3, // số lần thử lại khi vẫn nhận 429
  api429Backoff: 5000, // chờ (ms) khi 429 không có header Retry-After
};

export const testDomains = { email: 'example.invalid' };

export const charsets = {
  fillChar: 'a',
  passwordSuffix: 'aA1!',
  mixedCase: 'AbCdEfGhIj',
  digits: '1234567890',
  special: '@#$%^&*()',
  japanese: 'テスト管理者ひらがな漢字',
  vietnamese: 'Nguyễn Văn Hồng',
  emoji: '😀',
  controlChars: 'a\nb\u0000c',
};

export const injectionPayloads = {
  sqlOrTrue: "' OR 1=1 --",
  sqlPasswordOrTrue: "' OR '1'='1",
  script: '<script>window.__aa000Xss=1</script>',
  scriptAlert: '<script>alert(1)</script>',
  noSqlNotEqual: { $ne: null },
};

export const lengths = { long: 300, veryLong: 10000 };
export const evilOrigin = 'https://evil.example.com';

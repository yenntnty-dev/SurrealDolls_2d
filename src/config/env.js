// Nạp biến môi trường tập trung (Rule 05 - Giai đoạn 1, Cấp 1). Không gán cứng URL / tài khoản ở bất kỳ file nào khác.
import 'dotenv/config';

const read = (key, fallback = '') => (process.env[key] ?? fallback).trim();

export const env = {
  baseUrl: read('BASE_URL'),
  apiBaseUrl: read('API_BASE_URL') || read('BASE_URL'),
  apiLoginPath: read('API_LOGIN_PATH', '/admin/auth/login/'),
  basicAuthUser: read('BASIC_AUTH_USER'),
  basicAuthPass: read('BASIC_AUTH_PASS'),
  adminEmail: read('ADMIN_EMAIL'),
  adminLoginId: read('ADMIN_LOGIN_ID'),
  adminPassword: process.env.ADMIN_PASSWORD ?? '', // giữ nguyên, không trim: mật khẩu có thể chứa space
  protectedApiPath: read('PROTECTED_API_PATH'),
  db: {
    host: read('DB_HOST'),
    port: Number(read('DB_PORT', '0')),
    database: read('DB_NAME'),
    user: read('DB_USER'),
    password: process.env.DB_PASSWORD ?? '',
    loginLogTable: read('DB_LOGIN_LOG_TABLE'),
    loginLogUserColumn: read('DB_LOGIN_LOG_USER_COLUMN'),
    loginLogStatusColumn: read('DB_LOGIN_LOG_STATUS_COLUMN'),
    loginLogTimeColumn: read('DB_LOGIN_LOG_TIME_COLUMN'),
  },
};

export const hasAdminCredentials = () => Boolean(env.adminEmail && env.adminPassword);
export const hasDbConfig = () =>
  Boolean(env.db.host && env.db.port && env.db.database && env.db.user && env.db.loginLogTable
    && env.db.loginLogUserColumn && env.db.loginLogStatusColumn && env.db.loginLogTimeColumn);

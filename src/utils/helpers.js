// Dynamic data helpers (Rule 05 - Giai đoạn 1, Cấp 3): sinh dữ liệu động, không gán cứng literal.
import { randomUUID } from 'node:crypto';
import { testDomains, charsets } from '../test-data/commonData.js';

export const uuid = () => randomUUID();
export const shortId = (len = 8) => uuid().replace(/-/g, '').slice(0, len);

export const uniqueEmail = (prefix = 'qa') => `${prefix}.${Date.now()}.${shortId(6)}@${testDomains.email}`;
export const uniqueLoginId = (prefix = 'qa') => `${prefix}${shortId(10)}`;
export const uniquePassword = () => `${shortId(6)}${charsets.passwordSuffix}`;

export const repeatChar = (length, char = charsets.fillChar) => char.repeat(length);

/** Đảo hoa/thường toàn bộ chữ cái của chuỗi. */
export const swapCase = (text) =>
  [...text].map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join('');

/** Chuỗi xen kẽ hoa/thường dựa trên bộ ký tự chữ tập trung. */
export const mixedCaseText = () => charsets.mixedCase;

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Thu thập toàn bộ tên key (đệ quy) của một object JSON. */
export const collectKeys = (value, keys = []) => {
  if (Array.isArray(value)) value.forEach((v) => collectKeys(v, keys));
  else if (value && typeof value === 'object') {
    Object.entries(value).forEach(([k, v]) => { keys.push(k); collectKeys(v, keys); });
  }
  return keys;
};

/** Tìm chuỗi token đầu tiên có tên key khớp regex trong object JSON. */
export const findTokenValue = (value, keyPattern) => {
  if (!value || typeof value !== 'object') return undefined;
  for (const [k, v] of Object.entries(value)) {
    if (keyPattern.test(k) && typeof v === 'string' && v.length > 0) return v;
    const nested = findTokenValue(v, keyPattern);
    if (nested) return nested;
  }
  return undefined;
};

export const safeJson = async (response) => {
  try { return await response.json(); } catch { return undefined; }
};

export const bodyText = async (response) => {
  try { return await response.text(); } catch { return ''; }
};

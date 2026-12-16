import crypto from "node:crypto";
import { query, one, NOW } from "./db.js";
import { HttpError, secret } from "./util.js";

// ---------- Mã hóa dữ liệu nhạy cảm (khóa 2FA) bằng AES-256-GCM ----------
const key = () => crypto.createHash("sha256").update("enc|" + secret()).digest();
export function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64")).join(".");
}
export function decrypt(blob) {
  const [iv, tag, enc] = blob.split(".").map((x) => Buffer.from(x, "base64"));
  const d = crypto.createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
}
export const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");

// ---------- TOTP (RFC 6238), tương thích Google Authenticator, Microsoft Authenticator, Authy ----------
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function base32Encode(buf) {
  let bits = "";
  for (const b of buf) bits += b.toString(2).padStart(8, "0");
  let out = "";
  for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)];
  return out;
}
export function base32Decode(s) {
  let bits = "";
  for (const ch of s.replace(/=+$/, "").toUpperCase()) {
    const v = B32.indexOf(ch);
    if (v < 0) continue;
    bits += v.toString(2).padStart(5, "0");
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}
export const newTotpSecret = () => base32Encode(crypto.randomBytes(20));

export function totpAt(secretB32, step) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac("sha1", base32Decode(secretB32)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1000000).padStart(6, "0");
}
// Cho phép lệch ±1 bước (30 giây) giữa đồng hồ điện thoại và máy chủ
export function verifyTotp(secretB32, code, now = Date.now()) {
  const c = String(code || "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return false;
  const step = Math.floor(now / 30000);
  let okAny = false;
  for (const d of [-1, 0, 1]) {
    const exp = totpAt(secretB32, step + d);
    if (crypto.timingSafeEqual(Buffer.from(exp), Buffer.from(c))) okAny = true;
  }
  return okAny;
}
export const otpauthUri = (secretB32, account) =>
  `otpauth://totp/${encodeURIComponent("HRLMS:" + account)}?secret=${secretB32}&issuer=HRLMS&algorithm=SHA1&digits=6&period=30`;

// ---------- Mã dự phòng (dùng một lần khi mất điện thoại) ----------
export function newBackupCodes(n = 8) {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: n }, () => {
    const r = crypto.randomBytes(8);
    const s = Array.from(r, (b) => A[b % A.length]).join("");
    return `${s.slice(0, 4)}-${s.slice(4)}`;
  });
}
export const normBackup = (c) => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const hashBackup = (c) => sha256("bk|" + normBackup(c));

// ---------- Giới hạn tần suất (lưu trong database vì các hàm serverless không dùng chung bộ nhớ) ----------
export async function rateLimit(key, max, windowSec, message) {
  const r = await one(
    `INSERT INTO rate_limits (key, count, "resetAt") VALUES ($1, 1, ${NOW} + ($2 || ' seconds')::interval)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN rate_limits."resetAt" < ${NOW} THEN 1 ELSE rate_limits.count + 1 END,
       "resetAt" = CASE WHEN rate_limits."resetAt" < ${NOW} THEN EXCLUDED."resetAt" ELSE rate_limits."resetAt" END
     RETURNING count`,
    [key, String(windowSec)]
  );
  if (r.count > max) throw new HttpError(429, message || "Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút");
  // dọn các bản ghi đã hết hạn thỉnh thoảng
  if (Math.random() < 0.02) query(`DELETE FROM rate_limits WHERE "resetAt" < ${NOW}`).catch(() => {});
}
export async function rateReset(key) {
  await query("DELETE FROM rate_limits WHERE key=$1", [key]);
}

// ---------- Mật khẩu đủ mạnh ----------
export function passwordProblem(p) {
  if (typeof p !== "string" || p.length < 8) return "Mật khẩu mới phải có từ 8 ký tự";
  if (p.length > 100) return "Mật khẩu tối đa 100 ký tự";
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return "Mật khẩu mới phải gồm cả chữ và số";
  return null;
}

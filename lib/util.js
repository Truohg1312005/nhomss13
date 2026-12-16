import crypto from "node:crypto";

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const fail = (message) => new HttpError(400, message);
export const notFound = (message) => new HttpError(404, message);
export const forbidden = (message = "Bạn không có quyền thực hiện chức năng này") => new HttpError(403, message);

export const ok = (message, extra = {}) => ({ message, ...extra });

// ---------- Ngày giờ (múi giờ Việt Nam) ----------
const pad = (n) => String(n).padStart(2, "0");
export function todayVN() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()); // YYYY-MM-DD
}
export const DATE_RX = /^\d{4}-\d{2}-\d{2}$/;
export function isDate(s) {
  if (typeof s !== "string" || !DATE_RX.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
export function toUTC(s) {
  return new Date(s + "T00:00:00Z");
}
export function fmtDate(d) {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
export function addDays(s, n) {
  const d = toUTC(s);
  d.setUTCDate(d.getUTCDate() + n);
  return fmtDate(d);
}
export function addMonths(s, n) {
  const d = toUTC(s);
  d.setUTCMonth(d.getUTCMonth() + n);
  return fmtDate(d);
}
// 1 = thứ 2 ... 7 = chủ nhật
export function dow(s) {
  const w = toUTC(s).getUTCDay();
  return w === 0 ? 7 : w;
}
export function dayDiff(a, b) {
  return Math.round((toUTC(b) - toUTC(a)) / 86400000);
}
export const dmy = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
export const dm = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;

// ---------- Dữ liệu vào ----------
export const str = (v) => (typeof v === "string" ? v.trim() : "");
export const intOrNull = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isInteger(n) ? n : NaN;
};
export const numOrNull = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
};
export const isHalf = (n) => Math.abs(n * 2 - Math.round(n * 2)) < 1e-9;

export function paging(q) {
  let page = parseInt(q.page, 10);
  let pageSize = parseInt(q.pageSize, 10);
  if (!(page >= 1)) page = 1;
  if (!(pageSize >= 1) || pageSize > 100) pageSize = 10;
  return { page, pageSize, offset: (page - 1) * pageSize };
}
export const like = (s) => "%" + s.replace(/[\\%_]/g, (m) => "\\" + m) + "%";

// Trình dựng tham số cho câu lệnh SQL
export class QB {
  constructor() {
    this.params = [];
  }
  add(v) {
    this.params.push(v);
    return "$" + this.params.length;
  }
}

// Sinh mật khẩu tạm ngẫu nhiên 10 ký tự (có chữ hoa, thường, số, ký tự đặc biệt)
export function newTempPassword() {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ", lower = "abcdefghijkmnopqrstuvwxyz", digit = "23456789", special = "@#$%";
  const all = upper + lower + digit;
  const pick = (s) => s[crypto.randomInt(s.length)];
  const chars = [pick(upper), pick(lower), pick(digit), pick(special)];
  while (chars.length < 10) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

// ---------- JWT HS256 (không cần thư viện ngoài) ----------
const b64 = (b) => Buffer.from(b).toString("base64url");
export function secret() {
  return (
    process.env.JWT_SECRET ||
    crypto.createHash("sha256").update("hrlms|" + (process.env.DATABASE_URL || process.env.POSTGRES_URL || "dev")).digest("hex")
  );
}
export function signToken(payload, hours = 8) {
  const header = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + hours * 3600 }));
  const sig = crypto.createHmac("sha256", secret()).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}
export function verifyToken(token) {
  const parts = (token || "").split(".");
  if (parts.length !== 3) return null;
  const expect = crypto.createHmac("sha256", secret()).update(`${parts[0]}.${parts[1]}`).digest();
  let got;
  try {
    got = Buffer.from(parts[2], "base64url");
  } catch {
    return null;
  }
  if (got.length !== expect.length || !crypto.timingSafeEqual(got, expect)) return null;
  try {
    const p = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (!p.exp || p.exp < Date.now() / 1000) return null;
    return p;
  } catch {
    return null;
  }
}

// ---------- Phạm vi xem nhân viên ----------
// Quản trị xem tất cả; Quản lý xem nhân viên đơn vị mình (trưởng phòng hoặc quản lý trực tiếp); Nhân viên chỉ xem bản thân.
export function visibleSql(qb, role, eid, includeSelf, a = "e") {
  if (role === "ADMIN") return "TRUE";
  if (role === "MANAGER") {
    const p = qb.add(eid);
    const scope = `(${a}."managerId" = ${p} OR ${a}."departmentId" IN (SELECT id FROM departments WHERE "managerId" = ${p}))`;
    return includeSelf ? `(${a}.id = ${p} OR ${scope})` : `(${a}.id <> ${p} AND ${scope})`;
  }
  return includeSelf ? `${a}.id = ${qb.add(eid)}` : "FALSE";
}

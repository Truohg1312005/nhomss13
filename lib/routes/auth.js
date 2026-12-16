import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { query, one, rows, NOW } from "../db.js";
import { fail, HttpError, signToken, verifyToken, str } from "../util.js";
import { logAudit } from "../audit.js";
import {
  encrypt, decrypt, sha256, newTotpSecret, otpauthUri, verifyTotp, newBackupCodes, hashBackup,
  rateLimit, rateReset, passwordProblem,
} from "../security.js";
import { sendMail, mailEnabled } from "../mail.js";

const MSG_WRONG = "Sai tên đăng nhập hoặc mật khẩu";
const MSG_LOCKED15 = "Tài khoản bị khóa 15 phút, vui lòng thử lại sau";

const userInfo = (a) => ({
  employeeId: a.employeeId,
  code: a.code,
  fullName: a.fullName,
  role: a.role,
  mustChangePassword: a.mustChangePassword,
  twoFactor: !!a.totpEnabled,
});
const makeToken = (a) =>
  signToken({ aid: a.id, eid: a.employeeId, name: a.fullName, role: a.role, mcp: a.mustChangePassword ? "1" : "0" });

const ACC = `SELECT a.*, e.code, e."fullName", e.email, e.status AS "empStatus", (a."lockedUntil" > ${NOW}) AS "stillLocked"
             FROM accounts a JOIN employees e ON e.id = a."employeeId"`;

const expired = () => new HttpError(401, "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại");

// Hoàn tất đăng nhập: xóa bộ đếm sai, ghi nhật ký, trả token
async function finishLogin(acc) {
  await query(`UPDATE accounts SET "failedCount"=0, "lockedUntil"=NULL, "lastLoginAt"=${NOW} WHERE id=$1`, [acc.id]);
  await logAudit({ actorId: acc.employeeId, actorName: acc.fullName, actorRole: acc.role, action: "Đăng nhập", entity: "Tài khoản", entityId: acc.id,
    detail: `Tên đăng nhập: ${acc.username}${acc.totpEnabled ? "; có xác thực 2 lớp" : ""}` });
  return { token: makeToken(acc), user: userInfo(acc) };
}

// Kiểm tra mã 6 số của ứng dụng xác thực, hoặc mã dự phòng (dùng một lần)
async function checkSecondFactor(acc, code) {
  const c = String(code || "").trim();
  if (!c) return false;
  if (/^\d{3}\s?\d{3}$/.test(c)) {
    return !!acc.totpSecret && verifyTotp(decrypt(acc.totpSecret), c);
  }
  const hashes = JSON.parse(acc.backupCodes || "[]");
  const h = hashBackup(c);
  const i = hashes.indexOf(h);
  if (i < 0) return false;
  hashes.splice(i, 1);
  await query(`UPDATE accounts SET "backupCodes"=$1, "updatedAt"=${NOW} WHERE id=$2`, [JSON.stringify(hashes), acc.id]);
  return true;
}

export default [
  ["POST", "/api/auth/login", "public", async ({ body, ip }) => {
    const username = str(body.username);
    const password = typeof body.password === "string" ? body.password : "";
    if (!username) throw fail("Vui lòng nhập tên đăng nhập");
    if (!password) throw fail("Vui lòng nhập mật khẩu");
    await rateLimit(`login:ip:${ip}`, 40, 600, "Bạn đăng nhập sai quá nhiều lần, vui lòng thử lại sau 10 phút");

    const acc = await one(`${ACC} WHERE a.username = $1`, [username]);
    if (!acc) {
      await logAudit({ actorName: username, action: "Đăng nhập thất bại", entity: "Tài khoản", detail: "Tên đăng nhập không tồn tại" });
      throw new HttpError(401, MSG_WRONG);
    }

    if (acc.lockedUntil && acc.stillLocked) throw new HttpError(401, MSG_LOCKED15);
    if (acc.lockedUntil) {
      acc.failedCount = 0;
      acc.lockedUntil = null;
    }

    if (!bcrypt.compareSync(password, acc.passwordHash)) {
      const failed = acc.failedCount + 1;
      let message = MSG_WRONG;
      if (failed >= 5) {
        await query(
          `UPDATE accounts SET "failedCount"=$1, "lockedUntil"=${NOW} + interval '15 minutes', "updatedAt"=${NOW} WHERE id=$2`,
          [failed, acc.id]
        );
        message = MSG_LOCKED15;
      } else {
        await query(`UPDATE accounts SET "failedCount"=$1, "lockedUntil"=NULL, "updatedAt"=${NOW} WHERE id=$2`, [failed, acc.id]);
      }
      await logAudit({ actorId: acc.employeeId, actorName: acc.fullName, actorRole: acc.role, action: failed >= 5 ? "Tài khoản bị khóa tạm do nhập sai" : "Đăng nhập thất bại",
        entity: "Tài khoản", entityId: acc.id, detail: `Tên đăng nhập: ${username}; lần sai: ${failed}` });
      throw new HttpError(401, message);
    }

    if (acc.status === "LOCKED") throw new HttpError(401, "Tài khoản đã bị khóa, vui lòng liên hệ quản trị");

    // Tài khoản bật xác thực 2 lớp: cần thêm mã từ ứng dụng xác thực
    if (acc.totpEnabled) {
      return { requiresTwoFactor: true, challengeToken: signToken({ cid: acc.id }, 5 / 60) };
    }
    return finishLogin(acc);
  }],

  ["POST", "/api/auth/login-2fa", "public", async ({ body }) => {
    const p = verifyToken(body.challengeToken);
    if (!p || !p.cid) throw new HttpError(401, "Phiên xác thực đã hết hạn, vui lòng đăng nhập lại");
    await rateLimit(`2fa:${p.cid}`, 8, 300, "Nhập sai mã quá nhiều lần, vui lòng đăng nhập lại sau 5 phút");
    const acc = await one(`${ACC} WHERE a.id = $1`, [p.cid]);
    if (!acc || acc.status === "LOCKED" || !acc.totpEnabled) throw new HttpError(401, "Phiên xác thực đã hết hạn, vui lòng đăng nhập lại");
    if (!(await checkSecondFactor(acc, body.code))) {
      await logAudit({ actorId: acc.employeeId, actorName: acc.fullName, actorRole: acc.role, action: "Nhập sai mã xác thực 2 lớp", entity: "Tài khoản", entityId: acc.id });
      throw new HttpError(401, "Mã xác thực không đúng hoặc đã hết hạn");
    }
    await rateReset(`2fa:${p.cid}`);
    return finishLogin(acc);
  }],

  ["GET", "/api/auth/me", undefined, async ({ user }) => {
    const acc = await one(`${ACC} WHERE a.id = $1`, [user.aid]);
    if (!acc) throw expired();
    return userInfo(acc);
  }],

  ["POST", "/api/auth/change-password", undefined, async ({ user, body }) => {
    const acc = await one(`${ACC} WHERE a.id = $1`, [user.aid]);
    if (!acc) throw expired();
    const current = typeof body.currentPassword === "string" ? body.currentPassword : "";
    const next = typeof body.newPassword === "string" ? body.newPassword : "";
    const confirm = typeof body.confirmPassword === "string" ? body.confirmPassword : "";

    if (!bcrypt.compareSync(current, acc.passwordHash)) throw fail("Mật khẩu hiện tại không đúng");
    const problem = passwordProblem(next);
    if (problem) throw fail(problem);
    if (next !== confirm) throw fail("Mật khẩu nhập lại không khớp");
    if (next === current) throw fail("Mật khẩu mới phải khác mật khẩu hiện tại");

    await query(
      `UPDATE accounts SET "passwordHash"=$1, "mustChangePassword"=false, "updatedAt"=${NOW} WHERE id=$2`,
      [bcrypt.hashSync(next, 10), acc.id]
    );
    acc.mustChangePassword = false;
    return { message: "Đổi mật khẩu thành công", token: makeToken(acc), user: userInfo(acc) };
  }],

  // ----- Quên mật khẩu -----
  ["POST", "/api/auth/forgot-password", "public", async ({ body, ip, origin }) => {
    const ident = str(body.identifier);
    if (!ident) throw fail("Vui lòng nhập tên đăng nhập hoặc email");
    await rateLimit(`forgot:ip:${ip}`, 6, 3600, "Bạn gửi yêu cầu quá nhiều lần, vui lòng thử lại sau 1 giờ");
    const generic = {
      message: mailEnabled()
        ? "Nếu thông tin đúng, hệ thống đã gửi email hướng dẫn đặt lại mật khẩu. Liên kết có hiệu lực 30 phút."
        : "Yêu cầu đã được ghi nhận và gửi tới quản trị viên. Quản trị sẽ cấp lại mật khẩu cho bạn.",
    };

    const acc = await one(`${ACC} WHERE (lower(a.username) = lower($1) OR lower(e.email) = lower($1)) AND a.status='ACTIVE' AND e.status <> 'RESIGNED' LIMIT 1`, [ident]);
    if (!acc) return generic;
    try {
      await rateLimit(`forgot:acc:${acc.id}`, 3, 3600);
    } catch {
      return generic; // không tiết lộ việc tài khoản có tồn tại
    }

    let sent = false;
    if (mailEnabled() && acc.email) {
      const token = crypto.randomBytes(32).toString("hex");
      await query(`UPDATE password_resets SET "usedAt"=${NOW} WHERE "accountId"=$1 AND "usedAt" IS NULL`, [acc.id]);
      await query(
        `INSERT INTO password_resets ("accountId","tokenHash","expiresAt") VALUES ($1,$2,${NOW} + interval '30 minutes')`,
        [acc.id, sha256(token)]
      );
      const link = `${origin}/dat-lai-mat-khau?token=${token}`;
      sent = await sendMail({
        to: acc.email,
        subject: "HRLMS - Đặt lại mật khẩu",
        html: `<p>Xin chào ${acc.fullName},</p><p>Hệ thống nhận được yêu cầu đặt lại mật khẩu cho tài khoản <b>${acc.username}</b>.</p>
               <p><a href="${link}">Bấm vào đây để đặt mật khẩu mới</a> (liên kết có hiệu lực 30 phút, chỉ dùng được một lần).</p>
               <p>Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>`,
      });
    }
    if (!sent) {
      // Không gửi được email: báo cho quản trị để cấp mật khẩu tạm
      const admins = await rows(`SELECT "employeeId" FROM accounts WHERE role='ADMIN' AND status='ACTIVE' AND id <> $1`, [acc.id]);
      for (const a of admins)
        await query(`INSERT INTO notifications ("recipientId", content) VALUES ($1,$2)`,
          [a.employeeId, `${acc.fullName} (${acc.username}) yêu cầu cấp lại mật khẩu. Vào mục Tài khoản, chọn "Cấp MK tạm" cho người này.`]);
    }
    await logAudit({ actorId: acc.employeeId, actorName: acc.fullName, actorRole: acc.role, action: "Yêu cầu quên mật khẩu", entity: "Tài khoản", entityId: acc.id,
      detail: sent ? "Đã gửi email đặt lại mật khẩu" : "Đã báo quản trị cấp lại mật khẩu" });
    return generic;
  }],

  ["GET", "/api/auth/reset-password/check", "public", async ({ q }) => {
    const r = await one(`SELECT 1 FROM password_resets WHERE "tokenHash"=$1 AND "usedAt" IS NULL AND "expiresAt" > ${NOW}`, [sha256(String(q.token || ""))]);
    return { valid: !!r };
  }],

  ["POST", "/api/auth/reset-password", "public", async ({ body, ip }) => {
    await rateLimit(`reset:ip:${ip}`, 15, 3600, "Bạn thử quá nhiều lần, vui lòng thử lại sau 1 giờ");
    const next = typeof body.newPassword === "string" ? body.newPassword : "";
    const confirm = typeof body.confirmPassword === "string" ? body.confirmPassword : "";
    const problem = passwordProblem(next);
    if (problem) throw fail(problem);
    if (next !== confirm) throw fail("Mật khẩu nhập lại không khớp");

    const r = await one(
      `SELECT pr.id, a.id AS "accountId", a.status, a.username, a.role, a."employeeId", e."fullName"
       FROM password_resets pr JOIN accounts a ON a.id=pr."accountId" JOIN employees e ON e.id=a."employeeId"
       WHERE pr."tokenHash"=$1 AND pr."usedAt" IS NULL AND pr."expiresAt" > ${NOW}`,
      [sha256(String(body.token || ""))]
    );
    if (!r || r.status !== "ACTIVE") throw fail("Liên kết không hợp lệ hoặc đã hết hạn, vui lòng gửi yêu cầu mới");
    await query(
      `UPDATE accounts SET "passwordHash"=$1, "mustChangePassword"=false, "failedCount"=0, "lockedUntil"=NULL, "updatedAt"=${NOW} WHERE id=$2`,
      [bcrypt.hashSync(next, 10), r.accountId]
    );
    await query(`UPDATE password_resets SET "usedAt"=${NOW} WHERE "accountId"=$1 AND "usedAt" IS NULL`, [r.accountId]);
    await logAudit({ actorId: r.employeeId, actorName: r.fullName, actorRole: r.role, action: "Đặt lại mật khẩu qua email", entity: "Tài khoản", entityId: r.accountId });
    return { message: "Đặt lại mật khẩu thành công, bạn có thể đăng nhập bằng mật khẩu mới" };
  }],

  // ----- Xác thực 2 lớp -----
  ["GET", "/api/auth/2fa", undefined, async ({ user }) => {
    const a = await one(`SELECT "totpEnabled", "backupCodes" FROM accounts WHERE id=$1`, [user.aid]);
    return { enabled: !!a?.totpEnabled, backupLeft: a?.totpEnabled ? JSON.parse(a.backupCodes || "[]").length : 0 };
  }],

  ["POST", "/api/auth/2fa/setup", undefined, async ({ user }) => {
    const a = await one(`SELECT username, "totpEnabled" FROM accounts WHERE id=$1`, [user.aid]);
    if (a.totpEnabled) throw fail("Tài khoản đã bật xác thực 2 lớp");
    const secret = newTotpSecret();
    await query(`UPDATE accounts SET "totpSecret"=$1, "updatedAt"=${NOW} WHERE id=$2`, [encrypt(secret), user.aid]);
    return { secret, uri: otpauthUri(secret, a.username) };
  }],

  ["POST", "/api/auth/2fa/enable", undefined, async ({ user, body }) => {
    await rateLimit(`2fa-setup:${user.aid}`, 10, 600, "Nhập sai mã quá nhiều lần, vui lòng thử lại sau ít phút");
    const a = await one(`SELECT "totpSecret", "totpEnabled" FROM accounts WHERE id=$1`, [user.aid]);
    if (a.totpEnabled) throw fail("Tài khoản đã bật xác thực 2 lớp");
    if (!a.totpSecret) throw fail("Vui lòng bấm Bắt đầu thiết lập trước");
    if (!verifyTotp(decrypt(a.totpSecret), body.code)) throw fail("Mã không đúng, hãy kiểm tra lại ứng dụng xác thực");
    const codes = newBackupCodes();
    await query(`UPDATE accounts SET "totpEnabled"=true, "backupCodes"=$1, "updatedAt"=${NOW} WHERE id=$2`, [JSON.stringify(codes.map(hashBackup)), user.aid]);
    await logAudit({ user, action: "Bật xác thực 2 lớp", entity: "Tài khoản", entityId: user.aid });
    return { message: "Đã bật xác thực 2 lớp", backupCodes: codes };
  }],

  ["POST", "/api/auth/2fa/disable", undefined, async ({ user, body }) => {
    await rateLimit(`2fa-off:${user.aid}`, 8, 600, "Thao tác quá nhiều lần, vui lòng thử lại sau ít phút");
    const a = await one(`SELECT * FROM accounts WHERE id=$1`, [user.aid]);
    if (!a.totpEnabled) throw fail("Tài khoản chưa bật xác thực 2 lớp");
    if (!bcrypt.compareSync(typeof body.password === "string" ? body.password : "", a.passwordHash)) throw fail("Mật khẩu không đúng");
    if (!(await checkSecondFactor(a, body.code))) throw fail("Mã xác thực không đúng");
    await query(`UPDATE accounts SET "totpEnabled"=false, "totpSecret"=NULL, "backupCodes"=NULL, "updatedAt"=${NOW} WHERE id=$1`, [user.aid]);
    await logAudit({ user, action: "Tắt xác thực 2 lớp", entity: "Tài khoản", entityId: user.aid });
    return { message: "Đã tắt xác thực 2 lớp" };
  }],

  ["POST", "/api/auth/2fa/backup-codes", undefined, async ({ user, body }) => {
    await rateLimit(`2fa-bk:${user.aid}`, 8, 600, "Thao tác quá nhiều lần, vui lòng thử lại sau ít phút");
    const a = await one(`SELECT * FROM accounts WHERE id=$1`, [user.aid]);
    if (!a.totpEnabled) throw fail("Tài khoản chưa bật xác thực 2 lớp");
    if (!bcrypt.compareSync(typeof body.password === "string" ? body.password : "", a.passwordHash)) throw fail("Mật khẩu không đúng");
    if (!verifyTotp(decrypt(a.totpSecret), body.code)) throw fail("Mã xác thực không đúng");
    const codes = newBackupCodes();
    await query(`UPDATE accounts SET "backupCodes"=$1, "updatedAt"=${NOW} WHERE id=$2`, [JSON.stringify(codes.map(hashBackup)), user.aid]);
    await logAudit({ user, action: "Tạo lại mã dự phòng 2 lớp", entity: "Tài khoản", entityId: user.aid });
    return { message: "Đã tạo mã dự phòng mới, các mã cũ không còn dùng được", backupCodes: codes };
  }],
];

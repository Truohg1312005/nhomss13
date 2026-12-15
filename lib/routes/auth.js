import bcrypt from "bcryptjs";
import { query, one, NOW } from "../db.js";
import { fail, HttpError, signToken, str } from "../util.js";
import { logAudit } from "../audit.js";

const MSG_WRONG = "Sai tên đăng nhập hoặc mật khẩu";
const MSG_LOCKED15 = "Tài khoản bị khóa 15 phút, vui lòng thử lại sau";

const userInfo = (a) => ({
  employeeId: a.employeeId,
  code: a.code,
  fullName: a.fullName,
  role: a.role,
  mustChangePassword: a.mustChangePassword,
});
const makeToken = (a) =>
  signToken({ aid: a.id, eid: a.employeeId, name: a.fullName, role: a.role, mcp: a.mustChangePassword ? "1" : "0" });

const ACC = `SELECT a.*, e.code, e."fullName", (a."lockedUntil" > ${NOW}) AS "stillLocked"
             FROM accounts a JOIN employees e ON e.id = a."employeeId"`;

const expired = () => new HttpError(401, "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại");

export default [
  ["POST", "/api/auth/login", "public", async ({ body }) => {
    const username = str(body.username);
    const password = typeof body.password === "string" ? body.password : "";
    if (!username) throw fail("Vui lòng nhập tên đăng nhập");
    if (!password) throw fail("Vui lòng nhập mật khẩu");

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

    await query(`UPDATE accounts SET "failedCount"=0, "lockedUntil"=NULL, "lastLoginAt"=${NOW} WHERE id=$1`, [acc.id]);
    await logAudit({ actorId: acc.employeeId, actorName: acc.fullName, actorRole: acc.role, action: "Đăng nhập", entity: "Tài khoản", entityId: acc.id, detail: `Tên đăng nhập: ${username}` });
    return { token: makeToken(acc), user: userInfo(acc) };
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
    if (next.length < 8) throw fail("Mật khẩu mới phải có từ 8 ký tự");
    if (next !== confirm) throw fail("Mật khẩu nhập lại không khớp");
    if (next === current) throw fail("Mật khẩu mới phải khác mật khẩu hiện tại");

    await query(
      `UPDATE accounts SET "passwordHash"=$1, "mustChangePassword"=false, "updatedAt"=${NOW} WHERE id=$2`,
      [bcrypt.hashSync(next, 10), acc.id]
    );
    acc.mustChangePassword = false;
    return { message: "Đổi mật khẩu thành công", token: makeToken(acc), user: userInfo(acc) };
  }],
];

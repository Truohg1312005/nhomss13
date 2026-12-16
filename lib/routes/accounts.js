import bcrypt from "bcryptjs";
import { query, one, rows, NOW } from "../db.js";
import { logAudit } from "../audit.js";
import { QB, fail, notFound, ok, str, intOrNull, paging, like, newTempPassword } from "../util.js";

const ADMIN = ["ADMIN"];
const ROLES = ["EMPLOYEE", "MANAGER", "ADMIN"];
const NF = "Tài khoản không còn tồn tại";

export default [
  ["GET", "/api/accounts", ADMIN, async ({ q }) => {
    const { page, pageSize, offset } = paging(q);
    const qb = new QB();
    const where = ["TRUE"];
    const s = str(q.search);
    if (s) {
      const p = qb.add(like(s));
      where.push(`(a.username ILIKE ${p} OR e.code ILIKE ${p} OR e."fullName" ILIKE ${p})`);
    }
    if (q.role) where.push(`a.role = ${qb.add(q.role)}`);
    if (q.status) where.push(`a.status = ${qb.add(q.status)}`);
    const from = `FROM accounts a JOIN employees e ON e.id = a."employeeId" WHERE ${where.join(" AND ")}`;
    const total = (await one(`SELECT count(*) AS n ${from}`, qb.params)).n;
    const items = await rows(
      `SELECT a.id, a."employeeId", e.code, e."fullName", a.username, a.role, a.status, a."mustChangePassword", a."totpEnabled" AS "twoFactor"
       ${from} ORDER BY e.code LIMIT ${pageSize} OFFSET ${offset}`,
      qb.params
    );
    return { total, items };
  }],

  ["POST", "/api/accounts", ADMIN, async ({ body }) => {
    const eid = intOrNull(body.employeeId);
    if (eid === null || Number.isNaN(eid) || !(await one("SELECT 1 FROM employees WHERE id=$1", [eid])))
      throw fail("Vui lòng chọn mã nhân viên");
    if (await one(`SELECT 1 FROM accounts WHERE "employeeId"=$1`, [eid])) throw fail("Nhân viên này đã có tài khoản");

    const username = str(body.username);
    if (username.length < 4 || username.length > 50) throw fail("Tên đăng nhập phải từ 4 đến 50 ký tự");
    if (await one("SELECT 1 FROM accounts WHERE username=$1", [username])) throw fail("Tên đăng nhập đã tồn tại");

    const role = body.role || "EMPLOYEE";
    if (!ROLES.includes(role)) throw fail("Vai trò không hợp lệ");
    const status = body.status || "ACTIVE";
    if (status !== "ACTIVE" && status !== "LOCKED") throw fail("Trạng thái tài khoản không hợp lệ");

    let temp = typeof body.tempPassword === "string" ? body.tempPassword : "";
    if (!temp) temp = newTempPassword();
    else if (temp.length < 8) throw fail("Mật khẩu tạm phải có từ 8 ký tự");

    await query(
      `INSERT INTO accounts ("employeeId", username, "passwordHash", role, status, "mustChangePassword") VALUES ($1,$2,$3,$4,$5,true)`,
      [eid, username, bcrypt.hashSync(temp, 10), role, status]
    );
    return { message: "Đã lưu tài khoản", tempPassword: temp };
  }],

  ["PUT", "/api/accounts/:id", ADMIN, async ({ params, body, user }) => {
    const acc = await one("SELECT * FROM accounts WHERE id=$1", [params.id]);
    if (!acc) throw notFound(NF);
    const role = body.role || acc.role;
    if (!ROLES.includes(role)) throw fail("Vai trò không hợp lệ");
    const status = body.status || acc.status;
    if (status !== "ACTIVE" && status !== "LOCKED") throw fail("Trạng thái tài khoản không hợp lệ");
    if (params.id === user.aid) {
      if (status === "LOCKED") throw fail("Không thể khóa tài khoản của chính bạn");
      if (role !== acc.role) throw fail("Không thể đổi vai trò của chính bạn");
    }
    await query(
      `UPDATE accounts SET role=$1, status=$2::varchar,
         "failedCount" = CASE WHEN $2::varchar='ACTIVE' THEN 0 ELSE "failedCount" END,
         "lockedUntil" = CASE WHEN $2::varchar='ACTIVE' THEN NULL ELSE "lockedUntil" END,
         "updatedAt"=${NOW} WHERE id=$3`,
      [role, status, params.id]
    );
    return ok("Đã lưu tài khoản");
  }],

  ["POST", "/api/accounts/:id/lock", ADMIN, async ({ params, user }) => {
    if (!(await one("SELECT 1 FROM accounts WHERE id=$1", [params.id]))) throw notFound(NF);
    if (params.id === user.aid) throw fail("Không thể khóa tài khoản của chính bạn");
    await query(`UPDATE accounts SET status='LOCKED', "updatedAt"=${NOW} WHERE id=$1`, [params.id]);
    return ok("Đã khóa tài khoản");
  }],

  ["POST", "/api/accounts/:id/unlock", ADMIN, async ({ params }) => {
    const acc = await one(
      `SELECT a.id, e.status AS "empStatus" FROM accounts a JOIN employees e ON e.id=a."employeeId" WHERE a.id=$1`,
      [params.id]
    );
    if (!acc) throw notFound(NF);
    if (acc.empStatus === "RESIGNED") throw fail("Nhân viên đã nghỉ việc, không thể mở khóa tài khoản");
    await query(
      `UPDATE accounts SET status='ACTIVE', "failedCount"=0, "lockedUntil"=NULL, "updatedAt"=${NOW} WHERE id=$1`,
      [params.id]
    );
    return ok("Đã mở khóa tài khoản");
  }],

  ["POST", "/api/accounts/:id/reset-2fa", ADMIN, async ({ params }) => {
    const a = await one("SELECT id FROM accounts WHERE id=$1", [params.id]);
    if (!a) throw notFound(NF);
    await query(`UPDATE accounts SET "totpEnabled"=false, "totpSecret"=NULL, "backupCodes"=NULL, "updatedAt"=${NOW} WHERE id=$1`, [params.id]);
    return ok("Đã tắt xác thực 2 lớp của tài khoản này, người dùng có thể bật lại khi cần");
  }],

  ["POST", "/api/accounts/:id/reset-password", ADMIN, async ({ params, body }) => {
    if (!(await one("SELECT 1 FROM accounts WHERE id=$1", [params.id]))) throw notFound(NF);
    let temp = typeof body.tempPassword === "string" ? body.tempPassword : "";
    if (!temp) temp = newTempPassword();
    else if (temp.length < 8) throw fail("Mật khẩu tạm phải có từ 8 ký tự");
    await query(
      `UPDATE accounts SET "passwordHash"=$1, "mustChangePassword"=true, "failedCount"=0, "lockedUntil"=NULL, "updatedAt"=${NOW} WHERE id=$2`,
      [bcrypt.hashSync(temp, 10), params.id]
    );
    return { message: "Đã cấp mật khẩu tạm, người dùng phải đổi khi đăng nhập", tempPassword: temp };
  }],
];

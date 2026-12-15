import { query, one, rows, tx, NOW } from "../db.js";
import { sheetFile } from "../xlsx.js";
import { QB, fail, notFound, forbidden, ok, str, intOrNull, isDate, paging, like, todayVN, addMonths, visibleSql } from "../util.js";

const MA = ["MANAGER", "ADMIN"];
const ADMIN = ["ADMIN"];
const STATUSES = ["PROBATION", "OFFICIAL", "ON_LEAVE", "RESIGNED"];
const EMAIL_RX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE_RX = /^0\d{9}$/;

// Kiểm tra dữ liệu; trả về { error } hoặc { data }
async function validate(b, id) {
  const today = todayVN();
  const code = str(b.code), name = str(b.fullName), email = str(b.email), phone = str(b.phone);
  const idv = id ?? 0;
  if (!code) return { error: "Vui lòng nhập mã nhân viên" };
  if (code.length > 20) return { error: "Mã nhân viên tối đa 20 ký tự" };
  if (await one("SELECT 1 FROM employees WHERE code=$1 AND id<>$2", [code, idv])) return { error: "Mã nhân viên đã tồn tại" };
  if (!name) return { error: "Vui lòng nhập họ và tên" };
  if (name.length > 100) return { error: "Họ và tên tối đa 100 ký tự" };
  const birth = b.birthDate ? String(b.birthDate).slice(0, 10) : null;
  if (birth && !isDate(birth)) return { error: "Ngày sinh không hợp lệ" };
  if (birth && birth > today) return { error: "Ngày sinh không được sau ngày hôm nay" };
  const gender = str(b.gender);
  if (gender && !["Nam", "Nữ", "Khác"].includes(gender)) return { error: "Giới tính không hợp lệ" };
  if (!email || email.length > 100 || !EMAIL_RX.test(email)) return { error: "Email không hợp lệ" };
  if (await one("SELECT 1 FROM employees WHERE email=$1 AND id<>$2", [email, idv])) return { error: "Email đã tồn tại" };
  if (phone && !PHONE_RX.test(phone)) return { error: "Số điện thoại phải gồm 10 chữ số" };
  const dep = intOrNull(b.departmentId);
  if (dep === null || Number.isNaN(dep) || !(await one("SELECT 1 FROM departments WHERE id=$1", [dep]))) return { error: "Vui lòng chọn phòng ban" };
  const pos = intOrNull(b.positionId);
  if (pos === null || Number.isNaN(pos) || !(await one("SELECT 1 FROM positions WHERE id=$1", [pos]))) return { error: "Vui lòng chọn chức vụ" };
  const start = b.startDate ? String(b.startDate).slice(0, 10) : null;
  if (!start || !isDate(start)) return { error: "Vui lòng chọn ngày vào làm" };
  if (start > today) return { error: "Ngày vào làm không được sau ngày hôm nay" };
  const status = str(b.status) || "OFFICIAL";
  if (!STATUSES.includes(status)) return { error: "Trạng thái làm việc không hợp lệ" };
  const mgr = intOrNull(b.managerId);
  if (mgr !== null) {
    if (mgr === id) return { error: "Nhân viên không thể là quản lý của chính mình" };
    if (Number.isNaN(mgr) || !(await one("SELECT 1 FROM employees WHERE id=$1", [mgr]))) return { error: "Quản lý trực tiếp không tồn tại" };
  }
  return { data: { code, name, birth, gender: gender || null, email, phone: phone || null, dep, pos, mgr, start, status } };
}

async function listEmployees(q, user, asFile) {
  const { pageSize, offset } = paging(q);
  const qb = new QB();
  const where = [visibleSql(qb, user.role, user.eid, false)];
  const s = str(q.search);
  if (s) {
    const p = qb.add(like(s));
    where.push(`(e."fullName" ILIKE ${p} OR e.code ILIKE ${p})`);
  }
  const d = intOrNull(q.departmentId);
  if (d !== null && !Number.isNaN(d)) where.push(`e."departmentId" = ${qb.add(d)}`);
  const p2 = intOrNull(q.positionId);
  if (p2 !== null && !Number.isNaN(p2)) where.push(`e."positionId" = ${qb.add(p2)}`);
  if (q.status) where.push(`e.status = ${qb.add(q.status)}`);
  const from = `FROM employees e JOIN departments d ON d.id=e."departmentId" JOIN positions p ON p.id=e."positionId" WHERE ${where.join(" AND ")}`;

  if (asFile) {
    const all = await rows(
      `SELECT e.code, e."fullName", e.gender, e."birthDate", e.email, e.phone, d.name AS dname, p.name AS pname, e."startDate", e.status ${from} ORDER BY e.code`,
      qb.params
    );
    if (all.length === 0) throw fail("Không có dữ liệu để xuất");
    const st = { PROBATION: "Thử việc", OFFICIAL: "Chính thức", ON_LEAVE: "Tạm nghỉ", RESIGNED: "Đã nghỉ việc" };
    return sheetFile(
      "Nhan vien",
      ["Mã NV", "Họ và tên", "Giới tính", "Ngày sinh", "Email", "Điện thoại", "Phòng ban", "Chức vụ", "Ngày vào làm", "Trạng thái"],
      all.map((r) => [r.code, r.fullName, r.gender ?? "", r.birthDate ?? "", r.email, r.phone ?? "", r.dname, r.pname, r.startDate, st[r.status] ?? r.status]),
      `DanhSachNhanVien_${todayVN()}.xlsx`
    );
  }
  const total = (await one(`SELECT count(*) AS n ${from}`, qb.params)).n;
  const items = await rows(
    `SELECT e.id, e.code, e."fullName", e.email, e.status, e."departmentId", d.name AS "departmentName",
            e."positionId", p.name AS "positionName",
            EXISTS(SELECT 1 FROM accounts a WHERE a."employeeId"=e.id) AS "hasAccount"
     ${from} ORDER BY e.code LIMIT ${pageSize} OFFSET ${offset}`,
    qb.params
  );
  return { total, items };
}

export default [
  ["GET", "/api/employees", MA, async ({ q, user }) => listEmployees(q, user, false)],
  ["GET", "/api/employees/export", MA, async ({ q, user }) => listEmployees(q, user, true)],

  ["GET", "/api/employees/options", ADMIN, async () =>
    rows(`SELECT e.id, e.code, e."fullName", e.status, EXISTS(SELECT 1 FROM accounts a WHERE a."employeeId"=e.id) AS "hasAccount"
          FROM employees e ORDER BY e.code`)],

  ["GET", "/api/employees/viewable", undefined, async ({ user }) => {
    const qb = new QB();
    const w = visibleSql(qb, user.role, user.eid, true);
    const items = await rows(`SELECT e.id, e.code, e."fullName" FROM employees e WHERE ${w} ORDER BY e.code`, qb.params);
    return items.map((x) => ({ ...x, isSelf: x.id === user.eid }));
  }],

  ["GET", "/api/employees/:id/profile", undefined, async ({ params, user }) => {
    const qb = new QB();
    const w = visibleSql(qb, user.role, user.eid, true);
    const idp = qb.add(params.id);
    if (!(await one(`SELECT 1 FROM employees e WHERE ${w} AND e.id = ${idp}`, qb.params))) throw forbidden("Bạn không có quyền xem hồ sơ này");

    const employee = await one(
      `SELECT e.id, e.code, e."fullName", e."birthDate", e.gender, e.email, e.phone, e."startDate", e.status,
              e."departmentId", d.name AS "departmentName", e."positionId", p.name AS "positionName",
              e."managerId", m."fullName" AS "managerName"
       FROM employees e JOIN departments d ON d.id=e."departmentId" JOIN positions p ON p.id=e."positionId"
       LEFT JOIN employees m ON m.id=e."managerId" WHERE e.id=$1`,
      [params.id]
    );
    if (!employee) throw notFound("Nhân viên không còn tồn tại");

    const today = todayVN();
    const year = parseInt(today.slice(0, 4), 10);
    const balances = await rows(
      `SELECT b.id, t.name AS "leaveTypeName", b.total, b.used, b.held, (b.total - b.used - b.held) AS remaining
       FROM leave_balances b JOIN leave_types t ON t.id=b."leaveTypeId"
       WHERE b."employeeId"=$1 AND b.year=$2 ORDER BY t.name`,
      [params.id, year]
    );
    const first = today.slice(0, 8) + "01";
    const attendance = await rows(
      `SELECT "workDate", "checkIn", "checkOut", hours, note FROM attendances
       WHERE "employeeId"=$1 AND "workDate" >= $2 AND "workDate" < $3 ORDER BY "workDate"`,
      [params.id, first, addMonths(first, 1)]
    );
    return { employee, year, balances, attendance };
  }],

  ["GET", "/api/employees/:id", ADMIN, async ({ params }) => {
    const e = await one(
      `SELECT id, code, "fullName", "birthDate", gender, email, phone, "departmentId", "positionId", "managerId", "startDate", status
       FROM employees WHERE id=$1`,
      [params.id]
    );
    if (!e) throw notFound("Nhân viên không còn tồn tại");
    return e;
  }],

  ["POST", "/api/employees", ADMIN, async ({ body }) => {
    const { error, data: d } = await validate(body, null);
    if (error) throw fail(error);
    await tx(async (c) => {
      const r = await c.query(
        `INSERT INTO employees (code,"fullName","birthDate",gender,email,phone,"departmentId","positionId","managerId","startDate",status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [d.code, d.name, d.birth, d.gender, d.email, d.phone, d.dep, d.pos, d.mgr, d.start, d.status]
      );
      const year = parseInt(todayVN().slice(0, 4), 10);
      await c.query(
        `INSERT INTO leave_balances ("employeeId","leaveTypeId",year,total)
         SELECT $1, id, $2, "daysPerYear" FROM leave_types WHERE "hasOwnBalance"`,
        [r.rows[0].id, year]
      );
    });
    return ok("Đã lưu hồ sơ nhân viên");
  }],

  ["PUT", "/api/employees/:id", ADMIN, async ({ params, body }) => {
    if (!(await one("SELECT 1 FROM employees WHERE id=$1", [params.id]))) throw notFound("Nhân viên không còn tồn tại");
    const { error, data: d } = await validate(body, params.id);
    if (error) throw fail(error);
    await tx(async (c) => {
      await c.query(
        `UPDATE employees SET code=$1,"fullName"=$2,"birthDate"=$3,gender=$4,email=$5,phone=$6,"departmentId"=$7,"positionId"=$8,
           "managerId"=$9,"startDate"=$10,status=$11,"updatedAt"=${NOW} WHERE id=$12`,
        [d.code, d.name, d.birth, d.gender, d.email, d.phone, d.dep, d.pos, d.mgr, d.start, d.status, params.id]
      );
      if (d.status === "RESIGNED")
        await c.query(`UPDATE accounts SET status='LOCKED', "updatedAt"=${NOW} WHERE "employeeId"=$1 AND status<>'LOCKED'`, [params.id]);
    });
    return ok("Đã lưu hồ sơ nhân viên");
  }],
];

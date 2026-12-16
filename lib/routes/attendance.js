import { query, one, rows, NOW } from "../db.js";
import { QB, fail, notFound, forbidden, ok, str, intOrNull, isDate, paging, like, todayVN, visibleSql } from "../util.js";
import { assertUnlocked } from "../attendanceLock.js";

const ADMIN = ["ADMIN"];
const MA = ["MANAGER", "ADMIN"];

// Quản lý chỉ sửa được công của nhân viên thuộc đơn vị mình (không phải của chính mình)
async function assertScope(user, empId) {
  if (user.role === "ADMIN") return;
  const qb = new QB();
  const sql = visibleSql(qb, user.role, user.eid, false, "e");
  if (!(await one(`SELECT 1 FROM employees e WHERE e.id = ${qb.add(empId)} AND ${sql}`, qb.params))) throw forbidden("Bạn không có quyền sửa công của nhân viên này");
}

function parseTime(s) {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (!m) return null;
  const h = +m[1], mi = +m[2], se = +(m[3] || 0);
  if (h > 23 || mi > 59 || se > 59) return null;
  return h * 3600 + mi * 60 + se;
}
const fmt = (sec) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${p(Math.floor(sec / 3600))}:${p(Math.floor((sec % 3600) / 60))}:${p(sec % 60)}`;
};

// Số giờ = giờ ra - giờ vào (chưa trừ nghỉ trưa), làm tròn 0,1
function apply(b) {
  let tin = null, tout = null;
  const ci = str(b.checkIn), co = str(b.checkOut);
  if (ci) {
    tin = parseTime(ci);
    if (tin === null) throw fail("Giờ vào không hợp lệ");
  }
  if (co) {
    tout = parseTime(co);
    if (tout === null) throw fail("Giờ ra không hợp lệ");
  }
  if (tin !== null && tout !== null && tout <= tin) throw fail("Giờ ra phải sau giờ vào");
  if (typeof b.note === "string" && b.note.length > 255) throw fail("Ghi chú tối đa 255 ký tự");
  const hours = tin !== null && tout !== null ? Math.round(((tout - tin) / 3600) * 10) / 10 : 0;
  return { tin: tin === null ? null : fmt(tin), tout: tout === null ? null : fmt(tout), hours, note: str(b.note) || null };
}

export default [
  ["GET", "/api/attendance", ADMIN, async ({ q }) => {
    const { pageSize, offset } = paging(q);
    const today = todayVN();
    const date = q.date && isDate(q.date) ? q.date : null;
    if (date && date > today) throw fail("Ngày lọc không được sau ngày hiện tại");
    const qb = new QB();
    const where = ["TRUE"];
    const d = intOrNull(q.departmentId);
    if (d !== null && !Number.isNaN(d)) where.push(`e."departmentId" = ${qb.add(d)}`);
    const s = str(q.search);
    if (s) {
      const p = qb.add(like(s));
      where.push(`(e."fullName" ILIKE ${p} OR e.code ILIKE ${p})`);
    }
    if (date) where.push(`a."workDate" = ${qb.add(date)}`);
    const from = `FROM attendances a JOIN employees e ON e.id=a."employeeId" WHERE ${where.join(" AND ")}`;
    const total = (await one(`SELECT count(*) AS n ${from}`, qb.params)).n;
    const items = await rows(
      `SELECT a.id, a."employeeId", e.code, e."fullName", a."workDate", a."checkIn", a."checkOut", a.hours, a.note, a."editReason"
       ${from} ORDER BY a."workDate" DESC, e.code LIMIT ${pageSize} OFFSET ${offset}`,
      qb.params
    );
    return { total, items };
  }],

  ["POST", "/api/attendance", MA, async ({ body, user }) => {
    const eid = intOrNull(body.employeeId);
    if (eid === null || Number.isNaN(eid) || !(await one("SELECT 1 FROM employees WHERE id=$1", [eid]))) throw fail("Vui lòng chọn nhân viên");
    const wd = body.workDate ? String(body.workDate).slice(0, 10) : null;
    if (!wd || !isDate(wd)) throw fail("Vui lòng chọn ngày");
    if (wd > todayVN()) throw fail("Không thể thêm bản ghi ngày chưa tới");
    await assertScope(user, eid);
    await assertUnlocked(wd);
    if (await one(`SELECT 1 FROM attendances WHERE "employeeId"=$1 AND "workDate"=$2`, [eid, wd])) throw fail("Nhân viên đã có bản ghi ngày này");
    const a = apply(body);
    await query(
      `INSERT INTO attendances ("employeeId","workDate","checkIn","checkOut",hours,note,source,"reviewedBy","reviewedAt") VALUES ($1,$2,$3,$4,$5,$6,'MANUAL',$7,${NOW})`,
      [eid, wd, a.tin, a.tout, a.hours, a.note, user.aid]
    );
    return ok("Đã lưu giờ công");
  }],

  ["PUT", "/api/attendance/:id", MA, async ({ params, body, user }) => {
    const cur = await one("SELECT * FROM attendances WHERE id=$1", [params.id]);
    if (!cur) throw notFound("Bản ghi không còn tồn tại");
    if (cur.workDate > todayVN()) throw fail("Không thể sửa bản ghi ngày chưa tới");
    await assertScope(user, cur.employeeId);
    await assertUnlocked(cur.workDate);
    const reason = str(body.reason);
    if (!reason) throw fail("Vui lòng nhập lý do sửa");
    if (reason.length > 255) throw fail("Lý do sửa tối đa 255 ký tự");
    const a = apply(body);
    await query(
      `UPDATE attendances SET "checkIn"=$1,"checkOut"=$2,hours=$3,note=$4,"editReason"=$5,"editedBy"=$6,"editedAt"=${NOW},"updatedAt"=${NOW},"reviewedBy"=$6,"reviewedAt"=${NOW} WHERE id=$7`,
      [a.tin, a.tout, a.hours, a.note, reason, user.aid, params.id]
    );
    return ok("Đã lưu giờ công");
  }],
];

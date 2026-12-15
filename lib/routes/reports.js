import ExcelJS from "exceljs";
import { rows } from "../db.js";
import { QB, fail, intOrNull, isDate, dayDiff, visibleSql } from "../util.js";

const MA = ["MANAGER", "ADMIN"];

function checkRange(from, to) {
  if (!from || !to || !isDate(from) || !isDate(to)) throw fail("Vui lòng chọn khoảng thời gian");
  if (to < from) throw fail("Ngày kết thúc phải sau hoặc bằng ngày bắt đầu");
  if (dayDiff(from, to) > 365) throw fail("Khoảng thời gian tối đa 366 ngày");
}
const optInt = (v) => {
  const n = intOrNull(v);
  return n === null || Number.isNaN(n) ? null : n;
};

async function build(q, user) {
  checkRange(q.fromDate, q.toDate);
  const from = q.fromDate, to = q.toDate;
  const departmentId = optInt(q.departmentId), leaveTypeId = optInt(q.leaveTypeId);

  const qb = new QB();
  const where = [visibleSql(qb, user.role, user.eid, true)];
  if (departmentId !== null) where.push(`e."departmentId" = ${qb.add(departmentId)}`);
  const emps = await rows(
    `SELECT e.id, e."departmentId", d.name AS dname, e.status FROM employees e JOIN departments d ON d.id=e."departmentId"
     WHERE ${where.join(" AND ")}`,
    qb.params
  );
  const groups = new Map();
  for (const e of emps) {
    if (!groups.has(e.departmentId)) groups.set(e.departmentId, { id: e.departmentId, name: e.dname, list: [] });
    groups.get(e.departmentId).list.push(e);
  }
  const gs = [...groups.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const cnt = (g, s) => g.list.filter((x) => x.status === s).length;
  const employees = gs.map((g) => ({
    department: g.name,
    probation: cnt(g, "PROBATION"),
    official: cnt(g, "OFFICIAL"),
    onLeave: cnt(g, "ON_LEAVE"),
    resigned: cnt(g, "RESIGNED"),
    total: g.list.length,
  }));

  const types = await rows(
    `SELECT id, name FROM leave_types ${leaveTypeId !== null ? "WHERE id = $1" : ""} ORDER BY id`,
    leaveTypeId !== null ? [leaveTypeId] : []
  );
  const ids = emps.map((e) => e.id);
  const reqs = ids.length
    ? await rows(
        `SELECT "employeeId", "leaveTypeId", days FROM leave_requests
         WHERE status='APPROVED' AND "fromDate" >= $1 AND "fromDate" <= $2 AND "employeeId" = ANY($3::int[])
           AND ($4::int IS NULL OR "leaveTypeId" = $4)`,
        [from, to, ids, leaveTypeId]
      )
    : [];
  const deptOf = new Map(emps.map((e) => [e.id, e.departmentId]));
  const leaves = gs.map((g) => {
    const mine = reqs.filter((r) => deptOf.get(r.employeeId) === g.id);
    const byType = {};
    let total = 0;
    for (const t of types) {
      const s = mine.filter((r) => r.leaveTypeId === t.id).reduce((a, r) => a + r.days, 0);
      byType[t.id] = s;
      total += s;
    }
    return { department: g.name, byType, total };
  });
  return { employees, types, leaves };
}

export default [
  ["GET", "/api/reports", MA, async ({ q, user }) => {
    const data = await build(q, user);
    const hasLeave = data.leaves.some((l) => l.total > 0);
    return { ...data, hasLeave, empty: data.employees.length === 0 || !hasLeave };
  }],

  ["GET", "/api/reports/export", MA, async ({ q, user }) => {
    const data = await build(q, user);
    if (data.employees.length === 0) throw fail("Không có dữ liệu để xuất");
    const wb = new ExcelJS.Workbook();
    const ws1 = wb.addWorksheet("Nhan vien");
    ws1.addRow(["Phòng ban", "Thử việc", "Chính thức", "Tạm nghỉ", "Đã nghỉ việc", "Tổng"]);
    for (const e of data.employees) ws1.addRow([e.department, e.probation, e.official, e.onLeave, e.resigned, e.total]);
    ws1.getRow(1).font = { bold: true };
    ws1.columns.forEach((c) => (c.width = 16));
    const ws2 = wb.addWorksheet("Ngay nghi");
    ws2.addRow(["Phòng ban", ...data.types.map((t) => t.name), "Tổng"]);
    for (const l of data.leaves) ws2.addRow([l.department, ...data.types.map((t) => l.byType[t.id]), l.total]);
    ws2.getRow(1).font = { bold: true };
    ws2.columns.forEach((c) => (c.width = 16));
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    return {
      __raw: {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="BaoCao_${q.fromDate.slice(0, 7)}.xlsx"`,
        },
        body: buf,
      },
    };
  }],
];

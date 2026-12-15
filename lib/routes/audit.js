import { rows, one } from "../db.js";
import { QB, str, isDate, paging, like } from "../util.js";
import { sheetFile } from "../xlsx.js";

const ADMIN = ["ADMIN"];
const ROLE = { ADMIN: "Quản trị", MANAGER: "Quản lý", EMPLOYEE: "Nhân viên" };

function build(q) {
  const qb = new QB();
  const where = ["TRUE"];
  const s = str(q.search);
  if (s) {
    const p = qb.add(like(s));
    where.push(`(a."actorName" ILIKE ${p} OR a.action ILIKE ${p} OR a.detail ILIKE ${p})`);
  }
  if (q.entity) where.push(`a.entity = ${qb.add(q.entity)}`);
  if (q.fromDate && isDate(q.fromDate)) where.push(`a."createdAt" >= ${qb.add(q.fromDate)}::date`);
  if (q.toDate && isDate(q.toDate)) where.push(`a."createdAt" < (${qb.add(q.toDate)}::date + 1)`);
  return { qb, where: where.join(" AND ") };
}

export default [
  ["GET", "/api/audit-logs", ADMIN, async ({ q }) => {
    const { pageSize, offset } = paging(q);
    const { qb, where } = build(q);
    const total = (await one(`SELECT count(*) AS n FROM audit_logs a WHERE ${where}`, qb.params)).n;
    const items = await rows(
      `SELECT a.id, a."createdAt", a."actorName", a."actorRole", a.action, a.entity, a."entityId", a.detail
       FROM audit_logs a WHERE ${where} ORDER BY a.id DESC LIMIT ${pageSize} OFFSET ${offset}`,
      qb.params
    );
    return { total, items };
  }],

  ["GET", "/api/audit-logs/export", ADMIN, async ({ q }) => {
    const { qb, where } = build(q);
    const all = await rows(
      `SELECT a."createdAt", a."actorName", a."actorRole", a.action, a.entity, a.detail FROM audit_logs a WHERE ${where} ORDER BY a.id DESC LIMIT 5000`,
      qb.params
    );
    return sheetFile(
      "Nhat ky",
      ["Thời gian", "Người thực hiện", "Vai trò", "Hành động", "Đối tượng", "Chi tiết"],
      all.map((r) => [String(r.createdAt).replace("T", " ").slice(0, 19), r.actorName ?? "", ROLE[r.actorRole] ?? "", r.action, r.entity ?? "", r.detail ?? ""]),
      "NhatKyHoatDong.xlsx"
    );
  }],
];

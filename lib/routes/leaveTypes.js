import { query, one, rows, tx, NOW } from "../db.js";
import { QB, fail, notFound, ok, str, intOrNull, numOrNull, isHalf, paging, like, todayVN } from "../util.js";

const ADMIN = ["ADMIN"];
const APPROVERS = ["DIRECT_MANAGER", "ADMIN"];

async function validateType(b, id) {
  const name = str(b.name);
  if (!name) return "Vui lòng nhập tên loại nghỉ";
  if (name.length > 100) return "Tên loại nghỉ tối đa 100 ký tự";
  if (await one("SELECT 1 FROM leave_types WHERE name=$1 AND id<>$2", [name, id ?? 0])) return "Tên loại nghỉ đã tồn tại";
  const d = numOrNull(b.daysPerYear);
  if (d === null || Number.isNaN(d) || d < 0 || d > 365 || !isHalf(d)) return "Số ngày mỗi năm phải từ 0 đến 365";
  return null;
}

export default [
  ["GET", "/api/leave-types", undefined, async () =>
    rows(`SELECT id, name, "daysPerYear", "isPaid", "hasOwnBalance" FROM leave_types ORDER BY id`)],

  ["POST", "/api/leave-types", ADMIN, async ({ body }) => {
    const err = await validateType(body, null);
    if (err) throw fail(err);
    await tx(async (c) => {
      const r = await c.query(
        `INSERT INTO leave_types (name,"daysPerYear","isPaid","hasOwnBalance") VALUES ($1,$2,$3,$4) RETURNING id`,
        [str(body.name), Number(body.daysPerYear), !!body.isPaid, !!body.hasOwnBalance]
      );
      if (body.hasOwnBalance) {
        const year = parseInt(todayVN().slice(0, 4), 10);
        await c.query(
          `INSERT INTO leave_balances ("employeeId","leaveTypeId",year,total)
           SELECT id, $1, $2, $3 FROM employees WHERE status <> 'RESIGNED'`,
          [r.rows[0].id, year, Number(body.daysPerYear)]
        );
      }
    });
    return ok("Đã lưu loại nghỉ");
  }],

  ["PUT", "/api/leave-types/:id", ADMIN, async ({ params, body }) => {
    if (!(await one("SELECT 1 FROM leave_types WHERE id=$1", [params.id]))) throw notFound("Loại nghỉ không còn tồn tại");
    const err = await validateType(body, params.id);
    if (err) throw fail(err);
    await query(
      `UPDATE leave_types SET name=$1,"daysPerYear"=$2,"isPaid"=$3,"hasOwnBalance"=$4,"updatedAt"=${NOW} WHERE id=$5`,
      [str(body.name), Number(body.daysPerYear), !!body.isPaid, !!body.hasOwnBalance, params.id]
    );
    return ok("Đã lưu loại nghỉ");
  }],

  ["DELETE", "/api/leave-types/:id", ADMIN, async ({ params }) => {
    if (!(await one("SELECT 1 FROM leave_types WHERE id=$1", [params.id]))) throw notFound("Loại nghỉ không còn tồn tại");
    if (await one(`SELECT 1 FROM leave_requests WHERE "leaveTypeId"=$1 LIMIT 1`, [params.id]))
      throw fail("Không thể xóa: loại nghỉ đã có đơn sử dụng");
    await tx(async (c) => {
      await c.query(`DELETE FROM balance_adjustments WHERE "balanceId" IN (SELECT id FROM leave_balances WHERE "leaveTypeId"=$1)`, [params.id]);
      await c.query(`DELETE FROM leave_balances WHERE "leaveTypeId"=$1`, [params.id]);
      await c.query(`DELETE FROM leave_types WHERE id=$1`, [params.id]);
    });
    return ok("Đã xóa loại nghỉ");
  }],

  // ----- Số phép
  ["GET", "/api/balances", ADMIN, async ({ q }) => {
    const { pageSize, offset } = paging(q);
    const y = intOrNull(q.year);
    const year = y !== null && !Number.isNaN(y) ? y : parseInt(todayVN().slice(0, 4), 10);
    const qb = new QB();
    const where = [`b.year = ${qb.add(year)}`];
    const lt = intOrNull(q.leaveTypeId);
    if (lt !== null && !Number.isNaN(lt)) where.push(`b."leaveTypeId" = ${qb.add(lt)}`);
    const s = str(q.search);
    if (s) {
      const p = qb.add(like(s));
      where.push(`(e."fullName" ILIKE ${p} OR e.code ILIKE ${p})`);
    }
    const from = `FROM leave_balances b JOIN employees e ON e.id=b."employeeId" JOIN leave_types t ON t.id=b."leaveTypeId" WHERE ${where.join(" AND ")}`;
    const total = (await one(`SELECT count(*) AS n ${from}`, qb.params)).n;
    const items = await rows(
      `SELECT b.id, b."employeeId", e.code, e."fullName", e.status AS "employeeStatus", b."leaveTypeId", t.name AS "leaveTypeName",
              b.total, b.used, b.held, (b.total - b.used - b.held) AS remaining
       ${from} ORDER BY e.code, b."leaveTypeId" LIMIT ${pageSize} OFFSET ${offset}`,
      qb.params
    );
    return { total, year, items };
  }],

  ["POST", "/api/balances/:id/adjust", ADMIN, async ({ params, body, user }) => {
    const b = await one(
      `SELECT b.*, e.status AS "empStatus" FROM leave_balances b JOIN employees e ON e.id=b."employeeId" WHERE b.id=$1`,
      [params.id]
    );
    if (!b) throw notFound("Số phép không còn tồn tại");
    if (b.empStatus === "RESIGNED") throw fail("Nhân viên đã nghỉ việc, không thể điều chỉnh");
    const reason = str(body.reason);
    if (!reason) throw fail("Vui lòng nhập lý do điều chỉnh");
    if (reason.length > 500) throw fail("Lý do điều chỉnh tối đa 500 ký tự");
    const nt = numOrNull(body.newTotal);
    if (nt === null || Number.isNaN(nt) || nt < 0 || nt > 365 || !isHalf(nt)) throw fail("Số phép mới phải từ 0 đến 365 và là bội của 0,5");
    if (nt < b.held) throw fail("Số phép mới thấp hơn số đang tạm giữ");
    if (nt < b.used + b.held) throw fail("Số phép mới thấp hơn số đã dùng và đang tạm giữ");

    await tx(async (c) => {
      const r = await c.query(
        `UPDATE leave_balances SET total=$1, "updatedAt"=${NOW} WHERE id=$2 AND total=$3 AND used=$4 AND held=$5`,
        [nt, b.id, b.total, b.used, b.held]
      );
      if (r.rowCount === 0) throw fail("Số phép vừa được thay đổi bởi thao tác khác, vui lòng tải lại và thử lại");
      await c.query(
        `INSERT INTO balance_adjustments ("balanceId","oldTotal","newTotal",reason,"adjustedBy","adjustedAt") VALUES ($1,$2,$3,$4,$5,${NOW})`,
        [b.id, b.total, nt, reason, user.aid]
      );
    });
    return ok("Đã điều chỉnh số phép");
  }],

  // ----- Quy tắc phê duyệt
  ["GET", "/api/approval-rules", ADMIN, async () =>
    rows(`SELECT id, "fromDays", "toDays", levels, approver1, approver2 FROM approval_rules ORDER BY "fromDays"`)],

  ["POST", "/api/approval-rules", ADMIN, async ({ body }) => {
    const r = await validateRule(body, null);
    await query(`INSERT INTO approval_rules ("fromDays","toDays",levels,approver1,approver2) VALUES ($1,$2,$3,$4,$5)`,
      [r.from, r.to, r.levels, r.a1, r.a2]);
    return ok("Đã lưu quy tắc; chỉ áp dụng cho đơn tạo sau thời điểm này");
  }],

  ["PUT", "/api/approval-rules/:id", ADMIN, async ({ params, body }) => {
    if (!(await one("SELECT 1 FROM approval_rules WHERE id=$1", [params.id]))) throw notFound("Quy tắc không còn tồn tại");
    const r = await validateRule(body, params.id);
    await query(`UPDATE approval_rules SET "fromDays"=$1,"toDays"=$2,levels=$3,approver1=$4,approver2=$5,"updatedAt"=${NOW} WHERE id=$6`,
      [r.from, r.to, r.levels, r.a1, r.a2, params.id]);
    return ok("Đã lưu quy tắc; chỉ áp dụng cho đơn tạo sau thời điểm này");
  }],

  ["DELETE", "/api/approval-rules/:id", ADMIN, async ({ params }) => {
    if (!(await one("SELECT 1 FROM approval_rules WHERE id=$1", [params.id]))) throw notFound("Quy tắc không còn tồn tại");
    if ((await one("SELECT count(*) AS n FROM approval_rules")).n <= 1) throw fail("Phải còn ít nhất một quy tắc phê duyệt");
    await query("DELETE FROM approval_rules WHERE id=$1", [params.id]);
    return ok("Đã xóa quy tắc");
  }],
];

async function validateRule(b, id) {
  const from = numOrNull(b.fromDays), to = numOrNull(b.toDays);
  if (from === null || to === null) throw fail("Vui lòng nhập khoảng số ngày");
  if (Number.isNaN(from) || Number.isNaN(to) || from < 0 || to > 365 || !isHalf(from) || !isHalf(to))
    throw fail("Số ngày phải từ 0 đến 365 và là bội của 0,5");
  if (from > to) throw fail("Số ngày bắt đầu phải nhỏ hơn hoặc bằng số ngày kết thúc");
  const levels = intOrNull(b.levels);
  if (levels !== 1 && levels !== 2) throw fail("Số cấp duyệt phải là 1 hoặc 2");
  if (!APPROVERS.includes(b.approver1)) throw fail("Vui lòng chọn người duyệt cấp 1");
  if (levels === 2 && !APPROVERS.includes(b.approver2)) throw fail("Vui lòng chọn người duyệt cấp 2");
  if (await one(`SELECT 1 FROM approval_rules WHERE id<>$1 AND "fromDays" <= $3 AND "toDays" >= $2`, [id ?? 0, from, to]))
    throw fail("Khoảng số ngày bị chồng với quy tắc đã có");
  return { from, to, levels, a1: b.approver1, a2: levels === 2 ? b.approver2 : null };
}

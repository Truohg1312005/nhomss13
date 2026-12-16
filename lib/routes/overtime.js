import { getPool, tx, NOW } from "../db.js";
import { QB, fail, notFound, forbidden, ok, str, numOrNull, isDate, paging, like, todayVN, addDays, dmy } from "../util.js";

const MA = ["MANAGER", "ADMIN"];
const TYPE_NAME = "Nghỉ bù";
const MIN_HOURS = 4;     // tối thiểu để quy đổi
const MAX_HOURS = 12;
const WINDOW_DAYS = 31;  // chỉ đăng ký cho ngày làm thêm trong vòng 31 ngày gần đây

const rowsOf = async (c, t, p = []) => (await c.query(t, p)).rows;
const oneOf = async (c, t, p = []) => (await c.query(t, p)).rows[0] || null;
// Mỗi 4 giờ làm thêm = 0,5 ngày nghỉ bù (8 giờ = 1 ngày)
export const creditFor = (hours) => Math.floor(hours / MIN_HOURS) * 0.5;

const ST = { PENDING: "Chờ duyệt", APPROVED: "Đã duyệt", REJECTED: "Từ chối", CANCELED: "Đã hủy" };

async function attendanceHours(c, empId, date) {
  const r = await oneOf(c, `SELECT hours FROM attendances WHERE "employeeId"=$1 AND "workDate"=$2`, [empId, date]);
  return r ? r.hours : null;
}

// Người duyệt: quản lý trực tiếp (hoặc trưởng phòng), nếu không có thì quản trị viên
async function findApprover(c, emp) {
  const dep = await oneOf(c, `SELECT "managerId" FROM departments WHERE id=$1`, [emp.departmentId]);
  const mid = emp.managerId ?? dep?.managerId ?? null;
  if (mid !== null && mid !== emp.id) {
    const m = await oneOf(c, `SELECT id, "fullName" FROM employees WHERE id=$1 AND status <> 'RESIGNED'`, [mid]);
    if (m) return { id: m.id, name: m.fullName, role: "DIRECT_MANAGER" };
  }
  const a = await oneOf(
    c,
    `SELECT e.id, e."fullName" FROM accounts a JOIN employees e ON e.id=a."employeeId"
     WHERE a.role='ADMIN' AND a.status='ACTIVE' AND a."employeeId" <> $1 AND e.status <> 'RESIGNED' ORDER BY a.id LIMIT 1`,
    [emp.id]
  );
  return a ? { id: a.id, name: a.fullName, role: "ADMIN" } : null;
}

async function validate(c, input, emp) {
  const date = input.workDate ? String(input.workDate).slice(0, 10) : null;
  if (!date || !isDate(date)) return { error: "Vui lòng chọn ngày làm thêm" };
  const today = todayVN();
  if (date > today) return { error: "Chỉ đăng ký được cho ngày đã làm thêm, không đăng ký trước" };
  if (date < addDays(today, -WINDOW_DAYS)) return { error: `Chỉ đăng ký được cho ngày làm thêm trong ${WINDOW_DAYS} ngày gần đây` };
  const hours = numOrNull(input.hours);
  if (hours === null || Number.isNaN(hours) || Math.abs(hours * 2 - Math.round(hours * 2)) > 1e-9) return { error: "Số giờ phải là bội của 0,5" };
  if (hours < MIN_HOURS) return { error: `Làm thêm tối thiểu ${MIN_HOURS} giờ mới quy đổi được nghỉ bù` };
  if (hours > MAX_HOURS) return { error: `Mỗi ngày chỉ đăng ký tối đa ${MAX_HOURS} giờ làm thêm` };
  const dup = await oneOf(c, `SELECT 1 FROM overtime_requests WHERE "employeeId"=$1 AND "workDate"=$2 AND status IN ('PENDING','APPROVED')`, [emp.id, date]);
  if (dup) return { error: "Bạn đã đăng ký làm thêm cho ngày này" };
  return { date, hours };
}

function canAct(r, user) {
  if (r.employeeId === user.eid || r.status !== "PENDING") return false;
  return r.approverId === user.eid || (r.approverRole === "ADMIN" && user.role === "ADMIN");
}

const notify = (c, to, content) => c.query(`INSERT INTO notifications ("recipientId", content) VALUES ($1,$2)`, [to, content]);

export default [
  ["GET", "/api/overtime/preview", undefined, async ({ q, user }) => {
    const pool = getPool();
    const emp = await oneOf(pool, `SELECT id, "departmentId", "managerId" FROM employees WHERE id=$1`, [user.eid]);
    const v = await validate(pool, q, emp);
    const date = q.workDate && isDate(q.workDate) ? q.workDate : null;
    const att = date ? await attendanceHours(pool, emp.id, date) : null;
    const ap = await findApprover(pool, emp);
    return {
      credit: v.error ? null : creditFor(v.hours),
      attendanceHours: att,
      approverName: ap?.name ?? null,
      error: v.error ?? (ap ? null : "Chưa có người duyệt hợp lệ"),
    };
  }],

  ["POST", "/api/overtime", undefined, async ({ body, user }) => {
    const id = await tx(async (c) => {
      const emp = await oneOf(c, `SELECT id, "fullName", "departmentId", "managerId" FROM employees WHERE id=$1`, [user.eid]);
      await c.query("SELECT pg_advisory_xact_lock(7002)");
      const v = await validate(c, body, emp);
      if (v.error) throw fail(v.error);
      const reason = str(body.reason);
      if (!reason) throw fail("Vui lòng nhập công việc đã làm thêm");
      if (reason.length > 500) throw fail("Nội dung tối đa 500 ký tự");
      const ap = await findApprover(c, emp);
      if (!ap) throw fail("Chưa có người duyệt hợp lệ");

      const last = (await oneOf(c, `SELECT code FROM overtime_requests ORDER BY id DESC LIMIT 1`))?.code;
      const n = last && /^LT\d+$/.test(last) ? parseInt(last.slice(2), 10) : 0;
      const code = "LT" + String(n + 1).padStart(4, "0");
      const r = await c.query(
        `INSERT INTO overtime_requests (code,"employeeId","workDate",hours,reason,"approverId","approverRole") VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [code, emp.id, v.date, v.hours, reason, ap.id, ap.role]
      );
      await notify(c, ap.id, `Có đăng ký làm thêm ${code} của ${emp.fullName} (${dmy(v.date)}, ${v.hours} giờ) đang chờ bạn duyệt`);
      return r.rows[0].id;
    });
    return { message: "Đã gửi đăng ký làm thêm giờ, đang chờ duyệt", id };
  }],

  ["GET", "/api/overtime/mine", undefined, async ({ q, user }) => {
    const { pageSize, offset } = paging(q);
    const qb = new QB();
    const where = [`o."employeeId" = ${qb.add(user.eid)}`];
    if (q.status) where.push(`o.status = ${qb.add(q.status)}`);
    const from = `FROM overtime_requests o LEFT JOIN employees a ON a.id=o."approverId" WHERE ${where.join(" AND ")}`;
    const pool = getPool();
    const total = (await oneOf(pool, `SELECT count(*) AS n ${from}`, qb.params)).n;
    const items = await rowsOf(
      pool,
      `SELECT o.id, o.code, o."workDate", o.hours, o.credit, o.status, o.reason, o.note, a."fullName" AS "approverName",
              (SELECT at.hours FROM attendances at WHERE at."employeeId"=o."employeeId" AND at."workDate"=o."workDate") AS "attendanceHours"
       ${from} ORDER BY o.id DESC LIMIT ${pageSize} OFFSET ${offset}`,
      qb.params
    );
    const credits = await oneOf(
      pool,
      `SELECT coalesce(sum(credit),0) AS earned FROM overtime_requests WHERE "employeeId"=$1 AND status='APPROVED'`,
      [user.eid]
    );
    return { total, items, earned: credits.earned };
  }],

  ["GET", "/api/overtime/pending", MA, async ({ q, user }) => {
    const { pageSize, offset } = paging(q);
    const qb = new QB();
    const me = qb.add(user.eid);
    const where = [`o.status='PENDING'`, `o."employeeId" <> ${me}`,
      `(o."approverId" = ${me}${user.role === "ADMIN" ? ` OR o."approverRole"='ADMIN'` : ""})`];
    const s = str(q.search);
    if (s) {
      const p = qb.add(like(s));
      where.push(`(e."fullName" ILIKE ${p} OR e.code ILIKE ${p} OR o.code ILIKE ${p})`);
    }
    const from = `FROM overtime_requests o JOIN employees e ON e.id=o."employeeId" JOIN departments d ON d.id=e."departmentId" WHERE ${where.join(" AND ")}`;
    const pool = getPool();
    const total = (await oneOf(pool, `SELECT count(*) AS n ${from}`, qb.params)).n;
    const items = await rowsOf(
      pool,
      `SELECT o.id, o.code, e."fullName" AS "employeeName", e.code AS "employeeCode", d.name AS "departmentName", o."workDate", o.hours, o.reason,
              (SELECT at.hours FROM attendances at WHERE at."employeeId"=o."employeeId" AND at."workDate"=o."workDate") AS "attendanceHours",
              o."createdAt"
       ${from} ORDER BY o.id LIMIT ${pageSize} OFFSET ${offset}`,
      qb.params
    );
    return { total, items: items.map((x) => ({ ...x, credit: creditFor(x.hours) })) };
  }],

  ["POST", "/api/overtime/:id/approve", undefined, async ({ params, user }) => {
    const credit = await tx(async (c) => {
      const r = await oneOf(c, `SELECT * FROM overtime_requests WHERE id=$1 FOR UPDATE`, [params.id]);
      if (!r) throw notFound("Đăng ký không còn tồn tại");
      if (r.employeeId === user.eid) throw fail("Bạn không thể duyệt đăng ký của chính mình");
      if (r.status !== "PENDING") throw fail("Đăng ký đã được xử lý bởi người khác");
      if (!canAct(r, user)) throw forbidden("Bạn không có quyền xử lý đăng ký này");
      const credit = creditFor(r.hours);
      await c.query(
        `INSERT INTO leave_types (name,"daysPerYear","isPaid","hasOwnBalance") VALUES ($1,0,true,true) ON CONFLICT (name) DO NOTHING`, [TYPE_NAME]
      );
      const t = await oneOf(c, `SELECT id FROM leave_types WHERE name=$1`, [TYPE_NAME]);
      await c.query(
        `INSERT INTO leave_balances ("employeeId","leaveTypeId",year,total) VALUES ($1,$2,$3,$4)
         ON CONFLICT ("employeeId","leaveTypeId",year) DO UPDATE SET total = leave_balances.total + EXCLUDED.total, "updatedAt"=${NOW}`,
        [r.employeeId, t.id, +r.workDate.slice(0, 4), credit]
      );
      await c.query(
        `UPDATE overtime_requests SET status='APPROVED', credit=$1, "decidedBy"=$2, "decidedAt"=${NOW}, "updatedAt"=${NOW} WHERE id=$3`,
        [credit, user.eid, r.id]
      );
      await notify(c, r.employeeId, `Đăng ký làm thêm ${r.code} (${dmy(r.workDate)}, ${r.hours} giờ) đã được duyệt, bạn được cộng ${credit} ngày nghỉ bù`);
      return credit;
    });
    return ok(`Đã duyệt, cộng ${credit} ngày nghỉ bù cho nhân viên`);
  }],

  ["POST", "/api/overtime/:id/reject", undefined, async ({ params, body, user }) => {
    await tx(async (c) => {
      const r = await oneOf(c, `SELECT * FROM overtime_requests WHERE id=$1 FOR UPDATE`, [params.id]);
      if (!r) throw notFound("Đăng ký không còn tồn tại");
      if (r.employeeId === user.eid) throw fail("Bạn không thể từ chối đăng ký của chính mình");
      if (r.status !== "PENDING") throw fail("Đăng ký đã được xử lý bởi người khác");
      if (!canAct(r, user)) throw forbidden("Bạn không có quyền xử lý đăng ký này");
      const note = str(body.note);
      if (!note) throw fail("Vui lòng nhập lý do từ chối");
      if (note.length > 500) throw fail("Lý do từ chối tối đa 500 ký tự");
      await c.query(`UPDATE overtime_requests SET status='REJECTED', note=$1, "decidedBy"=$2, "decidedAt"=${NOW}, "updatedAt"=${NOW} WHERE id=$3`, [note, user.eid, r.id]);
      await notify(c, r.employeeId, `Đăng ký làm thêm ${r.code} (${dmy(r.workDate)}) bị từ chối. Lý do: ${note}`);
    });
    return ok("Đã từ chối đăng ký");
  }],

  ["POST", "/api/overtime/:id/cancel", undefined, async ({ params, user }) => {
    await tx(async (c) => {
      const r = await oneOf(c, `SELECT * FROM overtime_requests WHERE id=$1 FOR UPDATE`, [params.id]);
      if (!r) throw notFound("Đăng ký không còn tồn tại");
      if (r.employeeId !== user.eid) throw forbidden("Bạn không có quyền hủy đăng ký này");
      if (r.status !== "PENDING") throw fail("Đăng ký đã được xử lý xong, không thể hủy");
      await c.query(`UPDATE overtime_requests SET status='CANCELED', "updatedAt"=${NOW} WHERE id=$1`, [r.id]);
    });
    return ok("Đã hủy đăng ký làm thêm");
  }],
];

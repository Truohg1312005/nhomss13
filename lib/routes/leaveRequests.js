import { getPool, tx, NOW } from "../db.js";
import { sheetFile } from "../xlsx.js";
import { QB, fail, notFound, forbidden, ok, str, intOrNull, isDate, paging, like, todayVN, addDays, dow, dmy, dm, visibleSql } from "../util.js";

const MA = ["MANAGER", "ADMIN"];
const DIRECT = "DIRECT_MANAGER";
const r1 = (n) => Math.round(n * 10) / 10;

// Chạy truy vấn trên pool hoặc trên client của giao dịch
const rowsOf = async (c, t, p = []) => (await c.query(t, p)).rows;
const oneOf = async (c, t, p = []) => (await c.query(t, p)).rows[0] || null;

const range = (r) => (r.fromDate === r.toDate ? dmy(r.fromDate) : `${dmy(r.fromDate)} – ${dmy(r.toDate)}`);

// Số ngày nghỉ: bỏ ngày không làm việc trong tuần và ngày lễ; nửa ngày khi Từ ngày = Đến ngày
async function countDays(c, from, to, session) {
  const working = (await rowsOf(c, `SELECT "dayOfWeek" FROM work_weeks WHERE "isWorking"`)).map((w) => w.dayOfWeek);
  const hol = new Set((await rowsOf(c, `SELECT "holidayDate" FROM holidays WHERE "holidayDate" >= $1 AND "holidayDate" <= $2`, [from, to])).map((h) => h.holidayDate));
  let days = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (working.includes(dow(d)) && !hol.has(d)) days += 1;
  if (from === to && session !== "FULL" && days > 0) days = 0.5;
  return days;
}

const findAdmin = (c, excludeEmpId) =>
  oneOf(
    c,
    `SELECT e.id, e."fullName" FROM accounts a JOIN employees e ON e.id=a."employeeId"
     WHERE a.role='ADMIN' AND a.status='ACTIVE' AND a."employeeId" <> $1 AND e.status <> 'RESIGNED' ORDER BY a.id LIMIT 1`,
    [excludeEmpId]
  );

async function buildFlow(c, emp, days) {
  const rules = await rowsOf(c, `SELECT * FROM approval_rules ORDER BY "fromDays"`);
  if (rules.length === 0) return { steps: [], error: "Chưa có cấu hình phê duyệt cho số ngày này, vui lòng liên hệ quản trị" };
  let rule = rules[0];
  for (const r of rules) if (r.fromDays <= days) rule = r;
  const roles = [rule.approver1];
  if (rule.levels >= 2) roles.push(rule.approver2 || "ADMIN");
  const dm_ = (await oneOf(c, `SELECT "managerId" FROM departments WHERE id=$1`, [emp.departmentId]))?.managerId ?? null;

  const steps = [];
  for (let i = 0; i < roles.length; i++) {
    let role = roles[i];
    let approver = null;
    if (role === DIRECT) {
      const mid = emp.managerId ?? dm_;
      if (mid !== null && mid !== emp.id)
        approver = await oneOf(c, `SELECT id, "fullName" FROM employees WHERE id=$1 AND status <> 'RESIGNED'`, [mid]);
      if (!approver) role = "ADMIN";
    }
    if (role === "ADMIN") approver = await findAdmin(c, emp.id);
    if (!approver) return { steps, error: "Chưa có người duyệt hợp lệ" };
    steps.push({ level: i + 1, role, approverId: approver.id, approverName: approver.fullName });
  }
  return { steps, error: null };
}

async function evaluate(c, input, emp, requireReason) {
  const ev = { days: null, remaining: null, balance: null, steps: [], error: null, session: "FULL" };
  const err = (m) => ((ev.error = m), ev);
  const typeId = intOrNull(input.leaveTypeId);
  if (typeId === null || Number.isNaN(typeId)) return err("Vui lòng chọn loại nghỉ");
  const type = await oneOf(c, "SELECT * FROM leave_types WHERE id=$1", [typeId]);
  if (!type) return err("Loại nghỉ không còn tồn tại");
  const from = input.fromDate ? String(input.fromDate).slice(0, 10) : null;
  const to = input.toDate ? String(input.toDate).slice(0, 10) : null;
  if (!from || !to || !isDate(from) || !isDate(to)) return err("Vui lòng chọn ngày nghỉ");
  const session = str(input.session) || "FULL";
  ev.session = session;
  if (!["FULL", "MORNING", "AFTERNOON"].includes(session)) return err("Buổi nghỉ không hợp lệ");
  if (to < from) return err("Ngày kết thúc phải sau hoặc bằng ngày bắt đầu");
  if (from < todayVN()) return err("Từ ngày không được trước ngày hiện tại");
  if (session !== "FULL" && from !== to) return err("Chỉ được chọn nửa ngày khi Từ ngày bằng Đến ngày");
  if (requireReason) {
    const reason = str(input.reason);
    if (!reason) return err("Vui lòng nhập lý do");
    if (reason.length > 500) return err("Lý do tối đa 500 ký tự");
  }
  ev.days = await countDays(c, from, to, session);
  ev.type = type; ev.from = from; ev.to = to; ev.typeId = typeId;

  const others = await rowsOf(
    c,
    `SELECT * FROM leave_requests WHERE "employeeId"=$1 AND status NOT IN ('REJECTED','CANCELED') AND "fromDate" <= $3 AND "toDate" >= $2`,
    [emp.id, from, to]
  );
  for (const o of others) {
    const halfBoth = from === to && o.fromDate === from && o.toDate === from && session !== "FULL" && o.session !== "FULL" && session !== o.session;
    if (!halfBoth) return err(`Trùng lịch với đơn đã gửi (${dm(o.fromDate)} – ${dm(o.toDate)})`);
  }
  if (ev.days === 0) return err("Khoảng thời gian đã chọn không có ngày làm việc nào");

  if (type.hasOwnBalance) {
    const year = +from.slice(0, 4);
    const bal = await oneOf(c, `SELECT * FROM leave_balances WHERE "employeeId"=$1 AND "leaveTypeId"=$2 AND year=$3`, [emp.id, type.id, year]);
    if (!bal) return err(`Chưa có số phép năm ${year} cho loại nghỉ này, vui lòng liên hệ quản trị`);
    ev.balance = bal;
    ev.remaining = r1(bal.total - bal.used - bal.held);
    if (ev.days > ev.remaining) return err("Vượt số phép còn lại");
  }
  const { steps, error } = await buildFlow(c, emp, ev.days);
  ev.steps = steps;
  ev.error = error;
  return ev;
}

const notify = (c, recipientId, content, requestId) =>
  c.query(`INSERT INTO notifications ("recipientId", content, "requestId") VALUES ($1,$2,$3)`, [recipientId, content, requestId]);

function canAct(r, user) {
  if (r.employeeId === user.eid) return false;
  const isAdmin = user.role === "ADMIN";
  if (r.status === "PENDING_L1") return r.approver1Id === user.eid || (r.approver1Role === "ADMIN" && isAdmin);
  if (r.status === "PENDING_L2") return r.approver2Id === user.eid || (r.approver2Role === "ADMIN" && isAdmin);
  return false;
}

async function returnHeld(c, r) {
  const t = await oneOf(c, `SELECT "hasOwnBalance" FROM leave_types WHERE id=$1`, [r.leaveTypeId]);
  if (!t?.hasOwnBalance) return;
  await c.query(
    `UPDATE leave_balances SET held = GREATEST(0, held - $1), "updatedAt"=${NOW}
     WHERE "employeeId"=$2 AND "leaveTypeId"=$3 AND year=$4`,
    [r.days, r.employeeId, r.leaveTypeId, +r.fromDate.slice(0, 4)]
  );
}

const lockRequest = (c, id) => oneOf(c, `SELECT * FROM leave_requests WHERE id=$1 FOR UPDATE`, [id]);
const PENDING = ["PENDING_L1", "PENDING_L2"];

const ST_TEXT = { PENDING_L1: "Chờ duyệt cấp 1", PENDING_L2: "Chờ duyệt cấp 2", APPROVED: "Đã duyệt", REJECTED: "Từ chối", CANCELED: "Đã hủy" };
const SESS_TEXT = { FULL: "Cả ngày", MORNING: "Sáng", AFTERNOON: "Chiều" };

// Danh sách đơn theo phạm vi: scope=mine (đơn của mình) hoặc phạm vi xem của Quản lý/Quản trị
async function listAll(q, user, asFile) {
  const { pageSize, offset } = paging(q);
  const qb = new QB();
  const mine = q.scope === "mine" || user.role === "EMPLOYEE";
  const where = [mine ? `r."employeeId" = ${qb.add(user.eid)}` : visibleSql(qb, user.role, user.eid, true, "e")];
  const s = str(q.search);
  if (s) {
    const p = qb.add(like(s));
    where.push(`(e."fullName" ILIKE ${p} OR e.code ILIKE ${p} OR r.code ILIKE ${p})`);
  }
  if (q.status) where.push(`r.status = ${qb.add(q.status)}`);
  const d = intOrNull(q.departmentId);
  if (d !== null && !Number.isNaN(d)) where.push(`e."departmentId" = ${qb.add(d)}`);
  const lt = intOrNull(q.leaveTypeId);
  if (lt !== null && !Number.isNaN(lt)) where.push(`r."leaveTypeId" = ${qb.add(lt)}`);
  if (q.fromDate && isDate(q.fromDate)) where.push(`r."toDate" >= ${qb.add(q.fromDate)}`);
  if (q.toDate && isDate(q.toDate)) where.push(`r."fromDate" <= ${qb.add(q.toDate)}`);
  const from = `FROM leave_requests r JOIN employees e ON e.id=r."employeeId" JOIN departments d ON d.id=e."departmentId"
                JOIN leave_types t ON t.id=r."leaveTypeId" WHERE ${where.join(" AND ")}`;
  const pool = getPool();

  if (asFile) {
    const all = await rowsOf(
      pool,
      `SELECT r.code, e.code AS ecode, e."fullName", d.name AS dname, t.name AS tname, r."fromDate", r."toDate", r.session, r.days, r.status, r.reason, r."createdAt"
       ${from} ORDER BY r.id DESC LIMIT 5000`,
      qb.params
    );
    if (all.length === 0) throw fail("Không có dữ liệu để xuất");
    return sheetFile(
      "Don nghi",
      ["Mã đơn", "Mã NV", "Nhân viên", "Phòng ban", "Loại nghỉ", "Từ ngày", "Đến ngày", "Buổi", "Số ngày", "Trạng thái", "Lý do", "Ngày gửi"],
      all.map((r) => [r.code, r.ecode, r.fullName, r.dname, r.tname, r.fromDate, r.toDate, SESS_TEXT[r.session] ?? r.session, r.days,
        ST_TEXT[r.status] ?? r.status, r.reason, String(r.createdAt).slice(0, 10)]),
      `DonNghi_${todayVN()}.xlsx`
    );
  }
  const total = (await oneOf(pool, `SELECT count(*) AS n ${from}`, qb.params)).n;
  const items = await rowsOf(
    pool,
    `SELECT r.id, r.code, e.code AS "employeeCode", e."fullName" AS "employeeName", d.name AS "departmentName", t.name AS "leaveTypeName",
            r."fromDate", r."toDate", r.session, r.days, r.status, r."currentLevel", r."totalLevels"
     ${from} ORDER BY r.id DESC LIMIT ${pageSize} OFFSET ${offset}`,
    qb.params
  );
  return { total, items };
}

export default [
  ["GET", "/api/leave-requests/preview", undefined, async ({ q, user }) => {
    const pool = getPool();
    const emp = await oneOf(pool, `SELECT id, "departmentId", "managerId" FROM employees WHERE id=$1`, [user.eid]);
    const typeId = intOrNull(q.leaveTypeId);
    const fromOk = q.fromDate && isDate(q.fromDate), toOk = q.toDate && isDate(q.toDate);
    const hasType = typeId !== null && !Number.isNaN(typeId);

    if (!hasType || !fromOk || !toOk) {
      let remaining = null;
      if (hasType) {
        const year = +(fromOk ? q.fromDate : todayVN()).slice(0, 4);
        const bal = await oneOf(pool, `SELECT total, used, held FROM leave_balances WHERE "employeeId"=$1 AND "leaveTypeId"=$2 AND year=$3`, [emp.id, typeId, year]);
        if (bal) remaining = r1(bal.total - bal.used - bal.held);
      }
      return { days: null, remaining, error: null, flow: [] };
    }
    const ev = await evaluate(pool, q, emp, false);
    if (ev.remaining === null) {
      const bal = await oneOf(pool, `SELECT total, used, held FROM leave_balances WHERE "employeeId"=$1 AND "leaveTypeId"=$2 AND year=$3`, [emp.id, typeId, +q.fromDate.slice(0, 4)]);
      if (bal) ev.remaining = r1(bal.total - bal.used - bal.held);
    }
    return {
      days: ev.days,
      remaining: ev.remaining,
      error: ev.error,
      flow: ev.steps.map((s) => ({ level: s.level, role: s.role, approverName: s.approverName })),
    };
  }],

  ["POST", "/api/leave-requests", undefined, async ({ body, user }) => {
    const id = await tx(async (c) => {
      const emp = await oneOf(c, `SELECT id, "fullName", "departmentId", "managerId" FROM employees WHERE id=$1`, [user.eid]);
      await c.query("SELECT pg_advisory_xact_lock(7001)");
      const ev = await evaluate(c, body, emp, true);
      if (ev.error) throw fail(ev.error);
      const steps = ev.steps;

      const last = (await oneOf(c, `SELECT code FROM leave_requests ORDER BY id DESC LIMIT 1`))?.code;
      let n = 0;
      if (last && last.length > 2 && /^\d+$/.test(last.slice(2))) n = parseInt(last.slice(2), 10);
      const code = "DN" + String(n + 1).padStart(4, "0");

      if (ev.balance) {
        const u = await c.query(
          `UPDATE leave_balances SET held = held + $1, "updatedAt"=${NOW} WHERE id=$2 AND total - used - held >= $1`,
          [ev.days, ev.balance.id]
        );
        if (u.rowCount === 0) throw fail("Số phép vừa được thay đổi, vui lòng thử lại");
      }
      const ins = await c.query(
        `INSERT INTO leave_requests (code,"employeeId","leaveTypeId","fromDate","toDate",session,days,reason,status,"currentLevel","totalLevels",
           "approver1Role","approver1Id","approver2Role","approver2Id")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'PENDING_L1',1,$9,$10,$11,$12,$13) RETURNING id`,
        [code, emp.id, ev.typeId, ev.from, ev.to, ev.session, ev.days, str(body.reason), steps.length,
         steps[0].role, steps[0].approverId, steps[1]?.role ?? null, steps[1]?.approverId ?? null]
      );
      const rid = ins.rows[0].id;
      await c.query(`INSERT INTO approval_histories ("requestId","actorId",action) VALUES ($1,$2,'SUBMIT')`, [rid, emp.id]);
      await notify(c, steps[0].approverId, `Có đơn nghỉ ${code} của ${emp.fullName} (${range({ fromDate: ev.from, toDate: ev.to })}) đang chờ bạn duyệt`, rid);
      return rid;
    });
    return { message: "Đã gửi đơn, đang chờ duyệt cấp 1", id };
  }],

  ["GET", "/api/leave-requests/all", MA, async ({ q, user }) => listAll(q, user, false)],
  ["GET", "/api/leave-requests/export", undefined, async ({ q, user }) => listAll(q, user, true)],

  ["GET", "/api/leave-requests/mine", undefined, async ({ q, user }) => {
    const { pageSize, offset } = paging(q);
    const qb = new QB();
    const where = [`r."employeeId" = ${qb.add(user.eid)}`];
    if (q.status) where.push(`r.status = ${qb.add(q.status)}`);
    const lt = intOrNull(q.leaveTypeId);
    if (lt !== null && !Number.isNaN(lt)) where.push(`r."leaveTypeId" = ${qb.add(lt)}`);
    const from = `FROM leave_requests r JOIN leave_types t ON t.id=r."leaveTypeId" WHERE ${where.join(" AND ")}`;
    const pool = getPool();
    const total = (await oneOf(pool, `SELECT count(*) AS n ${from}`, qb.params)).n;
    const items = await rowsOf(
      pool,
      `SELECT r.id, r.code, t.name AS "leaveTypeName", r."fromDate", r."toDate", r.session, r.days, r.status, r."currentLevel", r."totalLevels"
       ${from} ORDER BY r.id DESC LIMIT ${pageSize} OFFSET ${offset}`,
      qb.params
    );
    return { total, items };
  }],

  ["GET", "/api/leave-requests/pending", MA, async ({ q, user }) => {
    const { pageSize, offset } = paging(q);
    const qb = new QB();
    const me = qb.add(user.eid);
    const isAdmin = user.role === "ADMIN";
    const where = [
      `r."employeeId" <> ${me}`,
      `((r.status='PENDING_L1' AND (r."approver1Id" = ${me}${isAdmin ? ` OR r."approver1Role"='ADMIN'` : ""}))
        OR (r.status='PENDING_L2' AND (r."approver2Id" = ${me}${isAdmin ? ` OR r."approver2Role"='ADMIN'` : ""})))`,
    ];
    const s = str(q.search);
    if (s) {
      const p = qb.add(like(s));
      where.push(`(e."fullName" ILIKE ${p} OR e.code ILIKE ${p} OR r.code ILIKE ${p})`);
    }
    const d = intOrNull(q.departmentId);
    if (d !== null && !Number.isNaN(d)) where.push(`e."departmentId" = ${qb.add(d)}`);
    const lt = intOrNull(q.leaveTypeId);
    if (lt !== null && !Number.isNaN(lt)) where.push(`r."leaveTypeId" = ${qb.add(lt)}`);
    const from = `FROM leave_requests r JOIN employees e ON e.id=r."employeeId" JOIN departments d ON d.id=e."departmentId"
                  JOIN leave_types t ON t.id=r."leaveTypeId" WHERE ${where.join(" AND ")}`;
    const pool = getPool();
    const total = (await oneOf(pool, `SELECT count(*) AS n ${from}`, qb.params)).n;
    const items = await rowsOf(
      pool,
      `SELECT r.id, r.code, e."fullName" AS "employeeName", d.name AS "departmentName", t.name AS "leaveTypeName",
              r."fromDate", r."toDate", r.session, r.days, r."currentLevel", r."totalLevels"
       ${from} ORDER BY r.id LIMIT ${pageSize} OFFSET ${offset}`,
      qb.params
    );
    return { total, items };
  }],

  ["GET", "/api/leave-requests/:id", undefined, async ({ params, user }) => {
    const pool = getPool();
    const r = await oneOf(
      pool,
      `SELECT r.*, e.code AS "employeeCode", e."fullName" AS "employeeName", e."departmentId", d.name AS "departmentName",
              t.name AS "leaveTypeName", a1."fullName" AS "approver1Name", a2."fullName" AS "approver2Name"
       FROM leave_requests r JOIN employees e ON e.id=r."employeeId" JOIN departments d ON d.id=e."departmentId"
       JOIN leave_types t ON t.id=r."leaveTypeId" LEFT JOIN employees a1 ON a1.id=r."approver1Id" LEFT JOIN employees a2 ON a2.id=r."approver2Id"
       WHERE r.id=$1`,
      [params.id]
    );
    if (!r) throw notFound("Đơn không còn tồn tại");
    const me = user.eid;
    const act = canAct(r, user);
    let allowed = r.employeeId === me || r.approver1Id === me || r.approver2Id === me || act || user.role === "ADMIN";
    if (!allowed) {
      const qb = new QB();
      const w = visibleSql(qb, user.role, me, false);
      allowed = !!(await oneOf(pool, `SELECT 1 FROM employees e WHERE ${w} AND e.id = ${qb.add(r.employeeId)}`, qb.params));
    }
    if (!allowed) throw forbidden("Bạn không có quyền xem đơn này");

    const history = await rowsOf(
      pool,
      `SELECT h."actedAt", a."fullName" AS "actorName", h.action, h.level, h.note FROM approval_histories h
       JOIN employees a ON a.id=h."actorId" WHERE h."requestId"=$1 ORDER BY h."actedAt", h.id`,
      [params.id]
    );
    const coLeavers = await rowsOf(
      pool,
      `SELECT e."fullName" AS "employeeName", x."fromDate", x."toDate" FROM leave_requests x JOIN employees e ON e.id=x."employeeId"
       WHERE x.id <> $1 AND x.status='APPROVED' AND e."departmentId"=$2 AND x."fromDate" <= $4 AND x."toDate" >= $3 ORDER BY x.id`,
      [params.id, r.departmentId, r.fromDate, r.toDate]
    );
    return {
      id: r.id, code: r.code, status: r.status, currentLevel: r.currentLevel, totalLevels: r.totalLevels,
      fromDate: r.fromDate, toDate: r.toDate, session: r.session, days: r.days, reason: r.reason,
      employeeId: r.employeeId, employeeCode: r.employeeCode, employeeName: r.employeeName,
      departmentName: r.departmentName, leaveTypeName: r.leaveTypeName,
      approver1Name: r.approver1Name, approver1Role: r.approver1Role,
      approver2Name: r.approver2Name, approver2Role: r.approver2Role,
      canAct: act,
      canCancel: r.employeeId === me && PENDING.includes(r.status),
      history, coLeavers,
    };
  }],

  ["POST", "/api/leave-requests/:id/approve", undefined, async ({ params, user }) => {
    await tx(async (c) => {
      const r = await lockRequest(c, params.id);
      if (!r) throw notFound("Đơn không còn tồn tại");
      if (r.employeeId === user.eid) throw fail("Bạn không thể duyệt đơn của chính mình");
      if (!PENDING.includes(r.status)) throw fail("Đơn đã được xử lý bởi người khác");
      if (!canAct(r, user)) throw forbidden("Bạn không có quyền xử lý đơn này ở cấp hiện tại");
      const level = r.currentLevel;
      await c.query(`INSERT INTO approval_histories ("requestId","actorId",action,level) VALUES ($1,$2,'APPROVE',$3)`, [r.id, user.eid, level]);
      const emp = await oneOf(c, `SELECT "fullName" FROM employees WHERE id=$1`, [r.employeeId]);

      if (level < r.totalLevels) {
        await c.query(`UPDATE leave_requests SET "currentLevel"=$1, status='PENDING_L2', "updatedAt"=${NOW} WHERE id=$2`, [level + 1, r.id]);
        await notify(c, r.employeeId, `Đơn nghỉ ${r.code} đã được duyệt cấp ${level}, đang chờ duyệt cấp ${level + 1}`, r.id);
        if (r.approver2Id !== null)
          await notify(c, r.approver2Id, `Có đơn nghỉ ${r.code} của ${emp.fullName} (${range(r)}) đang chờ bạn duyệt`, r.id);
      } else {
        await c.query(`UPDATE leave_requests SET status='APPROVED', "updatedAt"=${NOW} WHERE id=$1`, [r.id]);
        const t = await oneOf(c, `SELECT "hasOwnBalance" FROM leave_types WHERE id=$1`, [r.leaveTypeId]);
        if (t?.hasOwnBalance)
          await c.query(
            `UPDATE leave_balances SET held = GREATEST(0, held - $1), used = used + $1, "updatedAt"=${NOW}
             WHERE "employeeId"=$2 AND "leaveTypeId"=$3 AND year=$4`,
            [r.days, r.employeeId, r.leaveTypeId, +r.fromDate.slice(0, 4)]
          );
        await notify(c, r.employeeId, `Đơn nghỉ ${r.code} (${range(r)}) đã được duyệt`, r.id);
      }
    });
    return ok("Đã duyệt đơn");
  }],

  ["POST", "/api/leave-requests/:id/reject", undefined, async ({ params, body, user }) => {
    await tx(async (c) => {
      const r = await lockRequest(c, params.id);
      if (!r) throw notFound("Đơn không còn tồn tại");
      if (r.employeeId === user.eid) throw fail("Bạn không thể từ chối đơn của chính mình");
      if (!PENDING.includes(r.status)) throw fail("Đơn đã được xử lý bởi người khác");
      if (!canAct(r, user)) throw forbidden("Bạn không có quyền xử lý đơn này ở cấp hiện tại");
      const note = str(body.note);
      if (!note) throw fail("Vui lòng nhập lý do từ chối");
      if (note.length > 500) throw fail("Lý do từ chối tối đa 500 ký tự");
      await c.query(`UPDATE leave_requests SET status='REJECTED', "updatedAt"=${NOW} WHERE id=$1`, [r.id]);
      await returnHeld(c, r);
      await c.query(`INSERT INTO approval_histories ("requestId","actorId",action,level,note) VALUES ($1,$2,'REJECT',$3,$4)`, [r.id, user.eid, r.currentLevel, note]);
      await notify(c, r.employeeId, `Đơn nghỉ ${r.code} (${range(r)}) bị từ chối. Lý do: ${note}`, r.id);
    });
    return ok("Đã từ chối đơn");
  }],

  ["POST", "/api/leave-requests/:id/cancel", undefined, async ({ params, user }) => {
    await tx(async (c) => {
      const r = await lockRequest(c, params.id);
      if (!r) throw notFound("Đơn không còn tồn tại");
      if (r.employeeId !== user.eid) throw forbidden("Bạn không có quyền hủy đơn này");
      if (!PENDING.includes(r.status)) throw fail("Đơn đã được xử lý xong, không thể hủy");
      await c.query(`UPDATE leave_requests SET status='CANCELED', "updatedAt"=${NOW} WHERE id=$1`, [r.id]);
      await returnHeld(c, r);
      await c.query(`INSERT INTO approval_histories ("requestId","actorId",action) VALUES ($1,$2,'CANCEL')`, [r.id, user.eid]);
    });
    return ok("Đã hủy đơn, số phép tạm giữ đã được hoàn lại");
  }],
];

import { rows, one } from "../db.js";
import { QB, todayVN, addDays, addMonths, dow, visibleSql } from "../util.js";

const MA = ["MANAGER", "ADMIN"];
const r1 = (n) => Math.round(n * 10) / 10;

export default [
  // Một lần gọi cho toàn bộ trang chủ (nhanh hơn gọi nhiều API riêng lẻ)
  ["GET", "/api/dashboard", undefined, async ({ user }) => {
    const today = todayVN();
    const year = +today.slice(0, 4);
    const monthStart = today.slice(0, 8) + "01";
    const monthEnd = addDays(addMonths(monthStart, 1), -1);
    const isMA = MA.includes(user.role);
    const dept = (await one(`SELECT "departmentId" FROM employees WHERE id=$1`, [user.eid]))?.departmentId;

    // Ngày làm việc trong tuần này
    const mon = addDays(today, -(dow(today) - 1));
    const sun = addDays(mon, 6);

    const qb = new QB();
    const scope = visibleSql(qb, user.role, user.eid, true);
    const sp = qb.params;

    const [balances, recent, unread, wk, hol, offRows, nextHol] = await Promise.all([
      rows(
        `SELECT b.id, t.name AS "leaveTypeName", b.total, b.used, b.held, (b.total-b.used-b.held) AS remaining
         FROM leave_balances b JOIN leave_types t ON t.id=b."leaveTypeId" WHERE b."employeeId"=$1 AND b.year=$2 ORDER BY t.name`,
        [user.eid, year]
      ),
      rows(
        `SELECT r.id, r.code, t.name AS "leaveTypeName", r."fromDate", r."toDate", r.session, r.days, r.status
         FROM leave_requests r JOIN leave_types t ON t.id=r."leaveTypeId" WHERE r."employeeId"=$1 ORDER BY r.id DESC LIMIT 5`,
        [user.eid]
      ),
      one(`SELECT count(*) AS n FROM notifications WHERE "recipientId"=$1 AND NOT "isRead"`, [user.eid]),
      rows(`SELECT "dayOfWeek" FROM work_weeks WHERE "isWorking"`),
      rows(`SELECT "holidayDate" FROM holidays WHERE "holidayDate" BETWEEN $1 AND $2`, [mon, sun]),
      // Người nghỉ trong tuần: quản trị xem toàn công ty, người khác xem phòng ban mình
      rows(
        `SELECT e."fullName" AS name, d.name AS "departmentName", r."fromDate", r."toDate", r.session
         FROM leave_requests r JOIN employees e ON e.id=r."employeeId" JOIN departments d ON d.id=e."departmentId"
         WHERE r.status='APPROVED' AND r."fromDate" <= $2 AND r."toDate" >= $1 AND ($3 OR e."departmentId" = $4)`,
        [mon, sun, user.role === "ADMIN", dept]
      ),
      one(`SELECT "holidayDate", name FROM holidays WHERE "holidayDate" >= $1 ORDER BY "holidayDate" LIMIT 1`, [today]),
    ]);

    const working = wk.map((w) => w.dayOfWeek);
    const hset = new Set(hol.map((h) => h.holidayDate));
    const week = [];
    for (let d = mon; d <= sun; d = addDays(d, 1)) {
      if (!working.includes(dow(d)) || hset.has(d)) continue;
      for (const r of offRows) if (r.fromDate <= d && r.toDate >= d)
        week.push({ date: d, name: r.name, departmentName: r.departmentName, session: r.session });
    }
    const offToday = week.filter((w) => w.date === today);

    const out = {
      year, today, balances, recent, unread: unread.n, week, offToday,
      scopeLabel: user.role === "ADMIN" ? "toàn công ty" : "phòng ban của bạn",
      nextHoliday: nextHol ? { date: nextHol.holidayDate, name: nextHol.name } : null,
      pending: null, pendingOld: null, monthByDept: [], monthByType: [], trend: [], headcount: null,
    };

    if (isMA) {
      const p = new QB();
      const me = p.add(user.eid);
      const isAdmin = user.role === "ADMIN";
      const pend = await one(
        `SELECT count(*) AS n, count(*) FILTER (WHERE r."createdAt" <= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh') - interval '2 days') AS old
         FROM leave_requests r WHERE r."employeeId" <> ${me} AND
           ((r.status='PENDING_L1' AND (r."approver1Id"=${me}${isAdmin ? ` OR r."approver1Role"='ADMIN'` : ""}))
            OR (r.status='PENDING_L2' AND (r."approver2Id"=${me}${isAdmin ? ` OR r."approver2Role"='ADMIN'` : ""})))`,
        p.params
      );
      out.pending = pend.n;
      out.pendingOld = pend.old;
      const po = await one(
        `SELECT count(*) AS n FROM overtime_requests o WHERE o.status='PENDING' AND o."employeeId" <> $1 AND (o."approverId"=$1${isAdmin ? ` OR o."approverRole"='ADMIN'` : ""})`,
        [user.eid]
      );
      out.pendingOvertime = po.n;

      // Mỗi truy vấn dùng bộ tham số riêng (PostgreSQL không cho thừa tham số)
      const from6 = addMonths(monthStart, -5);
      const run = (build) => {
        const q2 = new QB();
        const sc = visibleSql(q2, user.role, user.eid, true);
        const sql = build(sc, (v) => q2.add(v));
        return rows(sql, q2.params);
      };
      const [byDept, byType, trend, head] = await Promise.all([
        run((sc, a) => `SELECT d.name AS label, sum(r.days) AS value FROM leave_requests r JOIN employees e ON e.id=r."employeeId"
           JOIN departments d ON d.id=e."departmentId" WHERE r.status='APPROVED' AND r."fromDate" BETWEEN ${a(monthStart)} AND ${a(monthEnd)} AND ${sc}
           GROUP BY d.name ORDER BY d.name`),
        run((sc, a) => `SELECT t.name AS label, sum(r.days) AS value FROM leave_requests r JOIN employees e ON e.id=r."employeeId"
           JOIN leave_types t ON t.id=r."leaveTypeId" WHERE r.status='APPROVED' AND r."fromDate" BETWEEN ${a(monthStart)} AND ${a(monthEnd)} AND ${sc}
           GROUP BY t.id, t.name ORDER BY t.id`),
        run((sc, a) => `SELECT to_char(r."fromDate",'YYYY-MM') AS month, sum(r.days) AS days FROM leave_requests r JOIN employees e ON e.id=r."employeeId"
           WHERE r.status='APPROVED' AND r."fromDate" >= ${a(from6)} AND r."fromDate" <= ${a(monthEnd)} AND ${sc} GROUP BY 1`),
        run((sc) => `SELECT e.status, count(*) AS n FROM employees e WHERE ${sc} GROUP BY e.status`),
      ]);
      out.monthByDept = byDept.map((x) => ({ label: x.label, value: r1(x.value) }));
      out.monthByType = byType.map((x) => ({ label: x.label, value: r1(x.value) }));
      const tm = new Map(trend.map((t) => [t.month, r1(t.days)]));
      for (let i = 0; i < 6; i++) {
        const m = addMonths(from6, i).slice(0, 7);
        out.trend.push({ month: m, days: tm.get(m) ?? 0 });
      }
      const total = head.reduce((s, h) => s + h.n, 0);
      out.headcount = { total, active: total - (head.find((h) => h.status === "RESIGNED")?.n ?? 0), offToday: offToday.length };
    }
    return out;
  }],
];

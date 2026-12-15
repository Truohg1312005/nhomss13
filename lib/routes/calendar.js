import { query, one, rows, tx, NOW } from "../db.js";
import { fail, notFound, ok, str, intOrNull, isDate, todayVN, addDays, addMonths, dow } from "../util.js";

const ADMIN = ["ADMIN"];

function holidayInput(b) {
  const name = str(b.name);
  if (!name) throw fail("Vui lòng nhập tên ngày nghỉ");
  if (name.length > 100) throw fail("Tên ngày nghỉ tối đa 100 ký tự");
  const d = b.holidayDate ? String(b.holidayDate).slice(0, 10) : null;
  if (!d || !isDate(d)) throw fail("Vui lòng chọn ngày nghỉ");
  return { name, date: d };
}

export default [
  ["GET", "/api/calendar/holidays", undefined, async () =>
    rows(`SELECT id, "holidayDate", name FROM holidays ORDER BY "holidayDate"`)],

  ["POST", "/api/calendar/holidays", ADMIN, async ({ body }) => {
    const h = holidayInput(body);
    if (await one(`SELECT 1 FROM holidays WHERE "holidayDate"=$1`, [h.date])) throw fail("Ngày nghỉ này đã tồn tại");
    await query(`INSERT INTO holidays ("holidayDate", name) VALUES ($1,$2)`, [h.date, h.name]);
    return ok("Đã lưu ngày nghỉ");
  }],

  ["PUT", "/api/calendar/holidays/:id", ADMIN, async ({ params, body }) => {
    if (!(await one("SELECT 1 FROM holidays WHERE id=$1", [params.id]))) throw notFound("Ngày nghỉ không còn tồn tại");
    const h = holidayInput(body);
    if (await one(`SELECT 1 FROM holidays WHERE "holidayDate"=$1 AND id<>$2`, [h.date, params.id])) throw fail("Ngày nghỉ này đã tồn tại");
    await query(`UPDATE holidays SET "holidayDate"=$1, name=$2, "updatedAt"=${NOW} WHERE id=$3`, [h.date, h.name, params.id]);
    return ok("Đã lưu ngày nghỉ");
  }],

  ["DELETE", "/api/calendar/holidays/:id", ADMIN, async ({ params }) => {
    const h = await one(`SELECT "holidayDate" FROM holidays WHERE id=$1`, [params.id]);
    if (!h) throw notFound("Ngày nghỉ không còn tồn tại");
    if (h.holidayDate < todayVN()) throw fail("Không thể xóa ngày nghỉ đã qua");
    await query("DELETE FROM holidays WHERE id=$1", [params.id]);
    return ok("Đã xóa ngày nghỉ");
  }],

  ["GET", "/api/calendar/workweek", undefined, async () =>
    rows(`SELECT "dayOfWeek", "isWorking" FROM work_weeks ORDER BY "dayOfWeek"`)],

  ["PUT", "/api/calendar/workweek", ADMIN, async ({ body }) => {
    const items = Array.isArray(body) ? body : [];
    if (items.length === 0 || !items.some((i) => i && i.isWorking)) throw fail("Phải có ít nhất một ngày làm việc trong tuần");
    await tx(async (c) => {
      for (const i of items) {
        const d = intOrNull(i?.dayOfWeek);
        if (d === null || Number.isNaN(d)) continue;
        await c.query(`UPDATE work_weeks SET "isWorking"=$1, "updatedAt"=${NOW} WHERE "dayOfWeek"=$2`, [!!i.isWorking, d]);
      }
      const r = await c.query(`SELECT count(*) AS n FROM work_weeks WHERE "isWorking"`);
      if (Number(r.rows[0].n) === 0) throw fail("Phải có ít nhất một ngày làm việc trong tuần");
    });
    return ok("Đã cập nhật lịch làm việc");
  }],

  // Lịch nghỉ đã duyệt của một phòng ban trong tháng (không hiện lý do)
  ["GET", "/api/unit-calendar", undefined, async ({ q, user }) => {
    const today = todayVN();
    const y0 = intOrNull(q.year), m0 = intOrNull(q.month);
    const y = y0 !== null && !Number.isNaN(y0) ? y0 : +today.slice(0, 4);
    const m = m0 !== null && !Number.isNaN(m0) ? m0 : +today.slice(5, 7);
    if (m < 1 || m > 12 || y < 2000 || y > 2100) throw fail("Không tải được lịch, vui lòng thử lại");
    const dq = intOrNull(q.departmentId);
    let deptId = dq !== null && !Number.isNaN(dq) ? dq : (await one(`SELECT "departmentId" FROM employees WHERE id=$1`, [user.eid]))?.departmentId;

    const first = `${y}-${String(m).padStart(2, "0")}-01`;
    const last = addDays(addMonths(first, 1), -1);
    const reqs = await rows(
      `SELECT e."fullName" AS name, r."fromDate", r."toDate", r.session
       FROM leave_requests r JOIN employees e ON e.id=r."employeeId"
       WHERE r.status='APPROVED' AND e."departmentId"=$1 AND r."fromDate" <= $3 AND r."toDate" >= $2`,
      [deptId, first, last]
    );
    const working = (await rows(`SELECT "dayOfWeek" FROM work_weeks WHERE "isWorking"`)).map((w) => w.dayOfWeek);
    const holidays = await rows(`SELECT "holidayDate", name FROM holidays WHERE "holidayDate" >= $1 AND "holidayDate" <= $2 ORDER BY "holidayDate"`, [first, last]);
    const hset = new Set(holidays.map((h) => h.holidayDate));

    const days = [];
    for (let d = first; d <= last; d = addDays(d, 1)) {
      if (!working.includes(dow(d)) || hset.has(d)) continue;
      const people = reqs.filter((r) => r.fromDate <= d && r.toDate >= d).map((r) => ({ name: r.name, session: r.session }));
      if (people.length) days.push({ date: d, people });
    }
    return { year: y, month: m, departmentId: deptId, days, holidays };
  }],
];

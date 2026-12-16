import { rows } from "./db.js";
import { addDays, dow, todayVN } from "./util.js";

export const WORK_START = "08:00";
export const WORK_END = "17:00";
export const LATE_AFTER = "08:15"; // đi muộn nếu vào sau mốc này (cho phép trễ 15 phút)
export const FULL_HOURS = 8;       // từ 8 giờ trở lên tính 1 công
export const HALF_HOURS = 4;       // từ 4 giờ tính 0,5 công

const sec = (t) => {
  const m = /^(\d{2}):(\d{2})/.exec(t || "");
  return m ? +m[1] * 3600 + +m[2] * 60 : null;
};
export const monthOk = (m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m || "");
export function monthRange(m) {
  const [y, mo] = m.split("-").map(Number);
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return { from: `${m}-01`, to: `${m}-${String(last).padStart(2, "0")}` };
}
export const monthOf = (date) => String(date).slice(0, 7);

// Tính công từng ngày của một nhóm nhân viên trong một tháng
// Trả về Map(employeeId -> { days:[...], sum:{...} })
export async function buildMonth(empIds, month) {
  const { from, to } = monthRange(month);
  const today = todayVN();
  const upto = to < today ? to : today;
  const result = new Map();
  if (empIds.length === 0) return result;

  const working = (await rows(`SELECT "dayOfWeek" FROM work_weeks WHERE "isWorking"`)).map((w) => w.dayOfWeek);
  const hol = new Map((await rows(`SELECT "holidayDate", name FROM holidays WHERE "holidayDate" BETWEEN $1 AND $2`, [from, to])).map((h) => [h.holidayDate, h.name]));
  const emps = await rows(`SELECT id, "startDate" FROM employees WHERE id = ANY($1::int[])`, [empIds]);
  const att = await rows(
    `SELECT id, "employeeId", "workDate", "checkIn", "checkOut", hours, source, note, "editReason", "reviewedAt"
     FROM attendances WHERE "employeeId" = ANY($1::int[]) AND "workDate" BETWEEN $2 AND $3`, [empIds, from, to]);
  const leaves = await rows(
    `SELECT "employeeId", "fromDate", "toDate", session, days FROM leave_requests
     WHERE status='APPROVED' AND "employeeId" = ANY($1::int[]) AND "fromDate" <= $3 AND "toDate" >= $2`, [empIds, from, to]);

  const attMap = new Map(att.map((a) => [`${a.employeeId}|${a.workDate}`, a]));
  const leaveMap = new Map(); // `${emp}|${date}` -> 0.5 | 1
  for (const l of leaves) {
    for (let d = l.fromDate < from ? from : l.fromDate; d <= (l.toDate > to ? to : l.toDate); d = addDays(d, 1)) {
      if (!working.includes(dow(d)) || hol.has(d)) continue;
      const v = l.fromDate === l.toDate && l.session !== "FULL" ? 0.5 : 1;
      const k = `${l.employeeId}|${d}`;
      leaveMap.set(k, Math.min(1, (leaveMap.get(k) || 0) + v));
    }
  }

  const standard = (() => {
    let n = 0;
    for (let d = from; d <= to; d = addDays(d, 1)) if (working.includes(dow(d)) && !hol.has(d)) n += 1;
    return n;
  })();

  for (const e of emps) {
    const days = [];
    const sum = { standard, work: 0, leave: 0, absent: 0, late: 0, early: 0, noOut: 0, hours: 0, review: 0 };
    for (let d = from; d <= upto; d = addDays(d, 1)) {
      const a = attMap.get(`${e.id}|${d}`) || null;
      const isWork = working.includes(dow(d)) && !hol.has(d);
      const leave = leaveMap.get(`${e.id}|${d}`) || 0;
      const flags = [];
      let credit = 0;
      if (a) {
        const complete = a.checkIn && a.checkOut;
        if (a.checkIn && sec(a.checkIn) > sec(LATE_AFTER) + 59) flags.push("LATE");
        if (a.checkOut && sec(a.checkOut) < sec(WORK_END)) flags.push("EARLY");
        if (a.checkIn && !a.checkOut && d < today) flags.push("NO_OUT");
        if (complete) credit = a.hours >= FULL_HOURS ? 1 : a.hours >= HALF_HOURS ? 0.5 : 0;
        sum.hours += a.hours || 0;
      }
      // Ngày nghỉ có phép nửa ngày + làm nửa ngày vẫn có thể đủ công
      const total = Math.min(1, credit + leave);
      const absent = isWork && d >= e.startDate && d < today && !a && leave < 1;
      const reviewed = !!a?.reviewedAt;
      const needsReview = flags.length > 0 && !reviewed;
      if (isWork || a) sum.work += credit;
      sum.leave += leave;
      if (absent) sum.absent += 1;
      for (const f of flags) { if (f === "LATE") sum.late += 1; if (f === "EARLY") sum.early += 1; if (f === "NO_OUT") sum.noOut += 1; }
      if (needsReview) sum.review += 1;
      days.push({
        date: d, isWorkday: isWork, holiday: hol.get(d) || null, leave, credit, total, absent, flags, reviewed, needsReview,
        id: a?.id ?? null, checkIn: a?.checkIn ?? null, checkOut: a?.checkOut ?? null, hours: a?.hours ?? null,
        source: a?.source ?? null, note: a?.note ?? null, editReason: a?.editReason ?? null,
      });
    }
    sum.hours = Math.round(sum.hours * 10) / 10;
    result.set(e.id, { days, sum });
  }
  return result;
}

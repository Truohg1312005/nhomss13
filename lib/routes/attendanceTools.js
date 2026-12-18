import ExcelJS from "exceljs";
import { Readable } from "node:stream";
import { one, rows, query, tx, NOW } from "../db.js";
import { sheetFile } from "../xlsx.js";
import { QB, fail, forbidden, notFound, ok, str, intOrNull, isDate, like, todayVN, visibleSql, dmy } from "../util.js";
import { buildMonth, monthOk, monthRange, WORK_START, WORK_END, LATE_AFTER, FULL_HOURS, HALF_HOURS } from "../attendanceCalc.js";
import { assertUnlocked, isLocked } from "../attendanceLock.js";

const MA = ["MANAGER", "ADMIN"];
const ADMIN = ["ADMIN"];
const FLAG_TEXT = { LATE: "Đi muộn", EARLY: "Về sớm", NO_OUT: "Thiếu giờ ra" };

// Giờ và ngày hiện tại theo múi giờ Việt Nam, lấy từ máy chủ (nhân viên không tự nhập được)
async function nowVN() {
  return one(`SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS d, to_char(now() AT TIME ZONE 'Asia/Ho_Chi_Minh','HH24:MI:SS') AS t`);
}
const secOf = (t) => { const [h, m, s] = t.split(":").map(Number); return h * 3600 + m * 60 + (s || 0); };

async function scopedEmployees(user, q, includeSelf = true) {
  const qb = new QB();
  const where = [visibleSql(qb, user.role, user.eid, includeSelf, "e"), `e.status <> 'RESIGNED'`];
  const d = intOrNull(q.departmentId);
  if (d !== null && !Number.isNaN(d)) where.push(`e."departmentId" = ${qb.add(d)}`);
  const s = str(q.search);
  if (s) { const p = qb.add(like(s)); where.push(`(e."fullName" ILIKE ${p} OR e.code ILIKE ${p})`); }
  const { to } = monthRange(q.month);
  where.push(`e."startDate" <= ${qb.add(to)}`);
  return rows(
    `SELECT e.id, e.code, e."fullName", d.name AS "departmentName" FROM employees e JOIN departments d ON d.id=e."departmentId"
     WHERE ${where.join(" AND ")} ORDER BY d.name, e.code LIMIT 500`, qb.params);
}

async function summaryData(user, q) {
  if (!monthOk(q.month)) throw fail("Tháng không hợp lệ (định dạng yyyy-mm)");
  const emps = await scopedEmployees(user, q);
  const calc = await buildMonth(emps.map((e) => e.id), q.month);
  return emps.map((e) => ({ ...e, ...calc.get(e.id)?.sum }));
}

// ---- Nhập từ Excel/CSV ----
const norm = (v) => String(v ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9]/g, "");
const p2 = (n) => String(n).padStart(2, "0");
function cellVal(c) {
  if (c && typeof c === "object" && !(c instanceof Date)) {
    if ("result" in c) return c.result;
    if ("text" in c) return c.text;
    if ("richText" in c) return c.richText.map((r) => r.text).join("");
  }
  return c;
}
function toDateStr(v) {
  if (v instanceof Date) return `${v.getUTCFullYear()}-${p2(v.getUTCMonth() + 1)}-${p2(v.getUTCDate())}`;
  if (typeof v === "number") { const d = new Date(Math.round((v - 25569) * 86400000)); return toDateStr(d); }
  const s = String(v ?? "").trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return `${m[1]}-${p2(m[2])}-${p2(m[3])}`;
  m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/.exec(s);
  if (m) return `${m[3]}-${p2(m[2])}-${p2(m[1])}`;
  return null;
}
function toTimeStr(v) {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return `${p2(v.getUTCHours())}:${p2(v.getUTCMinutes())}:${p2(v.getUTCSeconds())}`;
  if (typeof v === "number") {
    const f = v - Math.floor(v); const t = Math.round(f * 86400);
    return `${p2(Math.floor(t / 3600) % 24)}:${p2(Math.floor((t % 3600) / 60))}:${p2(t % 60)}`;
  }
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(String(v).trim());
  if (!m || +m[1] > 23 || +m[2] > 59) return "INVALID";
  return `${p2(m[1])}:${m[2]}:${m[3] || "00"}`;
}

async function readSheet(fileName, b64) {
  if (typeof b64 !== "string" || !b64) throw fail("Vui lòng chọn tệp Excel hoặc CSV");
  const buf = Buffer.from(b64, "base64");
  if (buf.length > 3 * 1024 * 1024) throw fail("Tệp quá lớn (tối đa 3 MB)");
  const wb = new ExcelJS.Workbook();
  try {
    if (/\.csv$/i.test(fileName || "")) await wb.csv.read(Readable.from([buf]));
    else await wb.xlsx.load(buf);
  } catch { throw fail("Không đọc được tệp. Hãy dùng tệp .xlsx hoặc .csv theo mẫu"); }
  const ws = wb.worksheets[0];
  if (!ws) throw fail("Tệp không có dữ liệu");
  const data = [];
  ws.eachRow({ includeEmpty: false }, (row, n) => data.push({ n, v: row.values.slice(1).map(cellVal) }));
  return data;
}

async function parseImport(fileName, b64) {
  const data = await readSheet(fileName, b64);
  const H = {
    code: ["manv", "manhanvien", "ma", "code", "employeecode", "id"],
    date: ["ngay", "date", "ngaycong", "workdate"],
    in: ["giovao", "checkin", "vao", "in", "giovaoca"],
    out: ["giora", "checkout", "ra", "out", "giorara"],
    time: ["gio", "time", "thoigian", "giochamcong"],
  };
  const hi = data.findIndex((r) => r.v.some((x) => H.code.includes(norm(x))) && r.v.some((x) => H.date.includes(norm(x))));
  if (hi < 0) throw fail('Không tìm thấy dòng tiêu đề. Tệp cần có cột "Mã NV", "Ngày" và "Giờ vào"/"Giờ ra" (hoặc "Giờ")');
  const head = data[hi].v.map(norm);
  const col = (k) => head.findIndex((x) => H[k].includes(x));
  const c = { code: col("code"), date: col("date"), in: col("in"), out: col("out"), time: col("time") };
  if (c.in < 0 && c.out < 0 && c.time < 0) throw fail('Thiếu cột giờ: cần "Giờ vào" và "Giờ ra", hoặc một cột "Giờ"');

  const errors = [];
  const groups = new Map(); // `${code}|${date}` -> {code,date,times:[],ins:[],outs:[],row}
  let rowCount = 0;
  for (const r of data.slice(hi + 1)) {
    const code = str(String(r.v[c.code] ?? ""));
    if (!code && r.v.every((x) => x === null || x === undefined || x === "")) continue;
    rowCount += 1;
    const date = toDateStr(r.v[c.date]);
    if (!code) { errors.push({ row: r.n, message: "Thiếu mã nhân viên" }); continue; }
    if (!date || !isDate(date)) { errors.push({ row: r.n, message: "Ngày không hợp lệ" }); continue; }
    const tin = c.in >= 0 ? toTimeStr(r.v[c.in]) : null;
    const tout = c.out >= 0 ? toTimeStr(r.v[c.out]) : null;
    const tt = c.time >= 0 ? toTimeStr(r.v[c.time]) : null;
    if ([tin, tout, tt].includes("INVALID")) { errors.push({ row: r.n, message: "Giờ không hợp lệ (cần dạng 08:05)" }); continue; }
    if (!tin && !tout && !tt) { errors.push({ row: r.n, message: "Dòng không có giờ" }); continue; }
    const k = `${code.toUpperCase()}|${date}`;
    const g = groups.get(k) || { code: code.toUpperCase(), date, times: [], ins: [], outs: [], row: r.n };
    if (tin) g.ins.push(tin); if (tout) g.outs.push(tout); if (tt) g.times.push(tt);
    groups.set(k, g);
  }
  if (rowCount === 0) throw fail("Tệp không có dòng dữ liệu nào");
  if (groups.size > 3000) throw fail("Tệp có quá nhiều dòng (tối đa 3000 ngày công mỗi lần nhập)");

  const codes = [...new Set([...groups.values()].map((g) => g.code))];
  const emps = new Map((await rows(`SELECT id, upper(code) AS code, "startDate" FROM employees WHERE upper(code) = ANY($1::text[])`, [codes])).map((e) => [e.code, e]));
  const locks = new Set((await rows("SELECT month FROM attendance_locks")).map((l) => l.month));
  const today = todayVN();
  const good = [];
  for (const g of groups.values()) {
    const e = emps.get(g.code);
    if (!e) { errors.push({ row: g.row, message: `Không có nhân viên mã ${g.code}` }); continue; }
    if (g.date > today) { errors.push({ row: g.row, message: `Ngày ${dmy(g.date)} chưa tới` }); continue; }
    if (locks.has(g.date.slice(0, 7))) { errors.push({ row: g.row, message: `Công tháng ${g.date.slice(5, 7)}/${g.date.slice(0, 4)} đã chốt` }); continue; }
    const all = [...g.times, ...g.ins, ...g.outs].sort();
    let tin = g.ins.length ? g.ins.slice().sort()[0] : null;
    let tout = g.outs.length ? g.outs.slice().sort().at(-1) : null;
    if (!g.ins.length && !g.outs.length) { tin = all[0]; tout = all.length > 1 ? all.at(-1) : null; }
    if (tin && tout && secOf(tout) <= secOf(tin)) { errors.push({ row: g.row, message: "Giờ ra phải sau giờ vào" }); continue; }
    const hours = tin && tout ? Math.round(((secOf(tout) - secOf(tin)) / 3600) * 10) / 10 : 0;
    good.push({ eid: e.id, date: g.date, tin, tout, hours });
  }
  return { rowCount, good, errors: errors.sort((a, b) => a.row - b.row) };
}

export default [
  // ---------- Nhân viên tự chấm công ----------
  ["GET", "/api/attendance/today", undefined, async ({ user }) => {
    const n = await nowVN();
    const rec = await one(`SELECT "checkIn","checkOut",hours FROM attendances WHERE "employeeId"=$1 AND "workDate"=$2`, [user.eid, n.d]);
    return { date: n.d, time: n.t, record: rec, locked: await isLocked(n.d), rules: { start: WORK_START, end: WORK_END, lateAfter: LATE_AFTER, fullHours: FULL_HOURS, halfHours: HALF_HOURS } };
  }],

  ["POST", "/api/attendance/check-in", undefined, async ({ user, ip }) => {
    const n = await nowVN();
    const emp = await one(`SELECT status FROM employees WHERE id=$1`, [user.eid]);
    if (!emp || emp.status === "RESIGNED") throw forbidden("Hồ sơ của bạn không còn hoạt động");
    await assertUnlocked(n.d);
    const r = await one(
      `INSERT INTO attendances ("employeeId","workDate","checkIn",hours,source,"checkInIp") VALUES ($1,$2,$3,0,'WEB',$4)
       ON CONFLICT ("employeeId","workDate") DO UPDATE SET "checkIn"=EXCLUDED."checkIn","checkInIp"=EXCLUDED."checkInIp",source='WEB',"updatedAt"=${NOW}
       WHERE attendances."checkIn" IS NULL RETURNING id`,
      [user.eid, n.d, n.t, String(ip).slice(0, 60)]
    );
    if (!r) {
      const cur = await one(`SELECT "checkIn" FROM attendances WHERE "employeeId"=$1 AND "workDate"=$2`, [user.eid, n.d]);
      throw fail(`Bạn đã vào ca lúc ${String(cur.checkIn).slice(0, 5)} hôm nay`);
    }
    return { message: `Đã vào ca lúc ${n.t.slice(0, 5)}`, time: n.t, auditDetail: `Vào ca ${n.t.slice(0, 5)} ngày ${dmy(n.d)}` };
  }],

  ["POST", "/api/attendance/check-out", undefined, async ({ user, ip }) => {
    const n = await nowVN();
    await assertUnlocked(n.d);
    const cur = await one(`SELECT id, "checkIn", "checkOut" FROM attendances WHERE "employeeId"=$1 AND "workDate"=$2`, [user.eid, n.d]);
    if (!cur || !cur.checkIn) throw fail("Bạn chưa vào ca hôm nay nên không thể ra ca");
    if (cur.checkOut) throw fail(`Bạn đã ra ca lúc ${String(cur.checkOut).slice(0, 5)} hôm nay`);
    const diff = secOf(n.t) - secOf(cur.checkIn);
    if (diff < 60) throw fail("Bạn vừa vào ca, hãy ra ca sau ít nhất 1 phút");
    const hours = Math.round((diff / 3600) * 10) / 10;
    await query(`UPDATE attendances SET "checkOut"=$1, hours=$2, "checkOutIp"=$3, "updatedAt"=${NOW} WHERE id=$4`, [n.t, hours, String(ip).slice(0, 60), cur.id]);
    return { message: `Đã ra ca lúc ${n.t.slice(0, 5)} (${hours} giờ)`, time: n.t, hours, auditDetail: `Ra ca ${n.t.slice(0, 5)} ngày ${dmy(n.d)}` };
  }],

  // ---------- Chi tiết công theo tháng (bản thân hoặc nhân viên trong phạm vi quản lý) ----------
  ["GET", "/api/attendance/days", undefined, async ({ q, user }) => {
    const month = q.month;
    if (!monthOk(month)) throw fail("Tháng không hợp lệ (định dạng yyyy-mm)");
    const eid = q.employeeId ? intOrNull(q.employeeId) : user.eid;
    if (eid === null || Number.isNaN(eid)) throw fail("Nhân viên không hợp lệ");
    if (eid !== user.eid) {
      if (user.role === "EMPLOYEE") throw forbidden();
      const qb = new QB();
      const sql = visibleSql(qb, user.role, user.eid, true, "e");
      if (!(await one(`SELECT 1 FROM employees e WHERE e.id=${qb.add(eid)} AND ${sql}`, qb.params))) throw forbidden("Bạn không có quyền xem công của nhân viên này");
    }
    const emp = await one(`SELECT e.id, e.code, e."fullName", d.name AS "departmentName" FROM employees e JOIN departments d ON d.id=e."departmentId" WHERE e.id=$1`, [eid]);
    if (!emp) throw notFound("Không tìm thấy nhân viên");
    const calc = (await buildMonth([eid], month)).get(eid);
    return { employee: emp, month, locked: await isLocked(`${month}-01`), ...calc, days: calc.days.slice().reverse() };
  }],

  // ---------- Tổng hợp công tháng ----------
  // ---------- Điểm danh theo ngày: đúng giờ, đi muộn, vắng của nhân viên mình phụ trách ----------
  ["GET", "/api/attendance/daily", MA, async ({ q, user }) => {
    const date = q.date || todayVN();
    if (!isDate(date)) throw fail("Ngày không hợp lệ (định dạng yyyy-mm-dd)");
    if (date > todayVN()) throw fail("Chưa tới ngày này nên chưa có dữ liệu điểm danh");
    const month = date.slice(0, 7);
    const emps = await scopedEmployees(user, { ...q, month }, false); // không gồm chính người xem
    const calc = await buildMonth(emps.map((e) => e.id), month);
    const today = todayVN();
    const items = emps.map((e) => {
      const d = calc.get(e.id)?.days.find((x) => x.date === date);
      let status = "NONE"; let lateMin = 0;
      if (d) {
        if (d.checkIn && d.flags.includes("LATE")) { status = "LATE"; lateMin = Math.max(1, Math.round((secOf(`${d.checkIn.slice(0, 5)}:00`) - secOf(`${WORK_START}:00`)) / 60)); }
        else if (d.checkIn) status = "ON_TIME";
        else if (d.leave >= 1) status = "LEAVE";
        else if (d.absent) status = "ABSENT";
        else if (d.holiday || !d.isWorkday) status = "OFF";
        else if (date === today) status = "NOT_YET";
      }
      return { id: e.id, code: e.code, fullName: e.fullName, departmentName: e.departmentName, status, lateMin,
        checkIn: d?.checkIn ?? null, checkOut: d?.checkOut ?? null, leave: d?.leave ?? 0, early: !!d?.flags.includes("EARLY"), holiday: d?.holiday ?? null };
    });
    const count = (k) => items.filter((i) => i.status === k).length;
    return { date, today, items, summary: { total: items.length, onTime: count("ON_TIME"), late: count("LATE"), absent: count("ABSENT"), leave: count("LEAVE"), notYet: count("NOT_YET"), off: count("OFF") },
      rules: { start: WORK_START, lateAfter: LATE_AFTER } };
  }],

  ["GET", "/api/attendance/summary", MA, async ({ q, user }) => {
    const items = await summaryData(user, q);
    return { month: q.month, locked: await isLocked(`${q.month}-01`), items, standard: items[0]?.standard ?? 0 };
  }],

  ["GET", "/api/attendance/summary/export", MA, async ({ q, user }) => {
    const items = await summaryData(user, q);
    const [y, m] = q.month.split("-");
    const data = items.map((e, i) => [i + 1, e.code, e.fullName, e.departmentName, e.standard, e.work, e.leave, e.absent, e.late, e.early, e.noOut, e.hours]);
    return sheetFile(`Công ${m}-${y}`,
      ["STT", "Mã NV", "Họ tên", "Phòng ban", "Ngày công chuẩn", "Ngày công thực tế", "Nghỉ có phép", "Vắng", "Đi muộn", "Về sớm", "Thiếu giờ ra", "Tổng giờ"],
      data, `TongHopCong_${y}-${m}.xlsx`);
  }],

  // Xác nhận giờ công đã được xem xét (đi muộn, về sớm, thiếu giờ ra)
  ["POST", "/api/attendance/:id/confirm", MA, async ({ params, user }) => {
    const cur = await one(`SELECT id, "employeeId", "workDate" FROM attendances WHERE id=$1`, [params.id]);
    if (!cur) throw notFound("Bản ghi không còn tồn tại");
    if (user.role !== "ADMIN") {
      const qb = new QB();
      const sql = visibleSql(qb, user.role, user.eid, false, "e");
      if (!(await one(`SELECT 1 FROM employees e WHERE e.id=${qb.add(cur.employeeId)} AND ${sql}`, qb.params))) throw forbidden("Bạn không có quyền xác nhận công của nhân viên này");
    }
    await assertUnlocked(cur.workDate);
    await query(`UPDATE attendances SET "reviewedBy"=$1, "reviewedAt"=${NOW} WHERE id=$2`, [user.aid, cur.id]);
    return ok("Đã xác nhận giờ công");
  }],

  ["POST", "/api/attendance/confirm-month", MA, async ({ body, user }) => {
    const month = body.month;
    if (!monthOk(month)) throw fail("Tháng không hợp lệ");
    await assertUnlocked(`${month}-01`);
    const eid = intOrNull(body.employeeId);
    if (eid === null || Number.isNaN(eid)) throw fail("Vui lòng chọn nhân viên");
    if (user.role !== "ADMIN") {
      const qb = new QB();
      const sql = visibleSql(qb, user.role, user.eid, false, "e");
      if (!(await one(`SELECT 1 FROM employees e WHERE e.id=${qb.add(eid)} AND ${sql}`, qb.params))) throw forbidden("Bạn không có quyền xác nhận công của nhân viên này");
    }
    const { from, to } = monthRange(month);
    const r = await query(
      `UPDATE attendances SET "reviewedBy"=$1, "reviewedAt"=${NOW} WHERE "employeeId"=$2 AND "workDate" BETWEEN $3 AND $4 AND "reviewedAt" IS NULL`,
      [user.aid, eid, from, to]);
    return { message: `Đã xác nhận ${r.rowCount} ngày công`, auditDetail: `Xác nhận ${r.rowCount} ngày công tháng ${month.slice(5)}/${month.slice(0, 4)} của nhân viên #${eid}` };
  }],

  // ---------- Chốt công ----------
  ["POST", "/api/attendance/lock", ADMIN, async ({ body, user }) => {
    const month = body.month;
    if (!monthOk(month)) throw fail("Tháng không hợp lệ");
    const { to } = monthRange(month);
    if (to >= todayVN()) throw fail("Chỉ chốt được công của tháng đã kết thúc");
    if (await isLocked(`${month}-01`)) throw fail("Tháng này đã được chốt");
    await query(`INSERT INTO attendance_locks (month, "lockedBy") VALUES ($1,$2)`, [month, user.aid]);
    return { message: `Đã chốt công tháng ${month.slice(5)}/${month.slice(0, 4)}`, auditDetail: `Chốt công tháng ${month.slice(5)}/${month.slice(0, 4)}` };
  }],

  ["POST", "/api/attendance/unlock", ADMIN, async ({ body }) => {
    const month = body.month;
    if (!monthOk(month)) throw fail("Tháng không hợp lệ");
    const r = await query(`DELETE FROM attendance_locks WHERE month=$1`, [month]);
    if (!r.rowCount) throw fail("Tháng này chưa được chốt");
    return { message: `Đã mở khóa công tháng ${month.slice(5)}/${month.slice(0, 4)}`, auditDetail: `Mở khóa công tháng ${month.slice(5)}/${month.slice(0, 4)}` };
  }],

  // ---------- Nhập từ máy chấm công ----------
  ["GET", "/api/attendance/import-template", ADMIN, async () =>
    sheetFile("Chấm công", ["Mã NV", "Ngày", "Giờ vào", "Giờ ra"],
      [["NV001", "2026-12-14", "08:02", "17:10"], ["NV002", "2026-12-14", "08:20", "17:00"]], "MauNhapChamCong.xlsx")],

  ["POST", "/api/attendance/import", ADMIN, async ({ body, user }) => {
    const { rowCount, good, errors } = await parseImport(str(body.fileName), body.data);
    const dry = body.dryRun !== false;
    let created = 0, updated = 0;
    if (!dry && good.length) {
      await tx(async (c) => {
        const ex = new Set((await c.query(`SELECT "employeeId"||'|'||"workDate" AS k FROM attendances WHERE ("employeeId","workDate") IN (SELECT * FROM unnest($1::int[], $2::date[]))`,
          [good.map((g) => g.eid), good.map((g) => g.date)])).rows.map((r) => r.k));
        for (const g of good) ex.has(`${g.eid}|${g.date}`) ? updated++ : created++;
        await c.query(
          `INSERT INTO attendances ("employeeId","workDate","checkIn","checkOut",hours,source,"editReason","editedBy","editedAt")
           SELECT a, b, c, d, e, 'IMPORT', 'Nhập từ máy chấm công', $6::int, ${NOW}
           FROM unnest($1::int[], $2::date[], $3::time[], $4::time[], $5::numeric[]) AS t(a,b,c,d,e)
           ON CONFLICT ("employeeId","workDate") DO UPDATE SET "checkIn"=EXCLUDED."checkIn","checkOut"=EXCLUDED."checkOut",hours=EXCLUDED.hours,
             source='IMPORT',"editReason"='Nhập từ máy chấm công',"editedBy"=$6::int,"editedAt"=${NOW},"updatedAt"=${NOW},"reviewedBy"=NULL,"reviewedAt"=NULL`,
          [good.map((g) => g.eid), good.map((g) => g.date), good.map((g) => g.tin), good.map((g) => g.tout), good.map((g) => g.hours), user.aid]);
      });
    }
    const out = { dryRun: dry, rows: rowCount, valid: good.length, created, updated, errorCount: errors.length, errors: errors.slice(0, 50) };
    if (!dry) {
      out.message = `Đã nhập ${good.length} ngày công (${created} mới, ${updated} cập nhật)${errors.length ? `, bỏ qua ${errors.length} dòng lỗi` : ""}`;
      out.auditDetail = `Tệp ${str(body.fileName)}: ${good.length} ngày công, ${errors.length} lỗi`;
    }
    return out;
  }],
];

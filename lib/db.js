// Kết nối PostgreSQL (Neon, Supabase, Vercel Postgres... đều dùng được qua DATABASE_URL)
import pg from "pg";
import schemaSql from "./schema.js";

// Giữ ngày/giờ dưới dạng chuỗi giống API ASP.NET (không bị lệch múi giờ)
pg.types.setTypeParser(1082, (v) => v); // date  -> "2026-12-15"
pg.types.setTypeParser(1114, (v) => v.replace(" ", "T")); // timestamp -> "2026-12-15T08:00:00"
pg.types.setTypeParser(1700, (v) => parseFloat(v)); // numeric -> number
pg.types.setTypeParser(20, (v) => parseInt(v, 10)); // bigint (count)

export const NOW = "(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')";

let pool;
export function getPool() {
  if (!pool) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) throw new Error("Chưa cấu hình biến môi trường DATABASE_URL");
    const local = /localhost|127\.0\.0\.1/.test(url);
    pool = new pg.Pool({
      connectionString: url,
      max: 3,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 15000, // Neon miễn phí cần vài giây để "thức dậy" sau khi nghỉ
      ssl: local ? false : { rejectUnauthorized: false },
    });
  }
  return pool;
}

export async function query(text, params = []) {
  return getPool().query(text, params);
}
export async function rows(text, params = []) {
  return (await query(text, params)).rows;
}
export async function one(text, params = []) {
  return (await query(text, params)).rows[0] || null;
}

// Giao dịch: fn nhận một client có .query()
export async function tx(fn) {
  const c = await getPool().connect();
  try {
    await c.query("BEGIN");
    const result = await fn(c);
    await c.query("COMMIT");
    return result;
  } catch (e) {
    try {
      await c.query("ROLLBACK");
    } catch {}
    throw e;
  } finally {
    c.release();
  }
}

// Tạo bảng và nạp dữ liệu mẫu ở lần chạy đầu tiên
let ready;
export function ensureReady() {
  if (!ready) {
    ready = (async () => {
      const t = await one("SELECT to_regclass('public.accounts') AS t, to_regclass('public.audit_logs') AS a, to_regclass('public.overtime_requests') AS o, to_regclass('public.attendance_locks') AS l");
      if (!t.t || !t.a || !t.o || !t.l) {
        await query(schemaSql);
      }
      const e = t.t ? await one("SELECT EXISTS(SELECT 1 FROM employees) AS has") : { has: false };
      if (!e.has) {
        const { seed } = await import("./seed.js");
        await seed();
      }
    })().catch((err) => {
      ready = undefined;
      throw err;
    });
  }
  return ready;
}

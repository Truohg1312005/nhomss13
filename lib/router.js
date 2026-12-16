import { ensureReady } from "./db.js";
import { HttpError, verifyToken } from "./util.js";
import auth from "./routes/auth.js";
import accounts from "./routes/accounts.js";
import catalog from "./routes/catalog.js";
import employees from "./routes/employees.js";
import leaveTypes from "./routes/leaveTypes.js";
import calendar from "./routes/calendar.js";
import attendance from "./routes/attendance.js";
import notifications from "./routes/notifications.js";
import reports from "./routes/reports.js";
import leaveRequests from "./routes/leaveRequests.js";
import dashboard from "./routes/dashboard.js";
import auditRoutes from "./routes/audit.js";
import overtime from "./routes/overtime.js";
import attendanceTools from "./routes/attendanceTools.js";
import { auditRequest } from "./audit.js";
import { query } from "./db.js";

const ALL = [auth, accounts, catalog, employees, leaveTypes, calendar, attendance, notifications, reports, leaveRequests, dashboard, auditRoutes, overtime, attendanceTools,
  [["GET", "/api/health", "public", async () => ({ ok: true, db: (await query("SELECT 1")).rowCount === 1 })]]].flat();

const routes = ALL.map(([method, pattern, roles, fn]) => {
  const names = [];
  const rx = new RegExp(
    "^" +
      pattern.replace(/:(\w+)/g, (_, n) => {
        names.push(n);
        return "(\\d+)";
      }) +
      "/?$"
  );
  return { method, pattern, rx, names, roles, fn };
});

function send(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(data));
}

export async function handle(req, res) {
  try {
    const url = new URL(req.url, "http://localhost");
    const path = url.pathname.replace(/\/+$/, "") || "/";
    if (req.method === "OPTIONS") {
      res.statusCode = 204;
      return res.end();
    }

    let route = null;
    let params = {};
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = r.rx.exec(path);
      if (m) {
        route = r;
        r.names.forEach((n, i) => (params[n] = parseInt(m[i + 1], 10)));
        break;
      }
    }
    if (!route) return send(res, 404, { message: "Không tìm thấy đường dẫn" });

    await ensureReady();

    let user = null;
    if (route.roles !== "public") {
      const h = req.headers.authorization || "";
      const p = h.startsWith("Bearer ") ? verifyToken(h.slice(7)) : null;
      if (!p || !p.aid || !p.role) return send(res, 401, { message: "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại" });
      user = { aid: Number(p.aid), eid: Number(p.eid), role: p.role, mcp: p.mcp === "1", name: p.name };
      // Mật khẩu tạm: chỉ được gọi /api/auth/* cho đến khi đổi mật khẩu
      if (user.mcp && !path.startsWith("/api/auth")) {
        return send(res, 403, { message: "Bạn phải đổi mật khẩu trước khi sử dụng chức năng này" });
      }
      if (Array.isArray(route.roles) && !route.roles.includes(user.role)) {
        return send(res, 403, { message: "Bạn không có quyền thực hiện chức năng này" });
      }
    }

    let body = req.body;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch {
        body = {};
      }
    }
    const query = Object.fromEntries(url.searchParams.entries());
    const fwd = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    const ip = fwd || req.socket?.remoteAddress || "unknown";
    const host = req.headers["x-forwarded-host"] || req.headers.host || "localhost";
    const proto = req.headers["x-forwarded-proto"] || (String(host).startsWith("localhost") ? "http" : "https");
    const origin = process.env.APP_URL || `${proto}://${host}`;
    const ctx = { q: query, body: body && typeof body === "object" ? body : {}, params, user, ip, origin };
    const out = await route.fn(ctx);
    if (route.method !== "GET" && user) await auditRequest(route, ctx, out);

    if (out && out.__raw) {
      res.statusCode = out.__raw.status || 200;
      for (const [k, v] of Object.entries(out.__raw.headers || {})) res.setHeader(k, v);
      return res.end(out.__raw.body);
    }
    return send(res, 200, out ?? {});
  } catch (e) {
    if (e instanceof HttpError) return send(res, e.status, { message: e.message });
    console.error(e);
    return send(res, 500, { message: "Lỗi máy chủ, vui lòng thử lại sau" });
  }
}

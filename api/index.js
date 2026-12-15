import { handle } from "../lib/router.js";

// Vercel chuyển mọi /api/... về hàm này (xem vercel.json), đường dẫn gốc nằm trong ?path=
export default async function handler(req, res) {
  const u = new URL(req.url, "http://localhost");
  const p = u.searchParams.get("path");
  if (p !== null || u.pathname === "/api/index") {
    u.searchParams.delete("path");
    const qs = u.searchParams.toString();
    req.url = "/api/" + (p || "") + (qs ? "?" + qs : "");
  }
  return handle(req, res);
}

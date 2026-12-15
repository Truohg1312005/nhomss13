// Tạo bảng + nạp dữ liệu mẫu thủ công (không bắt buộc, vì API tự làm ở lần gọi đầu tiên)
import { readFileSync, existsSync } from "node:fs";
if (existsSync(".env")) {
  for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const { ensureReady, getPool } = await import("../lib/db.js");
await ensureReady();
console.log("Đã tạo bảng và nạp dữ liệu mẫu.");
await getPool().end();

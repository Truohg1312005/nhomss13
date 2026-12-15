// Chạy API cục bộ ở cổng 3000 (giống Vercel). Dùng: npm run dev
import http from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { handle } from "./lib/router.js";

if (existsSync(".env")) {
  for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
http
  .createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      try {
        req.body = raw ? JSON.parse(raw) : {};
      } catch {
        req.body = {};
      }
      handle(req, res);
    });
  })
  .listen(3000, () => console.log("API chạy tại http://localhost:3000"));

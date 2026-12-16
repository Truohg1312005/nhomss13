import { one } from "./db.js";
import { fail } from "./util.js";

// Công đã chốt thì không thêm, sửa, nhập hay chấm công cho tháng đó nữa
export async function isLocked(date) {
  return !!(await one("SELECT 1 FROM attendance_locks WHERE month=$1", [String(date).slice(0, 7)]));
}
export async function assertUnlocked(date) {
  if (await isLocked(date)) {
    const m = String(date).slice(0, 7);
    throw fail(`Công tháng ${m.slice(5)}/${m.slice(0, 4)} đã được chốt, không thể thay đổi. Hãy nhờ Quản trị mở khóa nếu cần sửa`);
  }
}

import { query, NOW } from "./db.js";

// Nhãn tiếng Việt cho từng thao tác ghi dữ liệu: "PHƯƠNG THỨC đường-dẫn" -> [hành động, đối tượng]
const LABELS = {
  "POST /api/auth/change-password": ["Đổi mật khẩu", "Tài khoản"],
  "POST /api/accounts": ["Tạo tài khoản", "Tài khoản"],
  "PUT /api/accounts/:id": ["Sửa tài khoản", "Tài khoản"],
  "POST /api/accounts/:id/lock": ["Khóa tài khoản", "Tài khoản"],
  "POST /api/accounts/:id/unlock": ["Mở khóa tài khoản", "Tài khoản"],
  "POST /api/accounts/:id/reset-2fa": ["Tắt xác thực 2 lớp cho tài khoản", "Tài khoản"],
  "POST /api/accounts/:id/reset-password": ["Cấp lại mật khẩu tạm", "Tài khoản"],
  "POST /api/departments": ["Thêm phòng ban", "Phòng ban"],
  "PUT /api/departments/:id": ["Sửa phòng ban", "Phòng ban"],
  "DELETE /api/departments/:id": ["Xóa phòng ban", "Phòng ban"],
  "POST /api/positions": ["Thêm chức vụ", "Chức vụ"],
  "PUT /api/positions/:id": ["Sửa chức vụ", "Chức vụ"],
  "DELETE /api/positions/:id": ["Xóa chức vụ", "Chức vụ"],
  "POST /api/employees": ["Thêm hồ sơ nhân viên", "Nhân viên"],
  "PUT /api/employees/:id": ["Sửa hồ sơ nhân viên", "Nhân viên"],
  "POST /api/leave-types": ["Thêm loại nghỉ", "Loại nghỉ"],
  "PUT /api/leave-types/:id": ["Sửa loại nghỉ", "Loại nghỉ"],
  "DELETE /api/leave-types/:id": ["Xóa loại nghỉ", "Loại nghỉ"],
  "POST /api/balances/:id/adjust": ["Điều chỉnh số phép", "Số phép"],
  "POST /api/approval-rules": ["Thêm quy tắc phê duyệt", "Quy tắc duyệt"],
  "PUT /api/approval-rules/:id": ["Sửa quy tắc phê duyệt", "Quy tắc duyệt"],
  "DELETE /api/approval-rules/:id": ["Xóa quy tắc phê duyệt", "Quy tắc duyệt"],
  "POST /api/attendance": ["Thêm giờ công", "Chấm công"],
  "PUT /api/attendance/:id": ["Sửa giờ công", "Chấm công"],
  "POST /api/calendar/holidays": ["Thêm ngày lễ", "Ngày lễ"],
  "PUT /api/calendar/holidays/:id": ["Sửa ngày lễ", "Ngày lễ"],
  "DELETE /api/calendar/holidays/:id": ["Xóa ngày lễ", "Ngày lễ"],
  "PUT /api/calendar/workweek": ["Cập nhật lịch làm việc", "Lịch làm việc"],
  "POST /api/attendance/check-in": ["Vào ca", "Chấm công"],
  "POST /api/attendance/check-out": ["Ra ca", "Chấm công"],
  "POST /api/attendance/:id/confirm": ["Xác nhận giờ công", "Chấm công"],
  "POST /api/attendance/confirm-month": ["Xác nhận giờ công cả tháng", "Chấm công"],
  "POST /api/attendance/import": ["Nhập chấm công từ Excel", "Chấm công"],
  "POST /api/attendance/lock": ["Chốt công tháng", "Chấm công"],
  "POST /api/attendance/unlock": ["Mở khóa công tháng", "Chấm công"],
  "POST /api/overtime": ["Đăng ký làm thêm giờ", "Làm thêm giờ"],
  "POST /api/overtime/:id/approve": ["Duyệt làm thêm giờ (cộng nghỉ bù)", "Làm thêm giờ"],
  "POST /api/overtime/:id/reject": ["Từ chối làm thêm giờ", "Làm thêm giờ"],
  "POST /api/overtime/:id/cancel": ["Hủy đăng ký làm thêm giờ", "Làm thêm giờ"],
  "POST /api/leave-requests": ["Gửi đơn nghỉ", "Đơn nghỉ"],
  "POST /api/leave-requests/:id/approve": ["Duyệt đơn nghỉ", "Đơn nghỉ"],
  "POST /api/leave-requests/:id/reject": ["Từ chối đơn nghỉ", "Đơn nghỉ"],
  "POST /api/leave-requests/:id/cancel": ["Hủy đơn nghỉ", "Đơn nghỉ"],
};

// Các trường của yêu cầu được ghi lại (không bao giờ ghi mật khẩu)
const FIELDS = {
  code: "Mã", fullName: "Họ tên", name: "Tên", username: "Tên đăng nhập", role: "Vai trò", status: "Trạng thái",
  holidayDate: "Ngày", workDate: "Ngày công", fromDate: "Từ", toDate: "Đến", daysPerYear: "Ngày/năm",
  month: "Tháng", fileName: "Tệp", fromDays: "Từ số ngày", toDays: "Đến số ngày", levels: "Số cấp", newTotal: "Số phép mới", reason: "Lý do", note: "Ghi chú",
};

export function auditLabel(method, pattern) {
  return LABELS[`${method} ${pattern}`] || null;
}

function summarize(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return "";
  const parts = [];
  for (const [k, label] of Object.entries(FIELDS)) {
    const v = body[k];
    if (v !== undefined && v !== null && v !== "" && typeof v !== "object") parts.push(`${label}: ${v}`);
  }
  return parts.join("; ");
}

export async function logAudit({ user, actorId, actorName, actorRole, action, entity, entityId, detail }) {
  try {
    await query(
      `INSERT INTO audit_logs ("actorId","actorName","actorRole",action,entity,"entityId",detail,"createdAt") VALUES ($1,$2,$3,$4,$5,$6,$7,${NOW})`,
      [actorId ?? user?.eid ?? null, actorName ?? user?.name ?? null, actorRole ?? user?.role ?? null, action, entity ?? null,
        entityId ?? null, detail ? String(detail).slice(0, 500) : null]
    );
  } catch (e) {
    console.error("audit:", e.message); // ghi nhật ký lỗi không được làm hỏng thao tác chính
  }
}

// Gọi sau khi một thao tác ghi dữ liệu thành công
export async function auditRequest(route, { user, params, body }, out) {
  const label = auditLabel(route.method, route.pattern);
  if (!label || !user) return;
  const [action, entity] = label;
  const entityId = params.id ?? out?.id ?? null;
  let detail = summarize(body);
  if (entity === "Đơn nghỉ" && entityId) {
    try {
      const r = (await query(`SELECT r.code, e."fullName" FROM leave_requests r JOIN employees e ON e.id=r."employeeId" WHERE r.id=$1`, [entityId])).rows[0];
      if (r) detail = `Đơn ${r.code} của ${r.fullName}` + (detail ? `; ${detail}` : "");
    } catch { /* bỏ qua */ }
  } else if (entity === "Làm thêm giờ" && entityId) {
    try {
      const r = (await query(`SELECT o.code, o.hours, o."workDate", e."fullName" FROM overtime_requests o JOIN employees e ON e.id=o."employeeId" WHERE o.id=$1`, [entityId])).rows[0];
      if (r) detail = `Đăng ký ${r.code} của ${r.fullName} (${r.workDate}, ${r.hours} giờ)` + (detail ? `; ${detail}` : "");
    } catch { /* bỏ qua */ }
  } else if (!detail && entityId) detail = `Mã bản ghi: ${entityId}`;
  if (out?.auditDetail) detail = out.auditDetail;
  await logAudit({ user, action, entity, entityId, detail });
}

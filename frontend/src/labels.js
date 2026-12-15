// Nhãn tiếng Việt cho các giá trị trạng thái, vai trò (khớp file 09)
export const EMP_STATUS = {
  PROBATION: { text: "Thử việc", color: "gold" },
  OFFICIAL: { text: "Chính thức", color: "green" },
  ON_LEAVE: { text: "Tạm nghỉ", color: "blue" },
  RESIGNED: { text: "Đã nghỉ việc", color: "default" },
};
export const EMP_STATUS_OPTIONS = Object.entries(EMP_STATUS).map(([value, v]) => ({ value, label: v.text }));

export const ACC_STATUS = {
  ACTIVE: { text: "Hoạt động", color: "green" },
  LOCKED: { text: "Bị khóa", color: "red" },
};
export const ACC_STATUS_OPTIONS = Object.entries(ACC_STATUS).map(([value, v]) => ({ value, label: v.text }));

export const ROLE_OPTIONS = [
  { value: "EMPLOYEE", label: "Nhân viên" },
  { value: "MANAGER", label: "Quản lý" },
  { value: "ADMIN", label: "Quản trị" },
];

export const GENDER_OPTIONS = ["Nam", "Nữ", "Khác"].map((v) => ({ value: v, label: v }));

export const DAY_NAMES = { 1: "Thứ 2", 2: "Thứ 3", 3: "Thứ 4", 4: "Thứ 5", 5: "Thứ 6", 6: "Thứ 7", 7: "Chủ nhật" };

// ----- Đơn nghỉ và phê duyệt -----
export const REQ_STATUS = {
  PENDING_L1: { text: "Chờ duyệt cấp 1", color: "gold" },
  PENDING_L2: { text: "Chờ duyệt cấp 2", color: "orange" },
  APPROVED: { text: "Đã duyệt", color: "green" },
  REJECTED: { text: "Từ chối", color: "red" },
  CANCELED: { text: "Đã hủy", color: "default" },
};
export const REQ_STATUS_OPTIONS = Object.entries(REQ_STATUS).map(([value, v]) => ({ value, label: v.text }));

export const ACTION_LABEL = { SUBMIT: "Gửi đơn", APPROVE: "Duyệt", REJECT: "Từ chối", CANCEL: "Hủy đơn" };
export const APPROVER_ROLE = { DIRECT_MANAGER: "Quản lý trực tiếp", ADMIN: "Quản trị" };
export const APPROVER_OPTIONS = Object.entries(APPROVER_ROLE).map(([value, label]) => ({ value, label }));
export const SESSION_LABEL = { FULL: "Cả ngày", MORNING: "Sáng", AFTERNOON: "Chiều" };

// Hiển thị khoảng ngày nghỉ: 05/12/2026 hoặc 05/12/2026 – 07/12/2026
export function formatRange(from, to, session) {
  const f = (d) => d.split("-").reverse().join("/");
  const range = from === to ? f(from) : `${f(from)} – ${f(to)}`;
  return session && session !== "FULL" ? `${range} (${SESSION_LABEL[session]})` : range;
}

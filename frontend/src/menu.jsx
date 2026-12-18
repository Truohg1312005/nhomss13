import {
  HomeOutlined, FormOutlined, FileTextOutlined, UserOutlined, CalendarOutlined,
  BellOutlined, LockOutlined, CheckSquareOutlined, BarChartOutlined, TeamOutlined,
  IdcardOutlined, ApartmentOutlined, ProfileOutlined, GiftOutlined, SettingOutlined,
  ClockCircleOutlined, UnorderedListOutlined, HistoryOutlined, SafetyOutlined, FieldTimeOutlined, ScheduleOutlined, TableOutlined, CheckCircleOutlined,
} from "@ant-design/icons";

const ALL = ["EMPLOYEE", "MANAGER", "ADMIN"];
const MGR = ["MANAGER", "ADMIN"];
const ADM = ["ADMIN"];

// Menu theo vai trò: Nhân viên 7 mục, Quản lý 10 mục, Quản trị 16 mục (file 08, màn hình 2.3)
export const MENU = [
  { path: "/", label: "Trang chủ", icon: <HomeOutlined />, roles: ALL },
  { path: "/tao-don", label: "Tạo đơn nghỉ", icon: <FormOutlined />, roles: ALL },
  { path: "/don-cua-toi", label: "Đơn của tôi", icon: <FileTextOutlined />, roles: ALL },
  { path: "/ho-so-ca-nhan", label: "Hồ sơ cá nhân", icon: <UserOutlined />, roles: ALL },
  { path: "/lich-nghi", label: "Lịch nghỉ đơn vị", icon: <CalendarOutlined />, roles: ALL },
  { path: "/thong-bao", label: "Thông báo", icon: <BellOutlined />, roles: ALL },
  { path: "/doi-mat-khau", label: "Đổi mật khẩu", icon: <LockOutlined />, roles: ALL },
  { path: "/cham-cong-cua-toi", label: "Chấm công của tôi", icon: <ScheduleOutlined />, roles: ALL },
  { path: "/lam-them", label: "Làm thêm giờ", icon: <FieldTimeOutlined />, roles: ALL },
  { path: "/bao-mat", label: "Bảo mật tài khoản", icon: <SafetyOutlined />, roles: ALL },
  { path: "/don-cho-duyet", label: "Đơn chờ duyệt", icon: <CheckSquareOutlined />, roles: MGR },
  { path: "/diem-danh", label: "Điểm danh nhân viên", icon: <CheckCircleOutlined />, roles: MGR },
  { path: "/tong-hop-cong", label: "Tổng hợp công tháng", icon: <TableOutlined />, roles: MGR },
  { path: "/duyet-lam-them", label: "Duyệt làm thêm giờ", icon: <CheckSquareOutlined />, roles: MGR },
  { path: "/tat-ca-don", label: "Tất cả đơn nghỉ", icon: <UnorderedListOutlined />, roles: MGR },
  { path: "/bao-cao", label: "Báo cáo", icon: <BarChartOutlined />, roles: MGR },
  { path: "/nhan-vien", label: "Danh sách nhân viên", icon: <TeamOutlined />, roles: MGR },
  { path: "/tai-khoan", label: "Tài khoản", icon: <IdcardOutlined />, roles: ADM },
  { path: "/phong-ban", label: "Phòng ban, chức vụ", icon: <ApartmentOutlined />, roles: ADM },
  { path: "/loai-nghi", label: "Loại nghỉ, số phép", icon: <ProfileOutlined />, roles: ADM },
  { path: "/ngay-le", label: "Ngày lễ, lịch làm việc", icon: <GiftOutlined />, roles: ADM },
  { path: "/cau-hinh-duyet", label: "Cấu hình phê duyệt", icon: <SettingOutlined />, roles: ADM },
  { path: "/nhat-ky", label: "Nhật ký hoạt động", icon: <HistoryOutlined />, roles: ADM },
  { path: "/cham-cong", label: "Quản lý chấm công", icon: <ClockCircleOutlined />, roles: ADM },
];

export const ROLE_LABEL = { EMPLOYEE: "Nhân viên", MANAGER: "Quản lý", ADMIN: "Quản trị" };

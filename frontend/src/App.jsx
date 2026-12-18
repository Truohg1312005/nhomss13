import { lazy, Suspense } from "react";
import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { Result, Spin } from "antd";
import { useAuth } from "./auth.jsx";
import { MENU } from "./menu.jsx";
import MainLayout from "./components/MainLayout.jsx";
import Login from "./pages/Login.jsx";
import Home from "./pages/Home.jsx";
const ChangePassword = lazy(() => import("./pages/ChangePassword.jsx"));
import Placeholder from "./pages/Placeholder.jsx";
const Catalog = lazy(() => import("./pages/Catalog.jsx"));
const Employees = lazy(() => import("./pages/Employees.jsx"));
const Accounts = lazy(() => import("./pages/Accounts.jsx"));
const LeaveTypes = lazy(() => import("./pages/LeaveTypes.jsx"));
const Holidays = lazy(() => import("./pages/Holidays.jsx"));
const Profile = lazy(() => import("./pages/Profile.jsx"));
const CreateLeave = lazy(() => import("./pages/CreateLeave.jsx"));
const MyRequests = lazy(() => import("./pages/MyRequests.jsx"));
const Pending = lazy(() => import("./pages/Pending.jsx"));
const ApprovalConfig = lazy(() => import("./pages/ApprovalConfig.jsx"));
const Notifications = lazy(() => import("./pages/Notifications.jsx"));
const RequestDetail = lazy(() => import("./pages/RequestDetail.jsx"));
const Attendance = lazy(() => import("./pages/Attendance.jsx"));
const UnitCalendar = lazy(() => import("./pages/UnitCalendar.jsx"));
const Reports = lazy(() => import("./pages/Reports.jsx"));
const AllRequests = lazy(() => import("./pages/AllRequests.jsx"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword.jsx"));
const ResetPassword = lazy(() => import("./pages/ResetPassword.jsx"));
const Security = lazy(() => import("./pages/Security.jsx"));
const Overtime = lazy(() => import("./pages/Overtime.jsx"));
const OvertimeApprove = lazy(() => import("./pages/OvertimeApprove.jsx"));
const MyAttendance = lazy(() => import("./pages/MyAttendance.jsx"));
const AttendanceSummary = lazy(() => import("./pages/AttendanceSummary.jsx"));
const DailyAttendance = lazy(() => import("./pages/DailyAttendance.jsx"));
const AuditLog = lazy(() => import("./pages/AuditLog.jsx"));

// Màn hình đã làm xong; đường dẫn nào chưa có ở đây sẽ hiện trang "đang xây dựng"
const PAGES = {
  "/phong-ban": Catalog,
  "/nhan-vien": Employees,
  "/tai-khoan": Accounts,
  "/loai-nghi": LeaveTypes,
  "/ngay-le": Holidays,
  "/ho-so-ca-nhan": Profile,
  "/tao-don": CreateLeave,
  "/don-cua-toi": MyRequests,
  "/don-cho-duyet": Pending,
  "/cau-hinh-duyet": ApprovalConfig,
  "/thong-bao": Notifications,
  "/cham-cong": Attendance,
  "/lich-nghi": UnitCalendar,
  "/bao-cao": Reports,
  "/tat-ca-don": AllRequests,
  "/nhat-ky": AuditLog,
  "/bao-mat": Security,
  "/cham-cong-cua-toi": MyAttendance,
  "/tong-hop-cong": AttendanceSummary,
  "/diem-danh": DailyAttendance,
  "/lam-them": Overtime,
  "/duyet-lam-them": OvertimeApprove,
};

// Chưa đăng nhập thì về /login; đang dùng mật khẩu tạm thì buộc sang màn hình đổi mật khẩu
function RequireAuth() {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace />;
  if (user.mustChangePassword && location.pathname !== "/doi-mat-khau") {
    return <Navigate to="/doi-mat-khau" replace />;
  }
  return <Outlet />;
}

// Chặn truy cập chức năng không đúng vai trò
function RoleGuard({ roles, children }) {
  const { user } = useAuth();
  if (!roles.includes(user.role)) {
    return <Result status="403" title="Bạn không có quyền truy cập chức năng này" />;
  }
  return children;
}

// Các màn hình chưa làm: hiển thị trang tạm, sẽ thay bằng màn hình thật theo từng bước
const PLACEHOLDERS = MENU.filter((m) => m.path !== "/" && m.path !== "/doi-mat-khau");

export default function App() {
  return (
    <Suspense fallback={<div style={{ textAlign: "center", padding: 80 }}><Spin size="large" /></div>}>
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/quen-mat-khau" element={<ForgotPassword />} />
      <Route path="/dat-lai-mat-khau" element={<ResetPassword />} />
      <Route element={<RequireAuth />}>
        <Route element={<MainLayout />}>
          <Route index element={<Home />} />
          <Route path="doi-mat-khau" element={<ChangePassword />} />
          <Route path="don/:id" element={<RequestDetail />} />
          {PLACEHOLDERS.map((m) => (
            <Route
              key={m.path}
              path={m.path.slice(1)}
              element={
                <RoleGuard roles={m.roles}>
                  {PAGES[m.path] ? (() => { const Page = PAGES[m.path]; return <Page />; })() : <Placeholder title={m.label} />}
                </RoleGuard>
              }
            />
          ))}
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
  );
}

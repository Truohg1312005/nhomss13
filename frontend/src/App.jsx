import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { Result } from "antd";
import { useAuth } from "./auth.jsx";
import { MENU } from "./menu.jsx";
import MainLayout from "./components/MainLayout.jsx";
import Login from "./pages/Login.jsx";
import Home from "./pages/Home.jsx";
import ChangePassword from "./pages/ChangePassword.jsx";
import Placeholder from "./pages/Placeholder.jsx";
import Catalog from "./pages/Catalog.jsx";
import Employees from "./pages/Employees.jsx";
import Accounts from "./pages/Accounts.jsx";
import LeaveTypes from "./pages/LeaveTypes.jsx";
import Holidays from "./pages/Holidays.jsx";
import Profile from "./pages/Profile.jsx";
import CreateLeave from "./pages/CreateLeave.jsx";
import MyRequests from "./pages/MyRequests.jsx";
import Pending from "./pages/Pending.jsx";
import ApprovalConfig from "./pages/ApprovalConfig.jsx";
import Notifications from "./pages/Notifications.jsx";
import RequestDetail from "./pages/RequestDetail.jsx";
import Attendance from "./pages/Attendance.jsx";
import UnitCalendar from "./pages/UnitCalendar.jsx";
import Reports from "./pages/Reports.jsx";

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
    <Routes>
      <Route path="/login" element={<Login />} />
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
  );
}

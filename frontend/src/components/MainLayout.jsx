import { Avatar, Button, Dropdown, Layout, Menu, Space, Tag, Typography } from "antd";
import { BulbOutlined, LockOutlined, LogoutOutlined, MoonOutlined, UserOutlined } from "@ant-design/icons";
import { useEffect } from "react";
import { attachRipple } from "../ripple.js";
import { useThemeMode } from "../themeMode.jsx";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import { MENU, ROLE_LABEL } from "../menu.jsx";

const { Header, Sider, Content } = Layout;

// Nhóm menu theo chức năng để dễ tìm
const GROUPS = [
  { title: "Cá nhân", paths: ["/", "/tao-don", "/don-cua-toi", "/cham-cong-cua-toi", "/ho-so-ca-nhan", "/lam-them", "/lich-nghi", "/thong-bao", "/bao-mat"] },
  { title: "Phê duyệt và báo cáo", paths: ["/don-cho-duyet", "/duyet-lam-them", "/tong-hop-cong", "/bao-cao", "/nhan-vien"] },
  { title: "Quản trị hệ thống", paths: ["/tai-khoan", "/phong-ban", "/loai-nghi", "/ngay-le", "/cau-hinh-duyet", "/cham-cong", "/nhat-ky"] },
];

export default function MainLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { dark, toggle } = useThemeMode();
  const locked = user.mustChangePassword; // đang buộc đổi mật khẩu: ẩn menu

  const allowed = MENU.filter((m) => m.roles.includes(user.role));
  const toItem = (m) => ({ key: m.path, icon: m.icon, label: m.label });
  const items = GROUPS
    .map((g) => ({
      type: "group", label: g.title,
      children: allowed.filter((m) => g.paths.includes(m.path)).map(toItem),
    }))
    .filter((g) => g.children.length > 0);

  const current = MENU.find((m) => m.path === location.pathname);
  const pageTitle = current?.label ?? (location.pathname.startsWith("/don/") ? "Chi tiết đơn nghỉ" : "");

  useEffect(() => attachRipple(), []);

  useEffect(() => {
    document.title = pageTitle ? `${pageTitle} - HRLMS` : "HRLMS - Quản lý nhân sự và nghỉ phép";
  }, [pageTitle]);

  const onLogout = () => {
    logout();
    navigate("/login");
  };

  const userMenu = {
    items: [
      { key: "pw", icon: <LockOutlined />, label: "Đổi mật khẩu", disabled: locked },
      { type: "divider" },
      { key: "out", icon: <LogoutOutlined />, label: "Đăng xuất", danger: true },
    ],
    onClick: ({ key }) => (key === "out" ? onLogout() : navigate("/doi-mat-khau")),
  };

  return (
    <Layout style={{ minHeight: "100vh" }}>
      {!locked && (
        <Sider width={256} theme="dark" breakpoint="lg" collapsedWidth={0}
          style={{ position: "sticky", top: 0, height: "100vh", overflow: "auto" }}>
          <div className="app-sider-logo">
            <div className="mark">HR</div>
            <div>
              <div className="name">HRLMS</div>
              <div className="sub">Nhân sự và nghỉ phép</div>
            </div>
          </div>
          <Menu theme="dark" mode="inline" selectedKeys={[location.pathname]} items={items}
            onClick={({ key }) => navigate(key)} style={{ borderInlineEnd: 0 }} />
        </Sider>
      )}
      <Layout>
        <Header style={{ display: "flex", justifyContent: "space-between", alignItems: "center",
          borderBottom: "1px solid var(--line)", position: "sticky", top: 0, zIndex: 10,
          height: 64, lineHeight: "normal" }}>
          <span className="page-title">{pageTitle || "Hệ thống quản lý nhân sự và nghỉ phép"}</span>
          <Space size={8}>
          <Button type="text" shape="circle" onClick={toggle} aria-label="Đổi chế độ sáng tối"
            title={dark ? "Chuyển sang chế độ sáng" : "Chuyển sang chế độ tối"}
            icon={dark ? <BulbOutlined /> : <MoonOutlined />} />
          <Dropdown menu={userMenu} trigger={["click"]} placement="bottomRight">
            <Space style={{ cursor: "pointer" }} size={10}>
              <Avatar style={{ background: "#1456a0" }} icon={<UserOutlined />} />
              <div className="user-text">
                <Typography.Text strong style={{ lineHeight: "20px", whiteSpace: "nowrap" }}>{user.fullName}</Typography.Text>
                <Tag color="blue" style={{ marginInlineEnd: 0, fontSize: 11, lineHeight: "16px", padding: "0 6px" }}>
                  {ROLE_LABEL[user.role] ?? user.role}
                </Tag>
              </div>
            </Space>
          </Dropdown>
          </Space>
        </Header>
        <Content className="app-content">
          <div key={location.pathname} className="route-bar" />
          <div key={location.pathname + "-page"} className="page-enter">
            <Outlet />
          </div>
        </Content>
      </Layout>
    </Layout>
  );
}

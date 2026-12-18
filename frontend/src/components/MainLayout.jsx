import { Avatar, Button, Dropdown, Input, Layout, Menu, Space, Tag, Typography } from "antd";
import { BulbOutlined, LockOutlined, LogoutOutlined, MenuOutlined, MoonOutlined, SearchOutlined, UserOutlined } from "@ant-design/icons";
import { useEffect, useState } from "react";
import Logo from "./Logo.jsx";
import { attachRipple } from "../ripple.js";
import { useThemeMode } from "../themeMode.jsx";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import { MENU, ROLE_LABEL } from "../menu.jsx";

const { Header, Sider, Content } = Layout;

// Nhóm menu theo chức năng để dễ tìm
const GROUPS = [
  { title: "Cá nhân", paths: ["/", "/tao-don", "/don-cua-toi", "/cham-cong-cua-toi", "/ho-so-ca-nhan", "/lam-them", "/lich-nghi", "/thong-bao", "/bao-mat"] },
  { title: "Phê duyệt và báo cáo", paths: ["/don-cho-duyet", "/duyet-lam-them", "/diem-danh", "/tong-hop-cong", "/bao-cao", "/nhan-vien"] },
  { title: "Quản trị hệ thống", paths: ["/tai-khoan", "/phong-ban", "/loai-nghi", "/ngay-le", "/cau-hinh-duyet", "/cham-cong", "/nhat-ky"] },
];

export default function MainLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { dark, toggle } = useThemeMode();
  const locked = user.mustChangePassword; // đang buộc đổi mật khẩu: ẩn menu

  const allowed = MENU.filter((m) => m.roles.includes(user.role));
  const [q, setQ] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const toItem = (m) => ({ key: m.path, icon: m.icon, label: m.label });
  const norm = (x) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
  const groupOf = (path) => GROUPS.find((g) => g.paths.includes(path))?.title;
  const [open, setOpen] = useState(() => [groupOf(location.pathname) ?? "Cá nhân"]);
  useEffect(() => {
    const g = groupOf(location.pathname);
    if (g) setOpen((o) => (o.includes(g) ? o : [...o, g]));
    if (mobile) setCollapsed(true);
  }, [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  // Có từ khóa: danh sách phẳng các mục khớp; không có: nhóm có thể gấp lại
  const items = q.trim()
    ? allowed.filter((m) => norm(m.label).includes(norm(q.trim()))).map(toItem)
    : GROUPS
        .map((g) => ({ key: g.title, label: g.title, children: allowed.filter((m) => g.paths.includes(m.path)).map(toItem) }))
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
        <>
        {mobile && !collapsed && <div className="sider-mask" onClick={() => setCollapsed(true)} />}
        <Sider className="app-sider" width={256} theme="dark" breakpoint="lg" collapsedWidth={0} trigger={null}
          collapsed={collapsed} onBreakpoint={(b) => { setMobile(b); setCollapsed(b); }}
          style={{ position: "sticky", top: 0, height: "100vh", overflow: "auto" }}>
          <div className="app-sider-logo">
            <Logo size={36} />
            <div>
              <div className="name">HRLMS</div>
              <div className="sub">Nhân sự và nghỉ phép</div>
            </div>
          </div>
          <div style={{ padding: "0 12px 8px" }}>
            <Input allowClear size="middle" prefix={<SearchOutlined />} placeholder="Tìm chức năng" value={q}
              onChange={(e) => setQ(e.target.value)} className="menu-search" />
          </div>
          <Menu theme="dark" mode="inline" selectedKeys={[location.pathname]} items={items}
            inlineCollapsed={false} openKeys={q.trim() ? [] : open} onOpenChange={setOpen}
            onClick={({ key }) => { navigate(key); setQ(""); }} style={{ borderInlineEnd: 0 }} />
        </Sider>
        </>
      )}
      <Layout>
        <Header style={{ display: "flex", justifyContent: "space-between", alignItems: "center",
          borderBottom: "1px solid var(--line)", position: "sticky", top: 0, zIndex: 10,
          height: 64, lineHeight: "normal" }}>
          <Space size={8}>
            {!locked && mobile && <Button type="text" shape="circle" aria-label="Mở menu" icon={<MenuOutlined />} onClick={() => setCollapsed(!collapsed)} />}
            <span className="page-title">{pageTitle || "Hệ thống quản lý nhân sự và nghỉ phép"}</span>
          </Space>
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

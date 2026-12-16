import { useState } from "react";
import { Alert, Button, Form, Input, Typography } from "antd";
import { BulbOutlined, LockOutlined, MoonOutlined, SafetyOutlined, UserOutlined } from "@ant-design/icons";
import { useThemeMode } from "../themeMode.jsx";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import { errorMessage } from "../api.js";

export default function Login() {
  const { user, login, login2fa } = useAuth();
  const { dark, toggle } = useThemeMode();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [challenge, setChallenge] = useState(null);
  const [useBackup, setUseBackup] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const onFinish = async (values) => {
    setError("");
    setLoading(true);
    try {
      if (challenge) {
        await login2fa(challenge, values.code);
        navigate("/", { replace: true });
        return;
      }
      const res = await login(values.username, values.password);
      if (res.challengeToken) { setChallenge(res.challengeToken); return; }
      navigate("/", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      if (challenge && err?.response?.status === 401 && /hết hạn.*đăng nhập lại|phiên/i.test(errorMessage(err))) setChallenge(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-wrap">
      <Button className="login-theme" type="text" shape="circle" onClick={toggle} aria-label="Đổi chế độ sáng tối"
        icon={dark ? <BulbOutlined /> : <MoonOutlined />} />
      <div className="login-hero">
        <div style={{ display: "flex", alignItems: "center", gap: 12, fontWeight: 700, fontSize: 20 }}>
          <span style={{ width: 40, height: 40, borderRadius: 10, background: "#1456a0", display: "grid", placeItems: "center" }}>HR</span>
          HRLMS
        </div>
        <div>
          <h1>Hệ thống quản lý nhân sự và nghỉ phép</h1>
          <p>Gửi đơn, phê duyệt và theo dõi ngày phép của toàn đơn vị trên một nền tảng thống nhất.</p>
          <ul>
            <li>Gửi và theo dõi đơn nghỉ phép trực tuyến</li>
            <li>Phê duyệt một hoặc hai cấp theo số ngày nghỉ</li>
            <li>Số phép, chấm công và báo cáo luôn cập nhật</li>
          </ul>
        </div>
        <div style={{ opacity: 0.6, fontSize: 13 }}>Đại học Hải Phòng · CNTT2.K24</div>
      </div>
      <div className="login-form-side">
        <div style={{ width: "100%", maxWidth: 380 }}>
          <Typography.Title level={3} style={{ marginBottom: 4 }}>Đăng nhập</Typography.Title>
          <Typography.Paragraph type="secondary">Sử dụng tài khoản do quản trị cấp</Typography.Paragraph>

          {params.get("expired") && !error && (
            <Alert type="warning" showIcon style={{ marginBottom: 16 }}
              message="Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại" />
          )}
          {error && <Alert type="error" showIcon style={{ marginBottom: 16 }} message={error} />}

          {challenge ? (
            <Form layout="vertical" onFinish={onFinish} autoComplete="off" size="large">
              <Alert type="info" showIcon style={{ marginBottom: 16 }}
                message={useBackup ? "Nhập một mã dự phòng (dạng XXXX-XXXX), mỗi mã chỉ dùng được một lần" : "Mở ứng dụng xác thực trên điện thoại và nhập mã gồm 6 số"} />
              <Form.Item label={useBackup ? "Mã dự phòng" : "Mã xác thực"} name="code"
                rules={[{ required: true, message: "Vui lòng nhập mã" }]}>
                <Input autoFocus maxLength={useBackup ? 9 : 6} inputMode={useBackup ? "text" : "numeric"}
                  placeholder={useBackup ? "XXXX-XXXX" : "000000"} prefix={<SafetyOutlined />} />
              </Form.Item>
              <Button type="primary" htmlType="submit" block loading={loading}>Xác nhận</Button>
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 12 }}>
                <a onClick={() => { setUseBackup(!useBackup); setError(""); }}>{useBackup ? "Dùng mã từ ứng dụng" : "Dùng mã dự phòng"}</a>
                <a onClick={() => { setChallenge(null); setError(""); setUseBackup(false); }}>Quay lại</a>
              </div>
            </Form>
          ) : (
          <Form layout="vertical" onFinish={onFinish} autoComplete="off" size="large">
            <Form.Item label="Tên đăng nhập" name="username"
              rules={[{ required: true, message: "Vui lòng nhập tên đăng nhập" }]}>
              <Input maxLength={50} prefix={<UserOutlined />} placeholder="Nhập tên đăng nhập" />
            </Form.Item>
            <Form.Item label="Mật khẩu" name="password"
              rules={[{ required: true, message: "Vui lòng nhập mật khẩu" }]}>
              <Input.Password prefix={<LockOutlined />} placeholder="Nhập mật khẩu" />
            </Form.Item>
            <Button type="primary" htmlType="submit" block loading={loading}>
              Đăng nhập
            </Button>
          </Form>
          )}

          <Typography.Paragraph type="secondary" style={{ marginTop: 16, marginBottom: 0, textAlign: "center" }}>
            <Link to="/quen-mat-khau">Quên mật khẩu?</Link>
          </Typography.Paragraph>
        </div>
      </div>
    </div>
  );
}

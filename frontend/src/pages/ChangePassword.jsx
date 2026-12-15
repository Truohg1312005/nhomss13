import { useState } from "react";
import { Alert, Button, Card, Form, Input, Space, message } from "antd";
import { useNavigate } from "react-router-dom";
import { api, errorMessage } from "../api.js";
import { useAuth } from "../auth.jsx";

export default function ChangePassword() {
  const { user, apply } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const onFinish = async (values) => {
    setError("");
    setLoading(true);
    try {
      const { data } = await api.post("/api/auth/change-password", values);
      apply(data); // nhận token mới (đã hết trạng thái buộc đổi mật khẩu)
      message.success(data.message || "Đổi mật khẩu thành công");
      navigate("/", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card title="Đổi mật khẩu" style={{ maxWidth: 480 }}>
      {user.mustChangePassword && (
        <Alert type="info" showIcon style={{ marginBottom: 16 }}
          message="Bạn đang dùng mật khẩu tạm, vui lòng đổi mật khẩu trước khi sử dụng hệ thống" />
      )}
      {error && <Alert type="error" showIcon style={{ marginBottom: 16 }} message={error} />}

      <Form layout="vertical" onFinish={onFinish} autoComplete="off">
        <Form.Item label="Mật khẩu hiện tại" name="currentPassword"
          rules={[{ required: true, message: "Vui lòng nhập mật khẩu hiện tại" }]}>
          <Input.Password />
        </Form.Item>
        <Form.Item label="Mật khẩu mới" name="newPassword"
          rules={[{ required: true, message: "Vui lòng nhập mật khẩu mới" }]}>
          <Input.Password />
        </Form.Item>
        <Form.Item label="Nhập lại mật khẩu mới" name="confirmPassword"
          rules={[{ required: true, message: "Vui lòng nhập lại mật khẩu mới" }]}>
          <Input.Password />
        </Form.Item>
        <Space>
          <Button type="primary" htmlType="submit" loading={loading}>Đổi mật khẩu</Button>
          {!user.mustChangePassword && <Button onClick={() => navigate(-1)}>Hủy</Button>}
        </Space>
      </Form>
    </Card>
  );
}

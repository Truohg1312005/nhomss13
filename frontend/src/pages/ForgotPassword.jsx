import { useState } from "react";
import { Alert, Button, Card, Form, Input, Typography } from "antd";
import { Link } from "react-router-dom";
import { api, errorMessage } from "../api.js";

export default function ForgotPassword() {
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const onFinish = async (v) => {
    setError(""); setLoading(true);
    try {
      const { data } = await api.post("/api/auth/forgot-password", { identifier: v.identifier });
      setMsg(data.message);
    } catch (err) { setError(errorMessage(err)); } finally { setLoading(false); }
  };

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16 }}>
      <Card style={{ width: "100%", maxWidth: 420 }}>
        <Typography.Title level={3} style={{ marginBottom: 4 }}>Quên mật khẩu</Typography.Title>
        <Typography.Paragraph type="secondary">Nhập tên đăng nhập hoặc email của bạn.</Typography.Paragraph>
        {msg ? <Alert type="success" showIcon message={msg} style={{ marginBottom: 16 }} /> : (
          <>
            {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
            <Form layout="vertical" onFinish={onFinish} size="large">
              <Form.Item label="Tên đăng nhập hoặc email" name="identifier" rules={[{ required: true, message: "Vui lòng nhập tên đăng nhập hoặc email" }]}>
                <Input maxLength={100} autoFocus />
              </Form.Item>
              <Button type="primary" htmlType="submit" block loading={loading}>Gửi yêu cầu</Button>
            </Form>
          </>
        )}
        <div style={{ textAlign: "center", marginTop: 16 }}><Link to="/login">Quay lại đăng nhập</Link></div>
      </Card>
    </div>
  );
}

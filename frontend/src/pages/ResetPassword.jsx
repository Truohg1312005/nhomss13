import { useEffect, useState } from "react";
import { Alert, Button, Card, Form, Input, Spin, Typography } from "antd";
import { Link, useSearchParams } from "react-router-dom";
import { api, errorMessage } from "../api.js";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [state, setState] = useState("checking"); // checking | valid | invalid | done
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!token) { setState("invalid"); return; }
    api.get("/api/auth/reset-password/check", { params: { token } })
      .then(() => setState("valid"))
      .catch((err) => { setMsg(errorMessage(err)); setState("invalid"); });
  }, [token]);

  const onFinish = async (v) => {
    setError(""); setLoading(true);
    try {
      const { data } = await api.post("/api/auth/reset-password", { token, ...v });
      setMsg(data.message); setState("done");
    } catch (err) { setError(errorMessage(err)); } finally { setLoading(false); }
  };

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16 }}>
      <Card style={{ width: "100%", maxWidth: 420 }}>
        <Typography.Title level={3}>Đặt lại mật khẩu</Typography.Title>
        {state === "checking" && <div style={{ textAlign: "center", padding: 24 }}><Spin /></div>}
        {state === "invalid" && <Alert type="error" showIcon message={msg || "Liên kết không hợp lệ hoặc đã hết hạn"} style={{ marginBottom: 16 }} />}
        {state === "done" && <Alert type="success" showIcon message={msg} style={{ marginBottom: 16 }} />}
        {state === "valid" && (
          <>
            {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
            <Form layout="vertical" onFinish={onFinish} size="large">
              <Form.Item label="Mật khẩu mới" name="newPassword" extra="Tối thiểu 8 ký tự, gồm chữ và số"
                rules={[{ required: true, message: "Vui lòng nhập mật khẩu mới" }]}><Input.Password /></Form.Item>
              <Form.Item label="Nhập lại mật khẩu mới" name="confirmPassword"
                rules={[{ required: true, message: "Vui lòng nhập lại mật khẩu mới" }]}><Input.Password /></Form.Item>
              <Button type="primary" htmlType="submit" block loading={loading}>Đặt lại mật khẩu</Button>
            </Form>
          </>
        )}
        <div style={{ textAlign: "center", marginTop: 16 }}><Link to={state === "invalid" ? "/quen-mat-khau" : "/login"}>{state === "invalid" ? "Gửi yêu cầu mới" : "Về trang đăng nhập"}</Link></div>
      </Card>
    </div>
  );
}

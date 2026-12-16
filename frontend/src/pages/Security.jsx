import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, Form, Input, Modal, Space, Tag, Typography, message } from "antd";
import { SafetyOutlined } from "@ant-design/icons";
import QRCode from "qrcode";
import { api, errorMessage } from "../api.js";
import { useAuth } from "../auth.jsx";

export default function Security() {
  const { user } = useAuth();
  const [st, setSt] = useState(null);
  const [setup, setSetup] = useState(null); // { secret, uri, qr }
  const [codes, setCodes] = useState(null);
  const [dlg, setDlg] = useState(null); // "disable" | "codes"
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.get("/api/auth/2fa").then((r) => setSt(r.data)).catch((e) => message.error(errorMessage(e))), []);
  useEffect(() => { load(); }, [load]);

  const start = async () => {
    setError(""); setBusy(true);
    try {
      const { data } = await api.post("/api/auth/2fa/setup", {});
      const qr = await QRCode.toDataURL(data.uri, { width: 200, margin: 1 });
      setSetup({ ...data, qr });
    } catch (e) { message.error(errorMessage(e)); } finally { setBusy(false); }
  };
  const enable = async (v) => {
    setError(""); setBusy(true);
    try {
      const { data } = await api.post("/api/auth/2fa/enable", { code: v.code });
      setSetup(null); setCodes(data.backupCodes); load();
      message.success(data.message);
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };
  const submitDlg = async (v) => {
    setError(""); setBusy(true);
    try {
      if (dlg === "disable") {
        const { data } = await api.post("/api/auth/2fa/disable", v);
        message.success(data.message);
      } else {
        const { data } = await api.post("/api/auth/2fa/backup-codes", v);
        setCodes(data.backupCodes);
      }
      setDlg(null); load();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <Space direction="vertical" size={16} style={{ width: "100%", maxWidth: 640 }}>
      <Card title="Xác thực hai lớp (2FA)" extra={st && <Tag color={st.enabled ? "green" : "default"}>{st.enabled ? "Đang bật" : "Chưa bật"}</Tag>}>
        <Typography.Paragraph>
          Khi bật, ngoài mật khẩu bạn cần nhập thêm mã 6 số từ ứng dụng xác thực (Google Authenticator, Microsoft Authenticator, Authy…) mỗi lần đăng nhập.
        </Typography.Paragraph>
        {user.role === "ADMIN" && !st?.enabled && (
          <Alert type="warning" showIcon style={{ marginBottom: 16 }} message="Tài khoản Quản trị có quyền cao nhất, nên bật xác thực hai lớp để an toàn hơn." />
        )}
        {st?.enabled ? (
          <Space direction="vertical">
            <span>Mã dự phòng còn lại: <b>{st.backupLeft}</b></span>
            <Space>
              <Button onClick={() => { setError(""); setDlg("codes"); }}>Tạo mã dự phòng mới</Button>
              <Button danger onClick={() => { setError(""); setDlg("disable"); }}>Tắt 2FA</Button>
            </Space>
          </Space>
        ) : (
          <Button type="primary" icon={<SafetyOutlined />} loading={busy} onClick={start}>Bật xác thực hai lớp</Button>
        )}
      </Card>

      <Modal open={!!setup} title="Bật xác thực hai lớp" footer={null} onCancel={() => setSetup(null)} destroyOnClose>
        {setup && (
          <>
            <ol style={{ paddingLeft: 18 }}>
              <li>Mở ứng dụng xác thực và quét mã QR bên dưới.</li>
              <li>Nhập mã 6 số mà ứng dụng hiển thị để xác nhận.</li>
            </ol>
            <div style={{ textAlign: "center" }}>
              <img src={setup.qr} alt="Mã QR" width={200} height={200} />
              <div style={{ fontSize: 12, wordBreak: "break-all" }}>Hoặc nhập khóa thủ công: <b>{setup.secret}</b></div>
            </div>
            {error && <Alert type="error" showIcon message={error} style={{ margin: "12px 0" }} />}
            <Form layout="vertical" onFinish={enable} style={{ marginTop: 12 }}>
              <Form.Item label="Mã xác thực" name="code" rules={[{ required: true, message: "Vui lòng nhập mã" }]}>
                <Input maxLength={6} inputMode="numeric" placeholder="000000" autoFocus />
              </Form.Item>
              <Button type="primary" htmlType="submit" block loading={busy}>Xác nhận và bật</Button>
            </Form>
          </>
        )}
      </Modal>

      <Modal open={!!dlg} title={dlg === "disable" ? "Tắt xác thực hai lớp" : "Tạo mã dự phòng mới"} footer={null} onCancel={() => setDlg(null)} destroyOnClose>
        {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 12 }} />}
        <Form layout="vertical" onFinish={submitDlg}>
          <Form.Item label="Mật khẩu hiện tại" name="password" rules={[{ required: true, message: "Vui lòng nhập mật khẩu" }]}><Input.Password /></Form.Item>
          <Form.Item label="Mã xác thực 6 số" name="code" rules={[{ required: true, message: "Vui lòng nhập mã" }]}><Input maxLength={6} inputMode="numeric" /></Form.Item>
          <Button type="primary" htmlType="submit" block loading={busy} danger={dlg === "disable"}>Xác nhận</Button>
        </Form>
      </Modal>

      <Modal open={!!codes} title="Mã dự phòng" onCancel={() => setCodes(null)} onOk={() => setCodes(null)} cancelButtonProps={{ style: { display: "none" } }} okText="Tôi đã lưu lại" maskClosable={false}>
        <Alert type="warning" showIcon style={{ marginBottom: 12 }} message="Hãy lưu các mã này ở nơi an toàn. Mỗi mã dùng được một lần khi mất điện thoại. Mã sẽ không hiển thị lại." />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontFamily: "monospace", fontSize: 16 }}>
          {codes?.map((c) => <div key={c}>{c}</div>)}
        </div>
        <Button style={{ marginTop: 12 }} onClick={() => { navigator.clipboard?.writeText(codes.join("\n")); message.success("Đã sao chép"); }}>Sao chép</Button>
      </Modal>
    </Space>
  );
}

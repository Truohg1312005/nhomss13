import { useCallback, useEffect, useState } from "react";
import { Button, Space, Tag, Typography, message } from "antd";
import { LoginOutlined, LogoutOutlined } from "@ant-design/icons";
import { api, errorMessage } from "../api.js";

const hm = (v) => (v ? v.slice(0, 5) : "");

// Khối chấm công nhanh: dùng ở Trang chủ
export default function TodayPunch() {
  const [t, setT] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api.get("/api/attendance/today").then((r) => setT(r.data)).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);

  const punch = async (kind) => {
    setBusy(true);
    try { message.success((await api.post(`/api/attendance/${kind}`, {})).data.message); }
    catch (e) { message.error(errorMessage(e)); }
    setBusy(false); load();
  };
  const rec = t?.record;
  const state = !rec?.checkIn ? <Tag>Chưa vào ca</Tag> : !rec.checkOut ? <Tag color="processing">Đang làm việc từ {hm(rec.checkIn)}</Tag> : <Tag color="success">Đã ra ca {hm(rec.checkOut)} · {rec.hours} giờ</Tag>;

  return (
    <Space direction="vertical" size={10} style={{ width: "100%" }}>
      <div>{state}</div>
      <Space wrap>
        <Button type="primary" icon={<LoginOutlined />} loading={busy} disabled={!t || !!rec?.checkIn || t?.locked} onClick={() => punch("check-in")}>Vào ca</Button>
        <Button icon={<LogoutOutlined />} loading={busy} disabled={!t || !rec?.checkIn || !!rec?.checkOut || t?.locked} onClick={() => punch("check-out")}>Ra ca</Button>
      </Space>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>Giờ làm việc {t?.rules.start ?? "08:00"} – {t?.rules.end ?? "17:00"}</Typography.Text>
    </Space>
  );
}

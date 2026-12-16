import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button, Card, Col, DatePicker, Row, Space, Statistic, Table, Tag, Typography, message } from "antd";
import { LoginOutlined, LogoutOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { api, errorMessage } from "../api.js";
import { DOW, dateCell, dayTags, hm } from "./attendanceShared.jsx";

export default function MyAttendance() {
  const [today, setToday] = useState(null);
  const [now, setNow] = useState("");
  const offset = useRef(0); // chênh lệch giữa đồng hồ máy chủ và máy người dùng
  const [busy, setBusy] = useState(false);
  const [month, setMonth] = useState(dayjs());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  const loadToday = useCallback(async () => {
    try {
      const { data } = await api.get("/api/attendance/today");
      const [h, m, s] = data.time.split(":").map(Number);
      const srv = new Date(); srv.setHours(h, m, s, 0);
      offset.current = srv.getTime() - Date.now();
      setToday(data);
    } catch (e) { message.error(errorMessage(e)); }
  }, []);
  const loadMonth = useCallback(async () => {
    setLoading(true);
    try { setData((await api.get("/api/attendance/days", { params: { month: month.format("YYYY-MM") } })).data); }
    catch (e) { message.error(errorMessage(e)); } finally { setLoading(false); }
  }, [month]);
  useEffect(() => { loadToday(); }, [loadToday]);
  useEffect(() => { loadMonth(); }, [loadMonth]);
  useEffect(() => {
    const tick = () => setNow(dayjs(Date.now() + offset.current).format("HH:mm:ss"));
    tick(); const id = setInterval(tick, 1000); return () => clearInterval(id);
  }, []);

  const punch = async (kind) => {
    setBusy(true);
    try { message.success((await api.post(`/api/attendance/${kind}`, {})).data.message); }
    catch (e) { message.error(errorMessage(e)); }
    setBusy(false); loadToday(); loadMonth();
  };

  const rec = today?.record;
  const status = !rec?.checkIn ? "Bạn chưa vào ca hôm nay"
    : !rec.checkOut ? `Đã vào ca lúc ${hm(rec.checkIn)}, đang làm việc`
    : `Đã vào ca ${hm(rec.checkIn)}, ra ca ${hm(rec.checkOut)} (${rec.hours} giờ)`;
  const sum = data?.sum;

  const columns = [
    { title: "Ngày", dataIndex: "date", width: 130, render: dateCell },
    { title: "Giờ vào", dataIndex: "checkIn", width: 80, render: hm },
    { title: "Giờ ra", dataIndex: "checkOut", width: 80, render: hm },
    { title: "Số giờ", dataIndex: "hours", width: 80, align: "center", render: (v) => v ?? "—" },
    { title: "Công", dataIndex: "total", width: 70, align: "center", render: (v, r) => (r.isWorkday || r.id ? v : "—") },
    { title: "Trạng thái", render: (_, r) => <Space size={[0, 4]} wrap>{dayTags(r)}</Space> },
  ];

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Card>
        <Row gutter={[24, 16]} align="middle">
          <Col xs={24} md={10}>
            <Typography.Text type="secondary">{today ? `${DOW[dayjs(today.date).day()]}, ${dayjs(today.date).format("DD/MM/YYYY")}` : ""}</Typography.Text>
            <div style={{ fontSize: 44, fontWeight: 700, lineHeight: 1.2, fontVariantNumeric: "tabular-nums" }}>{now}</div>
            <div style={{ marginTop: 4 }}>{status}</div>
          </Col>
          <Col xs={24} md={14}>
            <Space wrap size={12}>
              <Button type="primary" size="large" icon={<LoginOutlined />} loading={busy} disabled={!today || !!rec?.checkIn || today?.locked} onClick={() => punch("check-in")}>Vào ca</Button>
              <Button size="large" icon={<LogoutOutlined />} loading={busy} disabled={!today || !rec?.checkIn || !!rec?.checkOut || today?.locked} onClick={() => punch("check-out")}>Ra ca</Button>
            </Space>
            <div style={{ marginTop: 12, opacity: 0.75, fontSize: 13 }}>
              Giờ làm việc {today?.rules.start} – {today?.rules.end}. Vào sau {today?.rules.lateAfter} tính là đi muộn, ra trước {today?.rules.end} tính là về sớm.
              Từ {today?.rules.fullHours} giờ tính 1 công, từ {today?.rules.halfHours} giờ tính 0,5 công. Giờ do máy chủ ghi nhận, bạn không tự sửa được.
            </div>
          </Col>
        </Row>
      </Card>

      <Card title="Bảng công của tôi" extra={<DatePicker picker="month" allowClear={false} value={month} format="MM/YYYY" onChange={(v) => v && setMonth(v)} disabledDate={(d) => d.isAfter(dayjs(), "month")} />}>
        {data?.locked && <Alert type="info" showIcon style={{ marginBottom: 16 }} message="Công tháng này đã được chốt" />}
        {sum && (
          <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
            <Col xs={12} md={4}><Statistic title="Công thực tế" value={sum.work} suffix={`/ ${sum.standard}`} /></Col>
            <Col xs={12} md={4}><Statistic title="Nghỉ có phép" value={sum.leave} /></Col>
            <Col xs={12} md={4}><Statistic title="Vắng" value={sum.absent} valueStyle={sum.absent ? { color: "#cf1322" } : undefined} /></Col>
            <Col xs={12} md={4}><Statistic title="Đi muộn" value={sum.late} /></Col>
            <Col xs={12} md={4}><Statistic title="Về sớm" value={sum.early} /></Col>
            <Col xs={12} md={4}><Statistic title="Tổng giờ" value={sum.hours} /></Col>
          </Row>
        )}
        {sum?.noOut > 0 && <Alert type="warning" showIcon style={{ marginBottom: 16 }} message={`Có ${sum.noOut} ngày thiếu giờ ra. Hãy báo quản lý để bổ sung giờ ra.`} />}
        <Table rowKey="date" size="middle" loading={loading} dataSource={data?.days ?? []} columns={columns} pagination={false} scroll={{ x: 640 }}
          rowClassName={(r) => (!r.isWorkday && !r.id ? "row-off" : "")} locale={{ emptyText: "Chưa có dữ liệu" }} />
      </Card>
    </Space>
  );
}

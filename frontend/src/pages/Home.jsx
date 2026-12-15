import { useEffect, useState } from "react";
import { Button, Card, Col, Empty, Row, Space, Statistic, Table, Tag, Typography } from "antd";
import { BellOutlined, CheckSquareOutlined, FormOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { ROLE_LABEL } from "../menu.jsx";
import { REQ_STATUS, SESSION_LABEL } from "../labels.js";

const COLORS = ["#1456a0", "#2e8b57", "#d98a00", "#8250c4", "#c9372c", "#0d9488"];

// Thanh ngang đơn giản (không cần thư viện biểu đồ)
function Bars({ rows, unit }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length || rows.every((r) => r.value === 0)) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có đơn nghỉ nào được duyệt trong tháng này" />;
  }
  return (
    <div>
      {rows.map((r, i) => (
        <div key={r.label} style={{ marginBottom: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 4 }}>
            <span>{r.label}</span>
            <b>{r.value} {unit}</b>
          </div>
          <div className="bar-track">
            <div style={{ width: `${(r.value / max) * 100}%`, height: "100%", borderRadius: 6, background: COLORS[i % COLORS.length] }} />
          </div>
        </div>
      ))}
    </div>
  );
}

// Trang chủ: tóm tắt nhanh những việc người dùng cần quan tâm theo vai trò
export default function Home() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const canApprove = user.role === "MANAGER" || user.role === "ADMIN";

  const [balances, setBalances] = useState([]);
  const [year, setYear] = useState(dayjs().year());
  const [recent, setRecent] = useState([]);
  const [pending, setPending] = useState(null);
  const [unread, setUnread] = useState(null);
  const [report, setReport] = useState(null);
  const [week, setWeek] = useState([]);

  useEffect(() => {
    api.get(`/api/employees/${user.employeeId}/profile`)
      .then((r) => { setBalances(r.data.balances ?? []); setYear(r.data.year); }).catch(() => {});
    api.get("/api/leave-requests/mine", { params: { page: 1, pageSize: 5 } })
      .then((r) => setRecent(r.data.items ?? [])).catch(() => {});
    api.get("/api/notifications/unread-count").then((r) => setUnread(r.data.count)).catch(() => {});
    if (canApprove) {
      api.get("/api/leave-requests/pending", { params: { page: 1, pageSize: 1 } })
        .then((r) => setPending(r.data.total)).catch(() => {});
    }
    if (canApprove) {
      api.get("/api/reports", { params: { fromDate: dayjs().startOf("month").format("YYYY-MM-DD"), toDate: dayjs().format("YYYY-MM-DD") } })
        .then((r) => setReport(r.data)).catch(() => {});
    }
    // Ai nghỉ trong tuần này (đơn vị của mình); tuần có thể nằm ở hai tháng
    const today = dayjs();
    const mon = today.subtract((today.day() + 6) % 7, "day");
    const sun = mon.add(6, "day");
    const months = [mon, ...(sun.month() !== mon.month() ? [sun] : [])];
    Promise.all(months.map((m) => api.get("/api/unit-calendar", { params: { year: m.year(), month: m.month() + 1 } }).then((r) => r.data)))
      .then((list) => {
        const rows = [];
        list.flatMap((d) => d.days ?? []).forEach((d) => {
          const dt = dayjs(d.date);
          if (dt.isBefore(mon, "day") || dt.isAfter(sun, "day")) return;
          d.people.forEach((pp) => rows.push({ key: `${d.date}-${pp.name}`, date: d.date, name: pp.name, session: pp.session }));
        });
        rows.sort((a, b) => a.date.localeCompare(b.date));
        setWeek(rows);
      }).catch(() => {});
  }, [user.employeeId, canApprove]);

  const deptRows = (report?.leaves ?? []).map((l) => ({ label: l.department, value: l.total }));
  const typeRows = (report?.types ?? []).map((t) => ({
    label: t.name, value: (report?.leaves ?? []).reduce((sum, l) => sum + (l.byType[t.id] ?? 0), 0),
  }));

  const fmt = (d) => dayjs(d).format("DD/MM/YYYY");

  return (
    <Space direction="vertical" size={16} style={{ display: "flex" }}>
      <Card>
        <Typography.Title level={4} style={{ marginTop: 0 }}>Xin chào, {user.fullName}</Typography.Title>
        <Typography.Text type="secondary">
          Vai trò: {ROLE_LABEL[user.role] ?? user.role} · Hôm nay {dayjs().format("DD/MM/YYYY")}
        </Typography.Text>
        <div style={{ marginTop: 16 }}>
          <Space wrap>
            <Button type="primary" icon={<FormOutlined />} onClick={() => navigate("/tao-don")}>Tạo đơn nghỉ</Button>
            {canApprove && (
              <Button icon={<CheckSquareOutlined />} onClick={() => navigate("/don-cho-duyet")}>Đơn chờ duyệt</Button>
            )}
          </Space>
        </div>
      </Card>

      <Row gutter={[16, 16]}>
        {canApprove && (
          <Col xs={24} sm={12} xl={8}>
            <Card hoverable style={{ height: "100%" }} onClick={() => navigate("/don-cho-duyet")}>
              <Statistic title="Đơn đang chờ bạn duyệt" value={pending ?? "—"} prefix={<CheckSquareOutlined />} />
            </Card>
          </Col>
        )}
        <Col xs={24} sm={12} xl={8}>
          <Card hoverable style={{ height: "100%" }} onClick={() => navigate("/thong-bao")}>
            <Statistic title="Thông báo chưa đọc" value={unread ?? "—"} prefix={<BellOutlined />} />
          </Card>
        </Col>
        {balances.map((b) => (
          <Col xs={24} sm={12} xl={8} key={b.id}>
            <Card style={{ height: "100%" }}>
              <Statistic title={`${b.leaveTypeName} – còn lại năm ${year}`} value={b.remaining} suffix="ngày" />
              <Typography.Text type="secondary">
                Tổng {b.total} · Đã dùng {b.used} · Tạm giữ {b.held}
              </Typography.Text>
            </Card>
          </Col>
        ))}
      </Row>

      {canApprove && (
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={12}>
            <Card title="Ngày nghỉ theo phòng ban (tháng này)" style={{ height: "100%" }}>
              <Bars rows={deptRows} unit="ngày" />
            </Card>
          </Col>
          <Col xs={24} lg={12}>
            <Card title="Ngày nghỉ theo loại nghỉ (tháng này)" style={{ height: "100%" }}>
              <Bars rows={typeRows} unit="ngày" />
            </Card>
          </Col>
        </Row>
      )}

      <Card title="Đồng nghiệp nghỉ trong tuần này" extra={<a onClick={() => navigate("/lich-nghi")}>Xem lịch</a>}>
        <Table rowKey="key" size="middle" pagination={false} dataSource={week}
          locale={{ emptyText: "Tuần này không có ai nghỉ" }} scroll={{ x: true }}
          columns={[
            { title: "Ngày", dataIndex: "date", width: 140, render: (d) => `${["Chủ nhật","Thứ 2","Thứ 3","Thứ 4","Thứ 5","Thứ 6","Thứ 7"][dayjs(d).day()]}, ${dayjs(d).format("DD/MM")}` },
            { title: "Nhân viên", dataIndex: "name" },
            { title: "Buổi", dataIndex: "session", width: 120, render: (v) => <Tag>{v === "FULL" ? "Cả ngày" : SESSION_LABEL[v]}</Tag> },
          ]} />
      </Card>

      <Card title="Đơn nghỉ gần đây" extra={<a onClick={() => navigate("/don-cua-toi")}>Xem tất cả</a>}>
        <Table rowKey="id" size="middle" pagination={false} dataSource={recent}
          locale={{ emptyText: "Bạn chưa có đơn nghỉ nào" }} scroll={{ x: true }}
          columns={[
            { title: "Mã đơn", dataIndex: "code", render: (v, r) => <a onClick={() => navigate(`/don/${r.id}`)}>{v}</a> },
            { title: "Loại nghỉ", dataIndex: "leaveTypeName" },
            { title: "Thời gian", render: (_, r) => (r.fromDate === r.toDate ? fmt(r.fromDate) : `${fmt(r.fromDate)} – ${fmt(r.toDate)}`) },
            { title: "Số ngày", dataIndex: "days", align: "center" },
            { title: "Trạng thái", dataIndex: "status", render: (s) => <Tag color={REQ_STATUS[s]?.color}>{REQ_STATUS[s]?.text ?? s}</Tag> },
          ]} />
      </Card>
    </Space>
  );
}

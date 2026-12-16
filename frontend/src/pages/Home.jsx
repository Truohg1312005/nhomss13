import { useEffect, useState } from "react";
import { Alert, Avatar, Button, Card, Col, Empty, Row, Skeleton, Space, Statistic, Table, Tag, Typography } from "antd";
import { BellOutlined, CheckSquareOutlined, ClockCircleOutlined, FormOutlined, GiftOutlined, TeamOutlined, UserSwitchOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import { api, errorMessage } from "../api.js";
import { useAuth } from "../auth.jsx";
import { ROLE_LABEL } from "../menu.jsx";
import { REQ_STATUS, SESSION_LABEL } from "../labels.js";
import TodayPunch from "../components/TodayPunch.jsx";

const COLORS = ["#1456a0", "#2e8b57", "#d98a00", "#8250c4", "#c9372c", "#0d9488"];
const DAYS = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];

// Thanh ngang đơn giản (không cần thư viện biểu đồ)
function Bars({ rows, unit, empty }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length || rows.every((r) => r.value === 0)) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={empty} />;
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

// Cột dọc: số ngày nghỉ đã duyệt theo từng tháng
function Trend({ data }) {
  const max = Math.max(1, ...data.map((d) => d.days));
  return (
    <div className="trend">
      {data.map((d, i) => (
        <div key={d.month} className="trend-col">
          <span className="trend-val">{d.days || ""}</span>
          <div className="trend-bar" style={{ height: `${Math.max(4, (d.days / max) * 100)}%`, background: i === data.length - 1 ? COLORS[0] : "#8fb4e3" }} />
          <span className="trend-lbl">T{dayjs(d.month + "-01").format("MM")}</span>
        </div>
      ))}
    </div>
  );
}

// Trang chủ: tóm tắt nhanh những việc người dùng cần quan tâm, gọi một API duy nhất
export default function Home() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const canApprove = user.role === "MANAGER" || user.role === "ADMIN";
  const [d, setD] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/api/dashboard").then((r) => setD(r.data)).catch((e) => setError(errorMessage(e)));
  }, []);

  const fmt = (x) => dayjs(x).format("DD/MM/YYYY");
  const dayLabel = (x) => `${DAYS[dayjs(x).day()]}, ${dayjs(x).format("DD/MM")}`;
  const greet = (() => { const h = dayjs().hour(); return h < 11 ? "Chào buổi sáng" : h < 14 ? "Chào buổi trưa" : h < 18 ? "Chào buổi chiều" : "Chào buổi tối"; })();
  const todos = d ? [
    canApprove && d.pending > 0 && { text: `${d.pending} đơn nghỉ đang chờ bạn duyệt`, to: "/don-cho-duyet", tone: d.pendingOld > 0 ? "red" : "gold" },
    canApprove && d.pendingOvertime > 0 && { text: `${d.pendingOvertime} đăng ký làm thêm giờ chờ duyệt`, to: "/duyet-lam-them", tone: "gold" },
    d.recent.some((r) => r.status === "PENDING_L1" || r.status === "PENDING_L2") && { text: `${d.recent.filter((r) => r.status === "PENDING_L1" || r.status === "PENDING_L2").length} đơn của bạn đang chờ duyệt`, to: "/don-cua-toi", tone: "blue" },
    d.unread > 0 && { text: `${d.unread} thông báo chưa đọc`, to: "/thong-bao", tone: "blue" },
  ].filter(Boolean) : [];
  const holidayIn = d?.nextHoliday ? dayjs(d.nextHoliday.date).diff(dayjs(d.today), "day") : null;

  return (
    <Space direction="vertical" size={16} style={{ display: "flex" }}>
      <Card>
        <Space align="center" size={16}>
          <Avatar size={52} style={{ background: "#1456a0", fontWeight: 600 }}>{user.fullName.trim().split(" ").pop()[0]}</Avatar>
          <div>
            <Typography.Title level={4} style={{ margin: 0 }}>{greet}, {user.fullName}</Typography.Title>
            <Typography.Text type="secondary">
              {ROLE_LABEL[user.role] ?? user.role} · Hôm nay {DAYS[dayjs().day()]}, {dayjs().format("DD/MM/YYYY")}
            </Typography.Text>
          </div>
        </Space>
        <div style={{ marginTop: 16 }}>
          <Space wrap>
            <Button type="primary" icon={<FormOutlined />} onClick={() => navigate("/tao-don")}>Tạo đơn nghỉ</Button>
            <Button icon={<ClockCircleOutlined />} onClick={() => navigate("/cham-cong-cua-toi")}>Chấm công</Button>
            {canApprove && <Button icon={<CheckSquareOutlined />} onClick={() => navigate("/don-cho-duyet")}>Đơn chờ duyệt</Button>}
          </Space>
        </div>
      </Card>

      {error && <Alert type="error" showIcon message={error} />}

      <Row gutter={[16, 16]}>
        <Col xs={24} md={10}>
          <Card title="Chấm công hôm nay" style={{ height: "100%" }} extra={<a onClick={() => navigate("/cham-cong-cua-toi")}>Bảng công</a>}>
            <TodayPunch />
          </Card>
        </Col>
        <Col xs={24} md={14}>
          <Card title="Việc cần làm" style={{ height: "100%" }}>
            {!d ? <Skeleton active paragraph={{ rows: 2 }} /> : todos.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Bạn không có việc nào đang chờ" />
            ) : (
              <div className="todo-list">
                {todos.map((t) => (
                  <a key={t.to + t.text} className={`todo-item ${t.tone}`} onClick={() => navigate(t.to)}>
                    <span>{t.text}</span><span aria-hidden>›</span>
                  </a>
                ))}
              </div>
            )}
          </Card>
        </Col>
      </Row>

      {!d && !error ? (
        <Card><Skeleton active paragraph={{ rows: 6 }} /></Card>
      ) : d && (
        <>
          <Row gutter={[16, 16]}>
            {canApprove && (
              <Col xs={24} sm={12} xl={6}>
                <Card hoverable style={{ height: "100%" }} onClick={() => navigate("/don-cho-duyet")}>
                  <Statistic title="Đơn chờ bạn duyệt" value={d.pending} prefix={<CheckSquareOutlined />} />
                </Card>
              </Col>
            )}
            {canApprove && d.headcount && (
              <Col xs={24} sm={12} xl={6}>
                <Card style={{ height: "100%" }}>
                  <Statistic title={`Nhân sự (${d.scopeLabel})`} value={d.headcount.active} prefix={<TeamOutlined />} suffix="người" />
                </Card>
              </Col>
            )}
            <Col xs={24} sm={12} xl={6}>
              <Card style={{ height: "100%" }}>
                <Statistic title={`Đang nghỉ hôm nay (${d.scopeLabel})`} value={d.offToday.length} prefix={<UserSwitchOutlined />} suffix="người" />
              </Card>
            </Col>
            <Col xs={24} sm={12} xl={6}>
              <Card hoverable style={{ height: "100%" }} onClick={() => navigate("/thong-bao")}>
                <Statistic title="Thông báo chưa đọc" value={d.unread} prefix={<BellOutlined />} />
              </Card>
            </Col>
            {d.nextHoliday && (
              <Col xs={24} sm={12} xl={6}>
                <Card style={{ height: "100%" }}>
                  <Statistic title="Ngày lễ sắp tới" value={holidayIn === 0 ? "Hôm nay" : `Còn ${holidayIn} ngày`} prefix={<GiftOutlined />} />
                  <Typography.Text type="secondary">{d.nextHoliday.name} · {fmt(d.nextHoliday.date)}</Typography.Text>
                </Card>
              </Col>
            )}
            {d.balances.map((b) => (
              <Col xs={24} sm={12} xl={6} key={b.id}>
                <Card style={{ height: "100%" }}>
                  <Statistic title={`${b.leaveTypeName} – còn lại năm ${d.year}`} value={b.remaining} suffix="ngày" />
                  <Typography.Text type="secondary">Tổng {b.total} · Đã dùng {b.used} · Tạm giữ {b.held}</Typography.Text>
                </Card>
              </Col>
            ))}
          </Row>

          {canApprove && (
            <>
              <Card title="Ngày nghỉ đã duyệt 6 tháng gần đây (theo ngày bắt đầu nghỉ)">
                {d.trend.every((t) => t.days === 0)
                  ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có đơn nghỉ nào được duyệt" />
                  : <Trend data={d.trend} />}
              </Card>
              <Row gutter={[16, 16]}>
                <Col xs={24} lg={12}>
                  <Card title="Ngày nghỉ theo phòng ban (tháng này)" style={{ height: "100%" }}>
                    <Bars rows={d.monthByDept} unit="ngày" empty="Chưa có đơn nghỉ nào được duyệt trong tháng này" />
                  </Card>
                </Col>
                <Col xs={24} lg={12}>
                  <Card title="Ngày nghỉ theo loại nghỉ (tháng này)" style={{ height: "100%" }}>
                    <Bars rows={d.monthByType} unit="ngày" empty="Chưa có đơn nghỉ nào được duyệt trong tháng này" />
                  </Card>
                </Col>
              </Row>
            </>
          )}

          <Card title={`Nghỉ trong tuần này (${d.scopeLabel})`} extra={<a onClick={() => navigate("/lich-nghi")}>Xem lịch</a>}>
            <Table rowKey={(r) => `${r.date}-${r.name}`} size="middle" pagination={false} dataSource={d.week}
              locale={{ emptyText: "Tuần này không có ai nghỉ" }} scroll={{ x: true }}
              columns={[
                { title: "Ngày", dataIndex: "date", width: 150, render: (x) => <span style={x === d.today ? { fontWeight: 600 } : undefined}>{dayLabel(x)}{x === d.today ? " (hôm nay)" : ""}</span> },
                { title: "Nhân viên", dataIndex: "name" },
                ...(user.role === "ADMIN" ? [{ title: "Phòng ban", dataIndex: "departmentName" }] : []),
                { title: "Buổi", dataIndex: "session", width: 110, render: (v) => <Tag>{v === "FULL" ? "Cả ngày" : SESSION_LABEL[v]}</Tag> },
              ]} />
          </Card>

          <Card title="Đơn nghỉ gần đây" extra={<a onClick={() => navigate("/don-cua-toi")}>Xem tất cả</a>}>
            <Table rowKey="id" size="middle" pagination={false} dataSource={d.recent}
              locale={{ emptyText: "Bạn chưa có đơn nghỉ nào" }} scroll={{ x: true }}
              columns={[
                { title: "Mã đơn", dataIndex: "code", render: (v, r) => <a onClick={() => navigate(`/don/${r.id}`)}>{v}</a> },
                { title: "Loại nghỉ", dataIndex: "leaveTypeName" },
                { title: "Thời gian", render: (_, r) => (r.fromDate === r.toDate ? fmt(r.fromDate) : `${fmt(r.fromDate)} – ${fmt(r.toDate)}`) },
                { title: "Số ngày", dataIndex: "days", align: "center" },
                { title: "Trạng thái", dataIndex: "status", render: (s) => <Tag color={REQ_STATUS[s]?.color}>{REQ_STATUS[s]?.text ?? s}</Tag> },
              ]} />
          </Card>
        </>
      )}
    </Space>
  );
}

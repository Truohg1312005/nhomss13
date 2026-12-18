import { useCallback, useEffect, useState } from "react";
import { Card, Col, DatePicker, Input, Row, Select, Space, Statistic, Table, Tag, message } from "antd";
import { CheckCircleOutlined, ClockCircleOutlined, CloseCircleOutlined, CoffeeOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { api, errorMessage } from "../api.js";
import { hm } from "./attendanceShared.jsx";

const STATUS = {
  ON_TIME: { color: "green", text: "Đúng giờ" },
  LATE: { color: "orange", text: "Đi muộn" },
  ABSENT: { color: "red", text: "Vắng" },
  LEAVE: { color: "blue", text: "Nghỉ phép" },
  NOT_YET: { color: "default", text: "Chưa vào ca" },
  OFF: { color: "purple", text: "Ngày nghỉ" },
  NONE: { color: "default", text: "Chưa vào làm" },
};
const ORDER = { ABSENT: 0, LATE: 1, NOT_YET: 2, LEAVE: 3, ON_TIME: 4, OFF: 5, NONE: 6 };

// Điểm danh theo ngày: ai đúng giờ, ai đi muộn, ai vắng trong nhóm nhân viên mình phụ trách
export default function DailyAttendance() {
  const [date, setDate] = useState(dayjs());
  const [filter, setFilter] = useState({ departmentId: undefined, search: "" });
  const [status, setStatus] = useState(undefined);
  const [departments, setDepartments] = useState([]);
  const [data, setData] = useState({ items: [], summary: {}, rules: {} });
  const [loading, setLoading] = useState(false);
  const d = date.format("YYYY-MM-DD");

  const load = useCallback(async () => {
    setLoading(true);
    try { setData((await api.get("/api/attendance/daily", { params: { date: d, ...filter } })).data); }
    catch (e) { message.error(errorMessage(e)); } finally { setLoading(false); }
  }, [d, filter]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api.get("/api/departments").then((r) => setDepartments(r.data)).catch(() => {}); }, []);

  const s = data.summary;
  const items = data.items.filter((i) => !status || i.status === status).sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.code.localeCompare(b.code));

  const columns = [
    { title: "Mã NV", dataIndex: "code", width: 90 },
    { title: "Họ tên", dataIndex: "fullName" },
    { title: "Phòng ban", dataIndex: "departmentName" },
    { title: "Giờ vào", dataIndex: "checkIn", width: 90, align: "center", render: hm },
    { title: "Giờ ra", dataIndex: "checkOut", width: 90, align: "center", render: hm },
    { title: "Trạng thái", width: 190, render: (_, r) => {
      const st = STATUS[r.status];
      return (
        <Space size={[4, 4]} wrap>
          <Tag color={st.color}>{st.text}{r.status === "LATE" ? ` ${r.lateMin} phút` : ""}</Tag>
          {r.early && <Tag color="orange">Về sớm</Tag>}
          {r.leave === 0.5 && r.status !== "LEAVE" && <Tag color="blue">Nghỉ phép nửa ngày</Tag>}
        </Space>
      );
    } },
  ];

  const stat = (title, value, color, icon, key) => (
    <Col xs={12} md={6} lg={4} key={key}>
      <Card size="small" hoverable onClick={() => setStatus(status === key ? undefined : key)}
        style={status === key ? { borderColor: color } : undefined}>
        <Statistic title={title} value={value ?? 0} valueStyle={{ color }} prefix={icon} />
      </Card>
    </Col>
  );

  return (
    <Card title="Điểm danh nhân viên">
      <Space wrap className="filter-bar" style={{ marginBottom: 16 }}>
        <DatePicker allowClear={false} value={date} format="DD/MM/YYYY" onChange={(v) => v && setDate(v)} disabledDate={(x) => x.isAfter(dayjs(), "day")} />
        <Select allowClear placeholder="Phòng ban" style={{ width: 180 }} options={departments.map((x) => ({ value: x.id, label: x.name }))} onChange={(v) => setFilter((f) => ({ ...f, departmentId: v }))} />
        <Select allowClear placeholder="Tất cả trạng thái" style={{ width: 170 }} value={status} onChange={setStatus}
          options={["ON_TIME", "LATE", "ABSENT", "LEAVE", "NOT_YET", "OFF"].map((k) => ({ value: k, label: STATUS[k].text }))} />
        <Input.Search placeholder="Tìm theo tên hoặc mã" allowClear maxLength={100} style={{ width: 240 }} onSearch={(v) => setFilter((f) => ({ ...f, search: v }))} />
      </Space>
      <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
        {stat("Đúng giờ", s.onTime, "#2e8b57", <CheckCircleOutlined />, "ON_TIME")}
        {stat("Đi muộn", s.late, "#d98a00", <ClockCircleOutlined />, "LATE")}
        {stat("Vắng", s.absent, "#c9372c", <CloseCircleOutlined />, "ABSENT")}
        {stat("Nghỉ phép", s.leave, "#1456a0", <CoffeeOutlined />, "LEAVE")}
        {d === data.today && stat("Chưa vào ca", s.notYet, "#64748b", <ClockCircleOutlined />, "NOT_YET")}
      </Row>
      <div style={{ color: "var(--muted)", marginBottom: 12 }}>
        Giờ vào ca {data.rules.start || "08:00"}, đi muộn nếu vào sau {data.rules.lateAfter || "08:15"}. Danh sách gồm nhân viên thuộc phạm vi bạn phụ trách ({s.total ?? 0} người).
      </div>
      <Table rowKey="id" size="middle" loading={loading} dataSource={items} columns={columns} pagination={{ pageSize: 15, hideOnSinglePage: true, showSizeChanger: false }}
        scroll={{ x: 760 }} locale={{ emptyText: "Không có nhân viên nào" }} />
    </Card>
  );
}

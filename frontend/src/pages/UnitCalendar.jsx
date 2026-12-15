import { useEffect, useState } from "react";
import { Alert, Card, DatePicker, Select, Space, Tag, Typography, message } from "antd";
import dayjs from "dayjs";
import { api, errorMessage } from "../api.js";
import { SESSION_LABEL } from "../labels.js";

const HEAD = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật"];

export default function UnitCalendar() {
  const [month, setMonth] = useState(dayjs());
  const [departmentId, setDepartmentId] = useState();
  const [departments, setDepartments] = useState([]);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => { api.get("/api/departments").then((r) => setDepartments(r.data)).catch(() => {}); }, []);

  useEffect(() => {
    setError("");
    api.get("/api/unit-calendar", { params: { year: month.year(), month: month.month() + 1, departmentId } })
      .then((r) => {
        setData(r.data);
        if (departmentId == null) setDepartmentId(r.data.departmentId);
      })
      .catch((e) => { setData(null); setError(errorMessage(e, "Không tải được lịch, vui lòng thử lại")); });
  }, [month, departmentId]);

  const byDate = {};
  (data?.days ?? []).forEach((d) => { byDate[d.date] = d.people; });
  const holidays = {};
  (data?.holidays ?? []).forEach((h) => { holidays[h.holidayDate] = h.name; });

  // Lưới tháng, tuần bắt đầu từ thứ 2
  const first = month.startOf("month");
  const offset = (first.day() + 6) % 7;
  const cells = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= month.daysInMonth(); d++) cells.push(first.date(d));

  return (
    <Card title="Lịch nghỉ đơn vị">
      <Space wrap style={{ marginBottom: 16 }}>
        <DatePicker picker="month" format="MM/YYYY" allowClear={false} value={month} onChange={(v) => v && setMonth(v)} />
        <Select style={{ width: 220 }} placeholder="Phòng ban" value={departmentId}
          options={departments.map((d) => ({ value: d.id, label: d.name }))} onChange={setDepartmentId} />
      </Space>
      {error && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={error} />}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(110px, 1fr))", gap: 4, overflowX: "auto" }}>
        {HEAD.map((h) => (
          <div key={h} className="cal-head">{h}</div>
        ))}
        {cells.map((c, i) => {
          if (!c) return <div key={`e${i}`} />;
          const key = c.format("YYYY-MM-DD");
          const people = byDate[key] ?? [];
          return (
            <div key={key} className={holidays[key] ? "cal-cell holiday" : "cal-cell"}>
              <Typography.Text type="secondary">{c.date()}</Typography.Text>
              {holidays[key] && <div><Tag color="orange" style={{ marginTop: 2 }}>{holidays[key]}</Tag></div>}
              {people.map((p, j) => (
                <div key={j} style={{ fontSize: 12 }}>
                  {p.name}{p.session !== "FULL" ? ` (${SESSION_LABEL[p.session]})` : ""}
                </div>
              ))}
            </div>
          );
        })}
      </div>
      <Typography.Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 0 }}>
        Chỉ hiển thị đơn đã duyệt. Cuối tuần, ngày không làm việc và ngày lễ không tính.
      </Typography.Paragraph>
    </Card>
  );
}

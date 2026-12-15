import { useEffect, useState } from "react";
import { Alert, Button, Card, DatePicker, Select, Space, Table, message } from "antd";
import dayjs from "dayjs";
import { api, errorMessage } from "../api.js";

// Khi tải tệp (blob) mà backend báo lỗi, nội dung lỗi nằm trong blob: đọc ra chữ
async function blobError(err) {
  const d = err?.response?.data;
  if (d instanceof Blob) {
    try { return JSON.parse(await d.text()).message; } catch { /* bỏ qua */ }
  }
  return errorMessage(err);
}

export default function Reports() {
  const [range, setRange] = useState([dayjs().startOf("month"), dayjs()]);
  const [departmentId, setDepartmentId] = useState();
  const [leaveTypeId, setLeaveTypeId] = useState();
  const [departments, setDepartments] = useState([]);
  const [types, setTypes] = useState([]);
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get("/api/departments").then((r) => setDepartments(r.data)).catch(() => {});
    api.get("/api/leave-types").then((r) => setTypes(r.data)).catch(() => {});
  }, []);

  const params = () => ({
    fromDate: range?.[0]?.format("YYYY-MM-DD"),
    toDate: range?.[1]?.format("YYYY-MM-DD"),
    departmentId, leaveTypeId,
  });

  const view = async () => {
    setError("");
    setLoading(true);
    try {
      const { data } = await api.get("/api/reports", { params: params() });
      setReport(data);
    } catch (err) {
      setReport(null);
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const exportExcel = async () => {
    try {
      const res = await api.get("/api/reports/export", { params: params(), responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `BaoCao_${range[0].format("YYYY-MM")}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      message.error(await blobError(err));
    }
  };

  const empCols = [
    { title: "Phòng ban", dataIndex: "department" },
    { title: "Thử việc", dataIndex: "probation", align: "center" },
    { title: "Chính thức", dataIndex: "official", align: "center" },
    { title: "Tạm nghỉ", dataIndex: "onLeave", align: "center" },
    { title: "Đã nghỉ việc", dataIndex: "resigned", align: "center" },
    { title: "Tổng", dataIndex: "total", align: "center" },
  ];
  const leaveCols = report && [
    { title: "Phòng ban", dataIndex: "department" },
    ...report.types.map((t) => ({ title: t.name, align: "center", render: (_, r) => r.byType[t.id] ?? 0 })),
    { title: "Tổng", dataIndex: "total", align: "center" },
  ];

  return (
    <Space direction="vertical" size={16} style={{ display: "flex" }}>
      <Card title="Báo cáo nhân sự và nghỉ phép">
        <Space wrap>
          <DatePicker.RangePicker format="DD/MM/YYYY" allowClear={false} value={range} onChange={setRange} />
          <Select allowClear placeholder="Phòng ban" style={{ width: 200 }} options={departments.map((d) => ({ value: d.id, label: d.name }))} onChange={setDepartmentId} />
          <Select allowClear placeholder="Loại nghỉ" style={{ width: 180 }} options={types.map((t) => ({ value: t.id, label: t.name }))} onChange={setLeaveTypeId} />
          <Button type="primary" loading={loading} onClick={view}>Xem báo cáo</Button>
          <Button onClick={exportExcel}>Xuất Excel</Button>
        </Space>
        {error && <Alert type="error" showIcon style={{ marginTop: 16 }} message={error} />}
      </Card>

      {report && (
        <>
          {!report.hasLeave && <Alert type="info" showIcon message="Không có dữ liệu trong khoảng đã chọn (chưa có đơn nghỉ nào được duyệt)" />}
          <Card title="Nhân viên theo phòng ban và trạng thái">
            <Table rowKey="department" size="middle" pagination={false} dataSource={report.employees} columns={empCols} />
          </Card>
          <Card title="Ngày nghỉ theo phòng ban và loại nghỉ (chỉ đơn Đã duyệt)">
            <Table rowKey="department" size="middle" pagination={false} dataSource={report.leaves} columns={leaveCols} />
          </Card>
        </>
      )}
    </Space>
  );
}

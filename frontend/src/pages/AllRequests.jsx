import { useCallback, useEffect, useState } from "react";
import { Button, Card, DatePicker, Input, Select, Space, Table, Tag, message } from "antd";
import { DownloadOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { api, downloadFile, errorMessage } from "../api.js";
import { REQ_STATUS, REQ_STATUS_OPTIONS, formatRange } from "../labels.js";

// Quản lý / Quản trị: xem toàn bộ đơn nghỉ trong phạm vi của mình, lọc và xuất Excel
export default function AllRequests() {
  const navigate = useNavigate();
  const [data, setData] = useState({ total: 0, items: [] });
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState({});
  const [page, setPage] = useState(1);
  const [types, setTypes] = useState([]);
  const [departments, setDepartments] = useState([]);

  const params = (f) => ({
    search: f.search || undefined, status: f.status, leaveTypeId: f.leaveTypeId, departmentId: f.departmentId,
    fromDate: f.range?.[0]?.format("YYYY-MM-DD"), toDate: f.range?.[1]?.format("YYYY-MM-DD"),
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/api/leave-requests/all", { params: { ...params(filter), page, pageSize: 10 } });
      setData(data);
    } catch (err) {
      message.error(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [filter, page]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    api.get("/api/leave-types").then((r) => setTypes(r.data)).catch(() => {});
    api.get("/api/departments").then((r) => setDepartments(r.data)).catch(() => {});
  }, []);

  const setF = (patch) => { setPage(1); setFilter((f) => ({ ...f, ...patch })); };
  const exportExcel = async () => {
    const err = await downloadFile("/api/leave-requests/export", params(filter), "DonNghi.xlsx");
    if (err) message.error(err);
  };

  const columns = [
    { title: "Mã đơn", dataIndex: "code", width: 100, render: (v, r) => <a onClick={() => navigate(`/don/${r.id}`)}>{v}</a> },
    { title: "Nhân viên", render: (_, r) => `${r.employeeName} (${r.employeeCode})` },
    { title: "Phòng ban", dataIndex: "departmentName" },
    { title: "Loại nghỉ", dataIndex: "leaveTypeName" },
    { title: "Thời gian", render: (_, r) => formatRange(r.fromDate, r.toDate, r.session) },
    { title: "Số ngày", dataIndex: "days", align: "center", width: 90 },
    { title: "Trạng thái", dataIndex: "status", width: 150, render: (s) => <Tag color={REQ_STATUS[s]?.color}>{REQ_STATUS[s]?.text ?? s}</Tag> },
  ];

  return (
    <Card title="Tất cả đơn nghỉ" extra={<Button icon={<DownloadOutlined />} onClick={exportExcel}>Xuất Excel</Button>}>
      <Space wrap className="filter-bar" style={{ marginBottom: 16 }}>
        <Input.Search allowClear placeholder="Tên, mã nhân viên hoặc mã đơn" style={{ width: 260 }} onSearch={(v) => setF({ search: v })} />
        <Select allowClear placeholder="Trạng thái" style={{ width: 170 }} options={REQ_STATUS_OPTIONS} onChange={(v) => setF({ status: v })} />
        <Select allowClear placeholder="Phòng ban" style={{ width: 180 }}
          options={departments.map((d) => ({ value: d.id, label: d.name }))} onChange={(v) => setF({ departmentId: v })} />
        <Select allowClear placeholder="Loại nghỉ" style={{ width: 170 }}
          options={types.map((t) => ({ value: t.id, label: t.name }))} onChange={(v) => setF({ leaveTypeId: v })} />
        <DatePicker.RangePicker format="DD/MM/YYYY" placeholder={["Từ ngày", "Đến ngày"]} onChange={(v) => setF({ range: v })} />
      </Space>
      <Table rowKey="id" loading={loading} dataSource={data.items} columns={columns} scroll={{ x: true }}
        locale={{ emptyText: "Không có đơn nghỉ nào" }}
        pagination={{ current: page, pageSize: 10, total: data.total, showSizeChanger: false, hideOnSinglePage: true, onChange: setPage }} />
    </Card>
  );
}

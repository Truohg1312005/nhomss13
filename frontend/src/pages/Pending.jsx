import { useCallback, useEffect, useState } from "react";
import { Card, Input, Popconfirm, Select, Space, Table, message } from "antd";
import { useNavigate } from "react-router-dom";
import { api, errorMessage } from "../api.js";
import { formatRange } from "../labels.js";
import RejectModal from "../components/RejectModal.jsx";

export default function Pending() {
  const navigate = useNavigate();
  const [data, setData] = useState({ total: 0, items: [] });
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState({ search: "", departmentId: undefined, leaveTypeId: undefined });
  const [page, setPage] = useState(1);
  const [departments, setDepartments] = useState([]);
  const [types, setTypes] = useState([]);
  const [rejecting, setRejecting] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/api/leave-requests/pending", { params: { ...filter, page, pageSize: 10 } });
      setData(data);
    } catch (err) {
      message.error(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [filter, page]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    api.get("/api/departments").then((r) => setDepartments(r.data)).catch(() => {});
    api.get("/api/leave-types").then((r) => setTypes(r.data)).catch(() => {});
  }, []);

  const approve = async (row) => {
    try {
      const { data } = await api.post(`/api/leave-requests/${row.id}/approve`, {});
      message.success(data.message);
    } catch (err) {
      message.error(errorMessage(err));
    }
    load();
  };

  const setF = (patch) => { setPage(1); setFilter((f) => ({ ...f, ...patch })); };

  const columns = [
    { title: "Mã đơn", dataIndex: "code", width: 100 },
    { title: "Nhân viên", dataIndex: "employeeName" },
    { title: "Phòng ban", dataIndex: "departmentName" },
    { title: "Loại nghỉ", dataIndex: "leaveTypeName" },
    { title: "Thời gian", render: (_, r) => formatRange(r.fromDate, r.toDate, r.session) },
    { title: "Số ngày", dataIndex: "days", align: "center", width: 90 },
    { title: "Cấp xử lý", align: "center", width: 100, render: (_, r) => `${r.currentLevel}/${r.totalLevels}` },
    {
      title: "", width: 190,
      render: (_, r) => (
        <Space>
          <a onClick={() => navigate(`/don/${r.id}`)}>Xem</a>
          <Popconfirm title="Duyệt đơn này?" okText="Duyệt" cancelText="Hủy" onConfirm={() => approve(r)}><a>Duyệt</a></Popconfirm>
          <a className="danger-link" onClick={() => setRejecting(r)}>Từ chối</a>
        </Space>
      ),
    },
  ];

  return (
    <Card title="Đơn chờ duyệt">
      <Space wrap className="filter-bar" style={{ marginBottom: 16 }}>
        <Input.Search placeholder="Tìm theo tên nhân viên hoặc mã đơn" allowClear maxLength={100} style={{ width: 300 }}
          onSearch={(v) => setF({ search: v })} />
        <Select allowClear placeholder="Phòng ban" style={{ width: 180 }}
          options={departments.map((d) => ({ value: d.id, label: d.name }))} onChange={(v) => setF({ departmentId: v })} />
        <Select allowClear placeholder="Loại nghỉ" style={{ width: 180 }}
          options={types.map((t) => ({ value: t.id, label: t.name }))} onChange={(v) => setF({ leaveTypeId: v })} />
      </Space>
      <Table rowKey="id" loading={loading} dataSource={data.items} columns={columns}
        locale={{ emptyText: "Không có đơn nào đang chờ bạn duyệt" }}
        pagination={{ current: page, pageSize: 10, total: data.total, showSizeChanger: false, hideOnSinglePage: true, onChange: setPage }} />
      {rejecting && <RejectModal request={rejecting} onClose={() => setRejecting(null)} onDone={() => { setRejecting(null); load(); }} />}
    </Card>
  );
}

import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, Form, Input, Modal, Popconfirm, Space, Table, message } from "antd";
import { api, errorMessage } from "../api.js";
import { fmtD } from "./Overtime.jsx";

export default function OvertimeApprove() {
  const [data, setData] = useState({ total: 0, items: [] });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [rejecting, setRejecting] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try { setData((await api.get("/api/overtime/pending", { params: { page, pageSize: 10, search: search || undefined } })).data); }
    catch (e) { message.error(errorMessage(e)); } finally { setLoading(false); }
  }, [page, search]);
  useEffect(() => { load(); }, [load]);

  const approve = async (r) => {
    try { message.success((await api.post(`/api/overtime/${r.id}/approve`, {})).data.message); } catch (e) { message.error(errorMessage(e)); }
    load();
  };
  const reject = async (v) => {
    setError("");
    try {
      message.success((await api.post(`/api/overtime/${rejecting.id}/reject`, { note: v.note })).data.message);
      setRejecting(null); load();
    } catch (e) { setError(errorMessage(e)); }
  };

  const columns = [
    { title: "Mã", dataIndex: "code", width: 90 },
    { title: "Nhân viên", render: (_, r) => `${r.employeeName} (${r.employeeCode})` },
    { title: "Phòng ban", dataIndex: "departmentName" },
    { title: "Ngày làm thêm", dataIndex: "workDate", render: fmtD, width: 130 },
    { title: "Số giờ", dataIndex: "hours", align: "center", width: 80 },
    { title: "Chấm công", dataIndex: "attendanceHours", align: "center", width: 100, render: (v) => (v == null ? "—" : `${v} giờ`) },
    { title: "Nghỉ bù", dataIndex: "credit", align: "center", width: 90, render: (v) => `${v} ngày` },
    { title: "Công việc", dataIndex: "reason", ellipsis: true },
    { title: "", width: 150, render: (_, r) => (
      <Space>
        <Popconfirm title={`Duyệt và cộng ${r.credit} ngày nghỉ bù?`} okText="Duyệt" cancelText="Hủy" onConfirm={() => approve(r)}><a>Duyệt</a></Popconfirm>
        <a className="danger-link" onClick={() => { setError(""); setRejecting(r); }}>Từ chối</a>
      </Space>) },
  ];

  return (
    <Card title="Duyệt làm thêm giờ">
      <Input.Search allowClear placeholder="Tìm theo tên, mã nhân viên, mã đăng ký" style={{ maxWidth: 360, marginBottom: 16 }}
        onSearch={(v) => { setPage(1); setSearch(v); }} />
      <Table rowKey="id" loading={loading} dataSource={data.items} columns={columns} scroll={{ x: 1000 }}
        locale={{ emptyText: "Không có đăng ký nào đang chờ bạn duyệt" }}
        pagination={{ current: page, pageSize: 10, total: data.total, showSizeChanger: false, hideOnSinglePage: true, onChange: setPage }} />
      <Modal open={!!rejecting} title="Từ chối đăng ký làm thêm" footer={null} onCancel={() => setRejecting(null)} destroyOnClose>
        {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 12 }} />}
        <Form layout="vertical" onFinish={reject}>
          <Form.Item label="Lý do từ chối" name="note" rules={[{ required: true, message: "Vui lòng nhập lý do" }]}><Input.TextArea rows={3} maxLength={500} showCount /></Form.Item>
          <Button type="primary" danger htmlType="submit" block>Từ chối</Button>
        </Form>
      </Modal>
    </Card>
  );
}

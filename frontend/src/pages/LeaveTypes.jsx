import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, Checkbox, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Table, Typography, message } from "antd";
import { api, errorMessage } from "../api.js";

function LeaveTypeCard({ types, reload }) {
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  const save = async () => {
    const v = await form.validateFields().catch(() => null);
    if (!v) return;
    const body = { ...v, isPaid: !!v.isPaid, hasOwnBalance: !!v.hasOwnBalance };
    setSaving(true);
    setError("");
    try {
      const { data } = editing.id ? await api.put(`/api/leave-types/${editing.id}`, body) : await api.post("/api/leave-types", body);
      message.success(data.message);
      setEditing(null);
      reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row) => {
    try {
      const { data } = await api.delete(`/api/leave-types/${row.id}`);
      message.success(data.message);
      reload();
    } catch (err) {
      message.error(errorMessage(err));
    }
  };

  const yesNo = (v) => (v ? "Có" : "Không");
  const columns = [
    { title: "Tên loại nghỉ", dataIndex: "name" },
    { title: "Số ngày/năm", dataIndex: "daysPerYear", width: 130, align: "center" },
    { title: "Có lương", dataIndex: "isPaid", width: 100, align: "center", render: yesNo },
    { title: "Tính số dư riêng", dataIndex: "hasOwnBalance", width: 150, align: "center", render: yesNo },
    {
      title: "", width: 120,
      render: (_, row) => (
        <Space>
          <a onClick={() => { setError(""); setEditing(row); }}>Sửa</a>
          <Popconfirm title={`Xóa loại nghỉ "${row.name}"?`} okText="Xóa" cancelText="Hủy" onConfirm={() => remove(row)}>
            <a className="danger-link">Xóa</a>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Card title="Loại nghỉ" extra={<Button type="primary" onClick={() => { setError(""); setEditing({ daysPerYear: 0, isPaid: true, hasOwnBalance: true }); }}>+ Thêm loại nghỉ</Button>}>
      <Table rowKey="id" size="middle" dataSource={types} columns={columns} pagination={false} />
      <Modal title={editing?.id ? "Sửa loại nghỉ" : "Thêm loại nghỉ"} open={!!editing} onCancel={() => setEditing(null)}
        onOk={save} okText="Lưu" cancelText="Hủy" confirmLoading={saving} destroyOnClose>
        {error && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={error} />}
        <Form form={form} layout="vertical" initialValues={editing ?? {}}>
          <Form.Item label="Tên loại nghỉ" name="name" rules={[{ required: true, message: "Vui lòng nhập tên loại nghỉ" }]}>
            <Input maxLength={100} />
          </Form.Item>
          <Form.Item label="Số ngày mỗi năm" name="daysPerYear" extra="Từ 0 đến 365, bội của 0,5. Chỉ áp dụng cho số phép tạo sau này.">
            <InputNumber min={0} max={365} step={0.5} style={{ width: 160 }} />
          </Form.Item>
          <Form.Item name="isPaid" valuePropName="checked"><Checkbox>Có lương</Checkbox></Form.Item>
          <Form.Item name="hasOwnBalance" valuePropName="checked"><Checkbox>Tính số dư riêng (trừ vào số phép của nhân viên)</Checkbox></Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}

function BalanceCard({ types }) {
  const [data, setData] = useState({ total: 0, items: [], year: new Date().getFullYear() });
  const [loading, setLoading] = useState(false);
  const [leaveTypeId, setLeaveTypeId] = useState();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [adjusting, setAdjusting] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  const withBalance = types.filter((t) => t.hasOwnBalance);
  useEffect(() => {
    if (leaveTypeId == null && withBalance.length > 0) setLeaveTypeId(withBalance[0].id);
  }, [withBalance, leaveTypeId]);

  const load = useCallback(async () => {
    if (leaveTypeId == null) return;
    setLoading(true);
    try {
      const { data } = await api.get("/api/balances", { params: { leaveTypeId, search, page, pageSize: 10 } });
      setData(data);
    } catch (err) {
      message.error(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [leaveTypeId, search, page]);
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    const v = await form.validateFields().catch(() => null);
    if (!v) return;
    setSaving(true);
    setError("");
    try {
      const { data: res } = await api.post(`/api/balances/${adjusting.id}/adjust`, v);
      message.success(res.message);
      setAdjusting(null);
      load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { title: "Mã NV", dataIndex: "code", width: 100 },
    { title: "Họ tên", dataIndex: "fullName" },
    { title: "Tổng", dataIndex: "total", align: "center", width: 90 },
    { title: "Đã dùng", dataIndex: "used", align: "center", width: 100 },
    { title: "Tạm giữ", dataIndex: "held", align: "center", width: 100 },
    { title: "Còn lại", dataIndex: "remaining", align: "center", width: 100 },
    { title: "", width: 150, render: (_, row) => <a onClick={() => { setError(""); setAdjusting(row); }}>Điều chỉnh số phép</a> },
  ];

  return (
    <Card title={`Số phép nhân viên năm ${data.year}`}>
      <Space wrap className="filter-bar" style={{ marginBottom: 16 }}>
        <Select style={{ width: 200 }} value={leaveTypeId} placeholder="Loại nghỉ"
          options={withBalance.map((t) => ({ value: t.id, label: t.name }))} onChange={(v) => { setPage(1); setLeaveTypeId(v); }} />
        <Input.Search placeholder="Tìm theo tên hoặc mã nhân viên" allowClear maxLength={100} style={{ width: 280 }}
          onSearch={(v) => { setPage(1); setSearch(v); }} />
      </Space>
      <Table rowKey="id" loading={loading} dataSource={data.items} columns={columns}
        locale={{ emptyText: "Không tìm thấy nhân viên phù hợp" }}
        pagination={{ current: page, pageSize: 10, total: data.total, showSizeChanger: false, hideOnSinglePage: true, onChange: setPage }} />

      <Modal title="Điều chỉnh số phép" open={!!adjusting} onCancel={() => setAdjusting(null)}
        onOk={save} okText="Lưu" cancelText="Hủy" confirmLoading={saving} destroyOnClose>
        {error && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={error} />}
        <Typography.Paragraph>
          Nhân viên: <b>{adjusting?.code} - {adjusting?.fullName}</b><br />
          Loại nghỉ: <b>{adjusting?.leaveTypeName}</b><br />
          Số phép hiện tại: <b>{adjusting?.total}</b> (đã dùng {adjusting?.used}, tạm giữ {adjusting?.held})
        </Typography.Paragraph>
        <Form form={form} layout="vertical" initialValues={{ newTotal: adjusting?.total }}>
          <Form.Item label="Số phép mới (ngày)" name="newTotal" rules={[{ required: true, message: "Vui lòng nhập số phép mới" }]}>
            <InputNumber min={0} max={365} step={0.5} style={{ width: 160 }} />
          </Form.Item>
          <Form.Item label="Lý do điều chỉnh" name="reason" rules={[{ required: true, message: "Vui lòng nhập lý do điều chỉnh" }]}>
            <Input.TextArea rows={3} maxLength={500} showCount />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}

export default function LeaveTypes() {
  const [types, setTypes] = useState([]);
  const reload = useCallback(() => {
    api.get("/api/leave-types").then((r) => setTypes(r.data)).catch((e) => message.error(errorMessage(e)));
  }, []);
  useEffect(() => { reload(); }, [reload]);

  return (
    <Space direction="vertical" size={16} style={{ display: "flex" }}>
      <LeaveTypeCard types={types} reload={reload} />
      <BalanceCard types={types} />
    </Space>
  );
}

import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, Form, InputNumber, Modal, Popconfirm, Select, Space, Table, message } from "antd";
import { api, errorMessage } from "../api.js";
import { APPROVER_OPTIONS, APPROVER_ROLE } from "../labels.js";

export default function ApprovalConfig() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/api/approval-rules");
      setRows(data);
    } catch (err) {
      message.error(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    const v = await form.validateFields().catch(() => null);
    if (!v) return;
    setSaving(true);
    setError("");
    try {
      const { data } = editing.id ? await api.put(`/api/approval-rules/${editing.id}`, v) : await api.post("/api/approval-rules", v);
      message.success(data.message);
      setEditing(null);
      load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row) => {
    try {
      const { data } = await api.delete(`/api/approval-rules/${row.id}`);
      message.success(data.message);
      load();
    } catch (err) {
      message.error(errorMessage(err));
    }
  };

  const columns = [
    { title: "Số ngày nghỉ", render: (_, r) => `${r.fromDays} – ${r.toDays} ngày` },
    { title: "Số cấp", dataIndex: "levels", align: "center", width: 90 },
    { title: "Người duyệt cấp 1", dataIndex: "approver1", render: (v) => APPROVER_ROLE[v] ?? v },
    { title: "Người duyệt cấp 2", dataIndex: "approver2", render: (v) => (v ? APPROVER_ROLE[v] ?? v : "—") },
    {
      title: "", width: 120,
      render: (_, row) => (
        <Space>
          <a onClick={() => { setError(""); setEditing(row); }}>Sửa</a>
          <Popconfirm title="Xóa quy tắc này?" okText="Xóa" cancelText="Hủy" onConfirm={() => remove(row)}>
            <a className="danger-link">Xóa</a>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Card title="Cấu hình phê duyệt" extra={<Button type="primary" onClick={() => { setError(""); setEditing({ levels: 1, approver1: "DIRECT_MANAGER" }); }}>+ Thêm quy tắc</Button>}>
      <Alert type="warning" showIcon style={{ marginBottom: 16 }}
        message="Cấu hình mới chỉ áp dụng cho đơn tạo sau khi lưu. Người duyệt phải khác người nộp đơn; nếu không có quản lý trực tiếp hợp lệ, đơn chuyển cho Quản trị. Đơn có số ngày nằm giữa các khoảng (ví dụ 2,5 ngày) dùng quy tắc liền trước." />
      <Table rowKey="id" loading={loading} dataSource={rows} columns={columns} pagination={false} />

      <Modal title={editing?.id ? "Sửa quy tắc phê duyệt" : "Thêm quy tắc phê duyệt"} open={!!editing} onCancel={() => setEditing(null)}
        onOk={save} okText="Lưu quy tắc" cancelText="Hủy" confirmLoading={saving} destroyOnClose>
        {error && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={error} />}
        <Form form={form} layout="vertical" initialValues={editing ?? {}}>
          <Space size={16}>
            <Form.Item label="Từ số ngày" name="fromDays" rules={[{ required: true, message: "Vui lòng nhập số ngày bắt đầu" }]}>
              <InputNumber min={0} max={365} step={0.5} style={{ width: 140 }} />
            </Form.Item>
            <Form.Item label="Đến số ngày" name="toDays" rules={[{ required: true, message: "Vui lòng nhập số ngày kết thúc" }]}>
              <InputNumber min={0} max={365} step={0.5} style={{ width: 140 }} />
            </Form.Item>
          </Space>
          <Form.Item label="Số cấp duyệt" name="levels">
            <Select options={[{ value: 1, label: "1 cấp" }, { value: 2, label: "2 cấp" }]} />
          </Form.Item>
          <Form.Item label="Người duyệt cấp 1" name="approver1"><Select options={APPROVER_OPTIONS} /></Form.Item>
          <Form.Item noStyle shouldUpdate={(a, b) => a.levels !== b.levels}>
            {({ getFieldValue }) =>
              getFieldValue("levels") === 2 && (
                <Form.Item label="Người duyệt cấp 2" name="approver2" rules={[{ required: true, message: "Vui lòng chọn người duyệt cấp 2" }]}>
                  <Select options={APPROVER_OPTIONS} />
                </Form.Item>
              )
            }
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}

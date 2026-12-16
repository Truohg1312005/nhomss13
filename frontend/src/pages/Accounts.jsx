import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, Form, Input, Modal, Popconfirm, Select, Space, Table, Tag, Typography, message } from "antd";
import { api, errorMessage } from "../api.js";
import { ACC_STATUS, ACC_STATUS_OPTIONS, ROLE_OPTIONS } from "../labels.js";

export default function Accounts() {
  const [data, setData] = useState({ total: 0, items: [] });
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState({ search: "", role: undefined, status: undefined });
  const [page, setPage] = useState(1);
  const [people, setPeople] = useState([]);

  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [tempShown, setTempShown] = useState(null); // { username, password }
  const [form] = Form.useForm();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/api/accounts", { params: { ...filter, page, pageSize: 10 } });
      setData(data);
    } catch (err) {
      message.error(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [filter, page]);
  useEffect(() => { load(); }, [load]);

  const loadPeople = () => api.get("/api/employees/options").then((r) => setPeople(r.data)).catch(() => {});
  useEffect(() => { loadPeople(); }, []);

  const setF = (patch) => { setPage(1); setFilter((f) => ({ ...f, ...patch })); };

  const save = async () => {
    const v = await form.validateFields().catch(() => null);
    if (!v) return;
    setSaving(true);
    setError("");
    try {
      if (editing.id) {
        const { data } = await api.put(`/api/accounts/${editing.id}`, v);
        message.success(data.message);
      } else {
        const { data } = await api.post("/api/accounts", v);
        message.success(data.message);
        setTempShown({ username: v.username, password: data.tempPassword });
      }
      setEditing(null);
      load();
      loadPeople();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const act = async (row, action) => {
    try {
      const { data } = await api.post(`/api/accounts/${row.id}/${action}`, {});
      message.success(data.message);
      if (data.tempPassword) setTempShown({ username: row.username, password: data.tempPassword });
      load();
    } catch (err) {
      message.error(errorMessage(err));
    }
  };

  const columns = [
    { title: "Mã NV", dataIndex: "code", width: 100 },
    { title: "Họ tên", dataIndex: "fullName" },
    { title: "Tên đăng nhập", dataIndex: "username" },
    { title: "Vai trò", dataIndex: "role", render: (r) => ROLE_OPTIONS.find((o) => o.value === r)?.label ?? r },
    { title: "2FA", dataIndex: "twoFactor", width: 80, render: (v) => (v ? <Tag color="green">Đã bật</Tag> : <Tag>Chưa</Tag>) },
    {
      title: "Trạng thái", dataIndex: "status", width: 120,
      render: (s) => <Tag color={ACC_STATUS[s]?.color}>{ACC_STATUS[s]?.text ?? s}</Tag>,
    },
    {
      title: "", width: 340,
      render: (_, row) => (
        <Space>
          <a onClick={() => { setError(""); setEditing(row); }}>Sửa</a>
          {row.status === "ACTIVE" ? (
            <Popconfirm title="Khóa tài khoản này?" okText="Khóa" cancelText="Hủy" onConfirm={() => act(row, "lock")}>
              <a>Khóa</a>
            </Popconfirm>
          ) : (
            <Popconfirm title="Mở khóa tài khoản này?" okText="Mở khóa" cancelText="Hủy" onConfirm={() => act(row, "unlock")}>
              <a>Mở khóa</a>
            </Popconfirm>
          )}
          <Popconfirm title="Cấp mật khẩu tạm mới cho tài khoản này?" okText="Cấp" cancelText="Hủy" onConfirm={() => act(row, "reset-password")}>
            <a>Cấp MK tạm</a>
          </Popconfirm>
          {row.twoFactor && (
            <Popconfirm title="Tắt xác thực 2 lớp của tài khoản này?" okText="Tắt 2FA" cancelText="Hủy" onConfirm={() => act(row, "reset-2fa")}>
              <a>Tắt 2FA</a>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  const genTemp = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
    let s = "";
    for (let i = 0; i < 9; i++) s += chars[Math.floor(Math.random() * chars.length)];
    form.setFieldValue("tempPassword", `${s}@1`);
  };

  return (
    <Card title="Tài khoản" extra={<Button type="primary" onClick={() => { setError(""); setEditing({ role: "EMPLOYEE", status: "ACTIVE" }); }}>+ Tạo tài khoản</Button>}>
      <Space wrap className="filter-bar" style={{ marginBottom: 16 }}>
        <Input.Search placeholder="Tìm theo tên đăng nhập hoặc mã nhân viên" allowClear maxLength={100} style={{ width: 320 }}
          onSearch={(v) => setF({ search: v })} />
        <Select allowClear placeholder="Vai trò" style={{ width: 150 }} options={ROLE_OPTIONS} onChange={(v) => setF({ role: v })} />
        <Select allowClear placeholder="Trạng thái" style={{ width: 150 }} options={ACC_STATUS_OPTIONS} onChange={(v) => setF({ status: v })} />
      </Space>

      <Table rowKey="id" loading={loading} dataSource={data.items} columns={columns}
        locale={{ emptyText: "Không tìm thấy tài khoản phù hợp" }}
        pagination={{ current: page, pageSize: 10, total: data.total, showSizeChanger: false, hideOnSinglePage: true, onChange: setPage }} />

      <Modal title={editing?.id ? "Sửa tài khoản" : "Tạo tài khoản"} open={!!editing} onCancel={() => setEditing(null)}
        onOk={save} okText="Lưu" cancelText="Hủy" confirmLoading={saving} destroyOnClose>
        {error && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={error} />}
        <Form form={form} layout="vertical" initialValues={editing ?? {}}>
          <Form.Item label="Mã nhân viên" name="employeeId" rules={[{ required: !editing?.id, message: "Vui lòng chọn mã nhân viên" }]}>
            <Select showSearch optionFilterProp="label" disabled={!!editing?.id} placeholder="Chọn nhân viên đã có hồ sơ"
              options={people.map((p) => ({ value: p.id, label: `${p.code} - ${p.fullName}${p.hasAccount ? " (đã có tài khoản)" : ""}`, disabled: p.hasAccount && p.id !== editing?.employeeId }))} />
          </Form.Item>
          <Form.Item label="Tên đăng nhập" name="username" rules={[{ required: !editing?.id, message: "Vui lòng nhập tên đăng nhập" }]}>
            <Input maxLength={50} disabled={!!editing?.id} />
          </Form.Item>
          <Form.Item label="Vai trò" name="role"><Select options={ROLE_OPTIONS} /></Form.Item>
          <Form.Item label="Trạng thái tài khoản" name="status"><Select options={ACC_STATUS_OPTIONS} /></Form.Item>
          {!editing?.id && (
            <>
              <Form.Item label="Mật khẩu tạm" name="tempPassword" extra="Để trống thì hệ thống tự sinh mật khẩu tạm.">
                <Input.Password addonAfter={<a onClick={genTemp}>Cấp mật khẩu tạm</a>} />
              </Form.Item>
              <Alert type="warning" showIcon message="Người dùng phải đổi mật khẩu tạm ở lần đăng nhập đầu." />
            </>
          )}
        </Form>
      </Modal>

      <Modal title="Mật khẩu tạm" open={!!tempShown} onCancel={() => setTempShown(null)} onOk={() => setTempShown(null)}
        cancelButtonProps={{ style: { display: "none" } }} okText="Đã lưu lại">
        <Typography.Paragraph>Tài khoản: <b>{tempShown?.username}</b></Typography.Paragraph>
        <Typography.Paragraph>Mật khẩu tạm: <Typography.Text code copyable>{tempShown?.password}</Typography.Text></Typography.Paragraph>
        <Alert type="warning" showIcon message="Mật khẩu chỉ hiển thị một lần, hãy chuyển cho người dùng. Họ phải đổi khi đăng nhập." />
      </Modal>
    </Card>
  );
}

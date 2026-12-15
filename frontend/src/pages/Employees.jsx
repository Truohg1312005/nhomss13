import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, DatePicker, Form, Input, Modal, Select, Space, Table, Tag, message } from "antd";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import { DownloadOutlined } from "@ant-design/icons";
import { api, downloadFile, errorMessage } from "../api.js";
import { useAuth } from "../auth.jsx";
import { EMP_STATUS, EMP_STATUS_OPTIONS, GENDER_OPTIONS } from "../labels.js";

export default function Employees() {
  const { user } = useAuth();
  const isAdmin = user.role === "ADMIN";
  const navigate = useNavigate();

  const [data, setData] = useState({ total: 0, items: [] });
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState({ search: "", departmentId: undefined, positionId: undefined, status: undefined });
  const [page, setPage] = useState(1);
  const [departments, setDepartments] = useState([]);
  const [positions, setPositions] = useState([]);
  const [people, setPeople] = useState([]);

  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/api/employees", { params: { ...filter, page, pageSize: 10 } });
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
    api.get("/api/positions").then((r) => setPositions(r.data)).catch(() => {});
    if (isAdmin) api.get("/api/employees/options").then((r) => setPeople(r.data)).catch(() => {});
  }, [isAdmin]);

  const openForm = async (row) => {
    setError("");
    if (!row) { setEditing({ status: "OFFICIAL" }); return; }
    try {
      const { data } = await api.get(`/api/employees/${row.id}`);
      setEditing({
        ...data,
        birthDate: data.birthDate ? dayjs(data.birthDate) : null,
        startDate: data.startDate ? dayjs(data.startDate) : null,
      });
    } catch (err) {
      message.error(errorMessage(err));
    }
  };

  const save = async () => {
    const v = await form.validateFields().catch(() => null);
    if (!v) return;
    const body = {
      ...v,
      birthDate: v.birthDate ? v.birthDate.format("YYYY-MM-DD") : null,
      startDate: v.startDate ? v.startDate.format("YYYY-MM-DD") : null,
    };
    setSaving(true);
    setError("");
    try {
      const { data } = editing.id
        ? await api.put(`/api/employees/${editing.id}`, body)
        : await api.post("/api/employees", body);
      message.success(data.message);
      setEditing(null);
      load();
      api.get("/api/employees/options").then((r) => setPeople(r.data)).catch(() => {});
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const setF = (patch) => { setPage(1); setFilter((f) => ({ ...f, ...patch })); };

  const columns = [
    { title: "Mã NV", dataIndex: "code", width: 100 },
    { title: "Họ tên", dataIndex: "fullName" },
    { title: "Phòng ban", dataIndex: "departmentName" },
    { title: "Chức vụ", dataIndex: "positionName" },
    {
      title: "Trạng thái", dataIndex: "status", width: 130,
      render: (s) => <Tag color={EMP_STATUS[s]?.color}>{EMP_STATUS[s]?.text ?? s}</Tag>,
    },
    {
      title: "", width: 120,
      render: (_, row) => (
        <Space>
          <a onClick={() => navigate(`/ho-so-ca-nhan?id=${row.id}`)}>Xem</a>
          {isAdmin && <a onClick={() => openForm(row)}>Sửa</a>}
        </Space>
      ),
    },
  ];

  return (
    <Card title="Danh sách nhân viên" extra={
      <Space>
        <Button icon={<DownloadOutlined />} onClick={async () => {
          const err = await downloadFile("/api/employees/export", { ...filter }, "DanhSachNhanVien.xlsx");
          if (err) message.error(err);
        }}>Xuất Excel</Button>
        {isAdmin && <Button type="primary" onClick={() => openForm()}>+ Thêm hồ sơ</Button>}
      </Space>}>
      <Space wrap className="filter-bar" style={{ marginBottom: 16 }}>
        <Input.Search placeholder="Tìm theo tên hoặc mã nhân viên" allowClear maxLength={100} style={{ width: 280 }}
          onSearch={(v) => setF({ search: v })} />
        <Select allowClear placeholder="Phòng ban" style={{ width: 180 }} value={filter.departmentId}
          options={departments.map((d) => ({ value: d.id, label: d.name }))} onChange={(v) => setF({ departmentId: v })} />
        <Select allowClear placeholder="Chức vụ" style={{ width: 180 }} value={filter.positionId}
          options={positions.map((p) => ({ value: p.id, label: p.name }))} onChange={(v) => setF({ positionId: v })} />
        <Select allowClear placeholder="Trạng thái" style={{ width: 160 }} value={filter.status}
          options={EMP_STATUS_OPTIONS} onChange={(v) => setF({ status: v })} />
      </Space>

      <Table rowKey="id" loading={loading} dataSource={data.items} columns={columns}
        locale={{ emptyText: "Không tìm thấy hồ sơ phù hợp" }}
        pagination={{ current: page, pageSize: 10, total: data.total, showSizeChanger: false, hideOnSinglePage: true, onChange: setPage }} />

      <Modal title={editing?.id ? "Sửa hồ sơ nhân viên" : "Thêm hồ sơ nhân viên"} open={!!editing} width={680}
        onCancel={() => setEditing(null)} onOk={save} okText="Lưu" cancelText="Hủy" confirmLoading={saving} destroyOnClose>
        {error && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={error} />}
        <Form form={form} layout="vertical" initialValues={editing ?? {}}>
          <Space align="start" size={16} wrap style={{ display: "flex" }}>
            <Form.Item label="Mã nhân viên" name="code" rules={[{ required: true, message: "Vui lòng nhập mã nhân viên" }]}>
              <Input maxLength={20} style={{ width: 200 }} />
            </Form.Item>
            <Form.Item label="Họ và tên" name="fullName" rules={[{ required: true, message: "Vui lòng nhập họ và tên" }]}>
              <Input maxLength={100} style={{ width: 380 }} />
            </Form.Item>
          </Space>
          <Space align="start" size={16} wrap style={{ display: "flex" }}>
            <Form.Item label="Ngày sinh" name="birthDate">
              <DatePicker format="DD/MM/YYYY" style={{ width: 200 }} disabledDate={(d) => d.isAfter(dayjs(), "day")} />
            </Form.Item>
            <Form.Item label="Giới tính" name="gender">
              <Select allowClear options={GENDER_OPTIONS} style={{ width: 160 }} />
            </Form.Item>
            <Form.Item label="Số điện thoại" name="phone">
              <Input maxLength={10} style={{ width: 200 }} />
            </Form.Item>
          </Space>
          <Form.Item label="Email" name="email" rules={[{ required: true, message: "Email không hợp lệ" }]}>
            <Input maxLength={100} />
          </Form.Item>
          <Space align="start" size={16} wrap style={{ display: "flex" }}>
            <Form.Item label="Phòng ban" name="departmentId" rules={[{ required: true, message: "Vui lòng chọn phòng ban" }]}>
              <Select style={{ width: 200 }} options={departments.map((d) => ({ value: d.id, label: d.name }))} />
            </Form.Item>
            <Form.Item label="Chức vụ" name="positionId" rules={[{ required: true, message: "Vui lòng chọn chức vụ" }]}>
              <Select style={{ width: 200 }} options={positions.map((p) => ({ value: p.id, label: p.name }))} />
            </Form.Item>
            <Form.Item label="Quản lý trực tiếp" name="managerId">
              <Select allowClear showSearch optionFilterProp="label" style={{ width: 200 }}
                options={people.filter((p) => p.id !== editing?.id).map((p) => ({ value: p.id, label: `${p.code} - ${p.fullName}` }))} />
            </Form.Item>
          </Space>
          <Space align="start" size={16} wrap style={{ display: "flex" }}>
            <Form.Item label="Ngày vào làm" name="startDate" rules={[{ required: true, message: "Vui lòng chọn ngày vào làm" }]}>
              <DatePicker format="DD/MM/YYYY" style={{ width: 200 }} disabledDate={(d) => d.isAfter(dayjs(), "day")} />
            </Form.Item>
            <Form.Item label="Trạng thái làm việc" name="status">
              <Select options={EMP_STATUS_OPTIONS} style={{ width: 200 }} />
            </Form.Item>
          </Space>
          <Alert type="info" showIcon message="Chọn “Đã nghỉ việc” sẽ khóa tài khoản của nhân viên, lịch sử đơn và công được giữ nguyên." />
        </Form>
      </Modal>
    </Card>
  );
}

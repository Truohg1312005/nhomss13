import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, Col, Form, Input, Modal, Popconfirm, Row, Select, Space, Table, message } from "antd";
import { api, errorMessage } from "../api.js";

// Bảng danh mục dùng chung cho Phòng ban và Chức vụ
function CatalogTable({ title, url, noun, withManager, managers }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null); // null: đóng; {}: thêm; {id,...}: sửa
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get(url);
      setRows(data);
    } catch (err) {
      message.error(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [url]);
  useEffect(() => { load(); }, [load]);

  const open = (row) => { setError(""); setEditing(row ?? {}); };

  const save = async () => {
    const values = await form.validateFields().catch(() => null);
    if (!values) return;
    setSaving(true);
    setError("");
    try {
      const { data } = editing.id
        ? await api.put(`${url}/${editing.id}`, values)
        : await api.post(url, values);
      message.success(editing.id ? "Đã cập nhật" : data.message);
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
      const { data } = await api.delete(`${url}/${row.id}`);
      message.success(data.message);
      load();
    } catch (err) {
      message.error(errorMessage(err));
    }
  };

  const columns = [
    { title: "Tên", dataIndex: "name" },
    ...(withManager ? [{ title: "Trưởng phòng", dataIndex: "managerName", render: (v) => v ?? "—" }] : []),
    { title: "Số nhân viên", dataIndex: "employeeCount", width: 130, align: "center" },
    {
      title: "", width: 150,
      render: (_, row) => (
        <Space>
          <a onClick={() => open(row)}>Sửa</a>
          <Popconfirm title={`Xóa ${noun} "${row.name}"?`} okText="Xóa" cancelText="Hủy" onConfirm={() => remove(row)}>
            <a className="danger-link">Xóa</a>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Card title={title} extra={<Button type="primary" onClick={() => open()}>+ Thêm {noun}</Button>}>
      <Table rowKey="id" size="middle" loading={loading} dataSource={rows} columns={columns}
        pagination={false} locale={{ emptyText: "Chưa có dữ liệu" }} />
      <Modal title={editing?.id ? `Sửa ${noun}` : `Thêm ${noun}`} open={!!editing} onCancel={() => setEditing(null)}
        onOk={save} okText="Lưu" cancelText="Hủy" confirmLoading={saving} destroyOnClose>
        {error && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={error} />}
        <Form form={form} layout="vertical" initialValues={editing ?? {}}>
          <Form.Item label={`Tên ${noun}`} name="name" rules={[{ required: true, message: "Vui lòng nhập tên" }]}>
            <Input maxLength={100} />
          </Form.Item>
          {withManager && (
            <>
              <Form.Item label="Mô tả" name="description"><Input maxLength={255} /></Form.Item>
              <Form.Item label="Trưởng phòng" name="managerId">
                <Select allowClear showSearch optionFilterProp="label" placeholder="Chọn trưởng phòng"
                  options={managers.map((m) => ({ value: m.id, label: `${m.code} - ${m.fullName}` }))} />
              </Form.Item>
            </>
          )}
        </Form>
      </Modal>
    </Card>
  );
}

export default function Catalog() {
  const [managers, setManagers] = useState([]);
  useEffect(() => {
    api.get("/api/employees/options").then((r) => setManagers(r.data)).catch(() => {});
  }, []);
  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} xl={14}>
        <CatalogTable title="Phòng ban" url="/api/departments" noun="phòng ban" withManager managers={managers} />
      </Col>
      <Col xs={24} xl={10}>
        <CatalogTable title="Chức vụ" url="/api/positions" noun="chức vụ" />
      </Col>
    </Row>
  );
}

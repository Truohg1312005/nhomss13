import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, Col, DatePicker, Form, Input, Modal, Popconfirm, Row, Space, Switch, Table, message } from "antd";
import dayjs from "dayjs";
import { api, errorMessage } from "../api.js";
import { DAY_NAMES } from "../labels.js";

function HolidayCard() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/api/calendar/holidays");
      setRows(data);
    } catch (err) {
      message.error(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const open = (row) => {
    setError("");
    setEditing(row ? { ...row, holidayDate: dayjs(row.holidayDate) } : {});
  };

  const save = async () => {
    const v = await form.validateFields().catch(() => null);
    if (!v) return;
    const body = { name: v.name, holidayDate: v.holidayDate.format("YYYY-MM-DD") };
    setSaving(true);
    setError("");
    try {
      const { data } = editing.id
        ? await api.put(`/api/calendar/holidays/${editing.id}`, body)
        : await api.post("/api/calendar/holidays", body);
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
      const { data } = await api.delete(`/api/calendar/holidays/${row.id}`);
      message.success(data.message);
      load();
    } catch (err) {
      message.error(errorMessage(err));
    }
  };

  const columns = [
    { title: "Ngày", dataIndex: "holidayDate", width: 140, render: (d) => dayjs(d).format("DD/MM/YYYY") },
    { title: "Tên ngày nghỉ", dataIndex: "name" },
    {
      title: "", width: 120,
      render: (_, row) => (
        <Space>
          <a onClick={() => open(row)}>Sửa</a>
          <Popconfirm title="Xóa ngày nghỉ này?" okText="Xóa" cancelText="Hủy" onConfirm={() => remove(row)}>
            <a className="danger-link">Xóa</a>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Card title="Ngày nghỉ lễ" extra={<Button type="primary" onClick={() => open()}>+ Thêm ngày nghỉ</Button>}>
      <Table rowKey="id" size="middle" loading={loading} dataSource={rows} columns={columns}
        pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }} locale={{ emptyText: "Chưa có ngày nghỉ lễ" }} />
      <Modal title={editing?.id ? "Sửa ngày nghỉ" : "Thêm ngày nghỉ"} open={!!editing} onCancel={() => setEditing(null)}
        onOk={save} okText="Lưu" cancelText="Hủy" confirmLoading={saving} destroyOnClose>
        {error && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={error} />}
        <Form form={form} layout="vertical" initialValues={editing ?? {}}>
          <Form.Item label="Ngày" name="holidayDate" rules={[{ required: true, message: "Vui lòng chọn ngày nghỉ" }]}>
            <DatePicker format="DD/MM/YYYY" style={{ width: 200 }} />
          </Form.Item>
          <Form.Item label="Tên ngày nghỉ" name="name" rules={[{ required: true, message: "Vui lòng nhập tên ngày nghỉ" }]}>
            <Input maxLength={100} />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}

function WorkWeekCard() {
  const [days, setDays] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api.get("/api/calendar/workweek").then((r) => setDays(r.data)).catch((e) => message.error(errorMessage(e)));
  }, []);
  useEffect(() => { load(); }, [load]);

  const toggle = (dow, v) => setDays((ds) => ds.map((d) => (d.dayOfWeek === dow ? { ...d, isWorking: v } : d)));

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const { data } = await api.put("/api/calendar/workweek", days);
      message.success(data.message);
      load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { title: "Thứ", dataIndex: "dayOfWeek", render: (d) => DAY_NAMES[d] },
    {
      title: "Làm việc", dataIndex: "isWorking", width: 140,
      render: (v, row) => <Switch checked={v} checkedChildren="Có" unCheckedChildren="Không" onChange={(c) => toggle(row.dayOfWeek, c)} />,
    },
  ];

  return (
    <Card title="Lịch làm việc trong tuần" extra={<Button type="primary" loading={saving} onClick={save}>Lưu</Button>}>
      {error && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={error} />}
      <Table rowKey="dayOfWeek" size="middle" dataSource={days} columns={columns} pagination={false} />
      <Alert style={{ marginTop: 12 }} type="info" showIcon message="Thay đổi chỉ áp dụng cho đơn tạo sau đó. Ngày không làm việc và ngày lễ không bị trừ phép." />
    </Card>
  );
}

export default function Holidays() {
  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} xl={14}><HolidayCard /></Col>
      <Col xs={24} xl={10}><WorkWeekCard /></Col>
    </Row>
  );
}

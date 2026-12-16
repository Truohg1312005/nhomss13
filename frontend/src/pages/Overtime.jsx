import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, DatePicker, Form, Input, InputNumber, Modal, Popconfirm, Space, Statistic, Table, Tag, message } from "antd";
import dayjs from "dayjs";
import { api, errorMessage } from "../api.js";

export const OT_STATUS = {
  PENDING: { text: "Chờ duyệt", color: "gold" },
  APPROVED: { text: "Đã duyệt", color: "green" },
  REJECTED: { text: "Từ chối", color: "red" },
  CANCELED: { text: "Đã hủy", color: "default" },
};
export const fmtD = (s) => (s ? dayjs(s).format("DD/MM/YYYY") : "");

export default function Overtime() {
  const [data, setData] = useState({ total: 0, items: [], earned: 0 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [prev, setPrev] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  const load = useCallback(async () => {
    setLoading(true);
    try { setData((await api.get("/api/overtime/mine", { params: { page, pageSize: 10 } })).data); }
    catch (e) { message.error(errorMessage(e)); } finally { setLoading(false); }
  }, [page]);
  useEffect(() => { load(); }, [load]);

  const refreshPreview = async () => {
    const v = form.getFieldsValue();
    if (!v.workDate) { setPrev(null); return; }
    try {
      const { data } = await api.get("/api/overtime/preview", { params: { workDate: v.workDate.format("YYYY-MM-DD"), hours: v.hours } });
      setPrev(data);
    } catch { setPrev(null); }
  };

  const submit = async (v) => {
    setError(""); setSaving(true);
    try {
      const { data } = await api.post("/api/overtime", { workDate: v.workDate.format("YYYY-MM-DD"), hours: v.hours, reason: v.reason });
      message.success(data.message); setOpen(false); form.resetFields(); setPrev(null); load();
    } catch (e) { setError(errorMessage(e)); } finally { setSaving(false); }
  };
  const cancel = async (r) => {
    try { message.success((await api.post(`/api/overtime/${r.id}/cancel`, {})).data.message); } catch (e) { message.error(errorMessage(e)); }
    load();
  };

  const columns = [
    { title: "Mã", dataIndex: "code", width: 90 },
    { title: "Ngày làm thêm", dataIndex: "workDate", render: fmtD, width: 130 },
    { title: "Số giờ", dataIndex: "hours", align: "center", width: 80 },
    { title: "Chấm công", dataIndex: "attendanceHours", align: "center", width: 100, render: (v) => (v == null ? "—" : `${v} giờ`) },
    { title: "Nghỉ bù (ngày)", dataIndex: "credit", align: "center", width: 120, render: (v, r) => (r.status === "APPROVED" ? v : "—") },
    { title: "Trạng thái", dataIndex: "status", width: 110, render: (s) => <Tag color={OT_STATUS[s]?.color}>{OT_STATUS[s]?.text}</Tag> },
    { title: "Người duyệt", dataIndex: "approverName" },
    { title: "Ghi chú", dataIndex: "note", ellipsis: true },
    { title: "", width: 80, render: (_, r) => r.status === "PENDING" && (
      <Popconfirm title="Hủy đăng ký này?" okText="Hủy đăng ký" cancelText="Không" onConfirm={() => cancel(r)}><a className="danger-link">Hủy</a></Popconfirm>) },
  ];

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Card>
        <Space size={48} wrap>
          <Statistic title="Tổng ngày nghỉ bù đã được cộng" value={data.earned} suffix="ngày" />
          <div style={{ maxWidth: 520, opacity: 0.8 }}>
            Quy đổi: mỗi 4 giờ làm thêm = 0,5 ngày nghỉ bù (8 giờ = 1 ngày). Ngày nghỉ bù được cộng vào loại nghỉ <b>"Nghỉ bù"</b>, dùng khi tạo đơn nghỉ.
          </div>
        </Space>
      </Card>
      <Card title="Đăng ký làm thêm giờ" extra={<Button type="primary" onClick={() => { setError(""); setOpen(true); }}>+ Đăng ký</Button>}>
        <Table rowKey="id" loading={loading} dataSource={data.items} columns={columns} scroll={{ x: 900 }}
          locale={{ emptyText: "Bạn chưa đăng ký làm thêm giờ nào" }}
          pagination={{ current: page, pageSize: 10, total: data.total, showSizeChanger: false, hideOnSinglePage: true, onChange: setPage }} />
      </Card>
      <Modal open={open} title="Đăng ký làm thêm giờ" footer={null} onCancel={() => setOpen(false)} destroyOnClose>
        {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 12 }} />}
        <Form form={form} layout="vertical" onFinish={submit} initialValues={{ hours: 4 }} onValuesChange={refreshPreview}>
          <Form.Item label="Ngày đã làm thêm" name="workDate" rules={[{ required: true, message: "Vui lòng chọn ngày" }]}>
            <DatePicker format="DD/MM/YYYY" style={{ width: "100%" }} disabledDate={(d) => d.isAfter(dayjs(), "day") || d.isBefore(dayjs().subtract(31, "day"), "day")} />
          </Form.Item>
          <Form.Item label="Số giờ làm thêm" name="hours" rules={[{ required: true, message: "Vui lòng nhập số giờ" }]} extra="Từ 4 đến 12 giờ, bội của 0,5">
            <InputNumber min={4} max={12} step={0.5} style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item label="Công việc đã làm thêm" name="reason" rules={[{ required: true, message: "Vui lòng nhập nội dung" }]}>
            <Input.TextArea rows={3} maxLength={500} showCount />
          </Form.Item>
          {prev && (
            <Alert style={{ marginBottom: 16 }} type={prev.error ? "warning" : "info"} showIcon
              message={prev.error ? prev.error : `Được quy đổi ${prev.credit} ngày nghỉ bù. Người duyệt: ${prev.approverName ?? "chưa có"}`}
              description={prev.attendanceHours != null ? `Chấm công ngày này: ${prev.attendanceHours} giờ` : "Ngày này chưa có dữ liệu chấm công"} />
          )}
          <Button type="primary" htmlType="submit" block loading={saving}>Gửi đăng ký</Button>
        </Form>
      </Modal>
    </Space>
  );
}

import { useState } from "react";
import { Alert, Form, Input, Modal, Typography, message } from "antd";
import { api, errorMessage } from "../api.js";
import { formatRange } from "../labels.js";

// Hộp thoại từ chối đơn: bắt buộc nhập lý do
export default function RejectModal({ request, onClose, onDone }) {
  const [form] = Form.useForm();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const v = await form.validateFields().catch(() => null);
    if (!v) return;
    setSaving(true);
    setError("");
    try {
      const { data } = await api.post(`/api/leave-requests/${request.id}/reject`, { note: v.note });
      message.success(data.message);
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Từ chối đơn" open={!!request} onCancel={onClose} onOk={submit} okText="Xác nhận từ chối"
      okButtonProps={{ danger: true }} cancelText="Hủy" confirmLoading={saving} destroyOnClose>
      {error && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={error} />}
      <Typography.Paragraph>
        Nhân viên: <b>{request?.employeeName}</b><br />
        Thời gian: <b>{request ? formatRange(request.fromDate, request.toDate, request.session) : ""}</b>
      </Typography.Paragraph>
      <Form form={form} layout="vertical">
        <Form.Item label="Lý do từ chối" name="note" rules={[{ required: true, message: "Vui lòng nhập lý do từ chối" }]}>
          <Input.TextArea rows={3} maxLength={500} showCount />
        </Form.Item>
      </Form>
    </Modal>
  );
}

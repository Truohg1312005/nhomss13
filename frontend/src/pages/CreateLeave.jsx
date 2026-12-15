import { useEffect, useState } from "react";
import { Alert, Button, Card, Col, DatePicker, Form, Input, Modal, Radio, Row, Select, Space, Statistic, Steps, Typography, message } from "antd";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import { api, errorMessage } from "../api.js";
import { APPROVER_ROLE } from "../labels.js";

export default function CreateLeave() {
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [types, setTypes] = useState([]);
  const [preview, setPreview] = useState({ days: null, remaining: null, error: null, flow: [] });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const typeId = Form.useWatch("leaveTypeId", form);
  const from = Form.useWatch("fromDate", form);
  const to = Form.useWatch("toDate", form);
  const session = Form.useWatch("session", form);

  useEffect(() => {
    api.get("/api/leave-types").then((r) => setTypes(r.data)).catch((e) => message.error(errorMessage(e)));
  }, []);

  // Nửa ngày chỉ khi Từ ngày = Đến ngày
  const sameDay = from && to && from.isSame(to, "day");
  useEffect(() => {
    if (!sameDay && session && session !== "FULL") form.setFieldValue("session", "FULL");
  }, [sameDay, session, form]);

  // Tự tính số ngày, số phép còn lại và quy trình duyệt mỗi khi đổi dữ liệu
  useEffect(() => {
    if (!typeId) { setPreview({ days: null, remaining: null, error: null, flow: [] }); return; }
    const t = setTimeout(() => {
      api.get("/api/leave-requests/preview", {
        params: {
          leaveTypeId: typeId,
          fromDate: from ? from.format("YYYY-MM-DD") : undefined,
          toDate: to ? to.format("YYYY-MM-DD") : undefined,
          session: session || "FULL",
        },
      }).then((r) => setPreview(r.data)).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [typeId, from, to, session]);

  const submit = async () => {
    const v = await form.validateFields().catch(() => null);
    if (!v) return;
    setSaving(true);
    setError("");
    try {
      const { data } = await api.post("/api/leave-requests", {
        leaveTypeId: v.leaveTypeId,
        fromDate: v.fromDate.format("YYYY-MM-DD"),
        toDate: v.toDate.format("YYYY-MM-DD"),
        session: v.session || "FULL",
        reason: v.reason,
      });
      message.success(data.message);
      navigate("/don-cua-toi");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const cancel = () => {
    if (form.isFieldsTouched()) {
      Modal.confirm({
        title: "Hủy bỏ đơn đang nhập?",
        content: "Dữ liệu đã nhập sẽ không được lưu.",
        okText: "Hủy bỏ", cancelText: "Tiếp tục nhập",
        onOk: () => navigate("/don-cua-toi"),
      });
    } else navigate("/don-cua-toi");
  };

  const remainingAfter = preview.remaining != null && preview.days != null ? preview.remaining - preview.days : null;
  const overLimit = remainingAfter != null && remainingAfter < 0;

  return (
    <Row gutter={[16, 16]} align="top">
      <Col xs={24} lg={15} xl={16}>
        <Card title="Thông tin đơn nghỉ">
          {error && <Alert type="error" showIcon style={{ marginBottom: 16 }} message={error} />}
          <Form form={form} layout="vertical" initialValues={{ session: "FULL" }}>
            <Form.Item label="Loại nghỉ" name="leaveTypeId" rules={[{ required: true, message: "Vui lòng chọn loại nghỉ" }]}>
              <Select placeholder="Chọn loại nghỉ" options={types.map((t) => ({ value: t.id, label: t.name }))} />
            </Form.Item>
            <Row gutter={16}>
              <Col xs={24} sm={12}>
                <Form.Item label="Từ ngày" name="fromDate" rules={[{ required: true, message: "Vui lòng chọn ngày nghỉ" }]}>
                  <DatePicker format="DD/MM/YYYY" style={{ width: "100%" }} disabledDate={(d) => d.isBefore(dayjs(), "day")}
                    onChange={(d) => { if (d && to && to.isBefore(d, "day")) form.setFieldValue("toDate", null); }} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item label="Đến ngày" name="toDate" rules={[{ required: true, message: "Vui lòng chọn ngày nghỉ" }]}>
                  <DatePicker format="DD/MM/YYYY" style={{ width: "100%" }}
                    disabledDate={(d) => d.isBefore(dayjs(), "day") || (from && d.isBefore(from, "day"))} />
                </Form.Item>
              </Col>
            </Row>
            <Form.Item label="Buổi nghỉ" name="session" extra="Chỉ chọn Sáng hoặc Chiều khi Từ ngày bằng Đến ngày.">
              <Radio.Group disabled={!sameDay} optionType="button" buttonStyle="solid">
                <Radio.Button value="FULL">Cả ngày</Radio.Button>
                <Radio.Button value="MORNING">Sáng</Radio.Button>
                <Radio.Button value="AFTERNOON">Chiều</Radio.Button>
              </Radio.Group>
            </Form.Item>
            <Form.Item label="Lý do" name="reason" rules={[{ required: true, message: "Vui lòng nhập lý do" }]}>
              <Input.TextArea rows={4} maxLength={500} showCount placeholder="Nhập lý do nghỉ" />
            </Form.Item>
            <Space>
              <Button type="primary" loading={saving} onClick={submit}>Gửi đơn</Button>
              <Button onClick={cancel}>Hủy bỏ</Button>
            </Space>
          </Form>
        </Card>
      </Col>

      <Col xs={24} lg={9} xl={8}>
        <Space direction="vertical" size={16} style={{ display: "flex" }}>
          <Card title="Tóm tắt">
            <Row gutter={16}>
              <Col span={12}><Statistic title="Số ngày nghỉ" value={preview.days ?? "—"} /></Col>
              <Col span={12}><Statistic title="Phép còn lại" value={preview.remaining ?? "—"} /></Col>
            </Row>
            <div style={{ marginTop: 16 }}>
              <Typography.Text type="secondary">Phép còn lại sau khi nghỉ</Typography.Text>
              <div className={overLimit ? "remain-after over" : "remain-after"}>
                {remainingAfter ?? "—"}
              </div>
            </div>
            {preview.error && <Alert type="warning" showIcon style={{ marginTop: 16 }} message={preview.error} />}
          </Card>

          <Card title="Quy trình duyệt dự kiến">
            {preview.flow.length && !preview.error ? (
              <Steps direction="vertical" size="small" current={-1}
                items={[
                  { title: "Gửi đơn", description: "Bạn" },
                  ...preview.flow.map((st) => ({
                    title: `Cấp ${st.level} - ${APPROVER_ROLE[st.role] ?? st.role}`,
                    description: st.approverName,
                  })),
                  { title: "Hoàn tất" },
                ]} />
            ) : (
              <Typography.Text type="secondary">Chọn loại nghỉ và ngày nghỉ để xem quy trình duyệt.</Typography.Text>
            )}
          </Card>
        </Space>
      </Col>
    </Row>
  );
}

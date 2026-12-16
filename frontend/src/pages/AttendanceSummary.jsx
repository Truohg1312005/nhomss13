import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, DatePicker, Drawer, Form, Input, Modal, Popconfirm, Select, Space, Table, Tag, TimePicker, message } from "antd";
import { DownloadOutlined, LockOutlined, UnlockOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { api, downloadFile, errorMessage } from "../api.js";
import { useAuth } from "../auth.jsx";
import { dateCell, dayTags, hm } from "./attendanceShared.jsx";

const T = (v) => (v ? dayjs(`2000-01-01T${v}`) : null);

export default function AttendanceSummary() {
  const { user } = useAuth();
  const isAdmin = user.role === "ADMIN";
  const [month, setMonth] = useState(dayjs().subtract(dayjs().date() <= 5 ? 1 : 0, "month"));
  const [filter, setFilter] = useState({ departmentId: undefined, search: "" });
  const [departments, setDepartments] = useState([]);
  const [data, setData] = useState({ items: [], locked: false });
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState(null); // { emp, ... }
  const [detailData, setDetailData] = useState(null);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");
  const [form] = Form.useForm();
  const m = month.format("YYYY-MM");

  const load = useCallback(async () => {
    setLoading(true);
    try { setData((await api.get("/api/attendance/summary", { params: { month: m, ...filter } })).data); }
    catch (e) { message.error(errorMessage(e)); } finally { setLoading(false); }
  }, [m, filter]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api.get("/api/departments").then((r) => setDepartments(r.data)).catch(() => {}); }, []);

  const loadDetail = useCallback(async (emp) => {
    try { setDetailData((await api.get("/api/attendance/days", { params: { month: m, employeeId: emp.id } })).data); }
    catch (e) { message.error(errorMessage(e)); }
  }, [m]);
  const openDetail = (emp) => { setDetail(emp); setDetailData(null); loadDetail(emp); };
  const refresh = () => { load(); if (detail) loadDetail(detail); };

  const act = async (fn) => { try { message.success((await fn()).data.message); } catch (e) { message.error(errorMessage(e)); } refresh(); };
  const lockAct = (kind) => act(() => api.post(`/api/attendance/${kind}`, { month: m }));

  const openEdit = (r) => {
    setError("");
    setEditing({ ...r, checkIn: T(r.checkIn), checkOut: T(r.checkOut) });
    form.setFieldsValue({ checkIn: T(r.checkIn), checkOut: T(r.checkOut), note: r.note, reason: undefined });
  };
  const save = async () => {
    const v = await form.validateFields().catch(() => null);
    if (!v) return;
    const body = { checkIn: v.checkIn ? v.checkIn.format("HH:mm") : null, checkOut: v.checkOut ? v.checkOut.format("HH:mm") : null, note: v.note, reason: v.reason };
    try {
      const { data } = editing.id
        ? await api.put(`/api/attendance/${editing.id}`, body)
        : await api.post("/api/attendance", { ...body, employeeId: detail.id, workDate: editing.date });
      message.success(data.message); setEditing(null); refresh();
    } catch (e) { setError(errorMessage(e)); }
  };

  const num = (v) => v ?? 0;
  const columns = [
    { title: "Mã NV", dataIndex: "code", width: 90 },
    { title: "Họ tên", dataIndex: "fullName", render: (v, r) => <a onClick={() => openDetail(r)}>{v}</a> },
    { title: "Phòng ban", dataIndex: "departmentName" },
    { title: "Công chuẩn", dataIndex: "standard", align: "center", width: 100 },
    { title: "Công thực tế", dataIndex: "work", align: "center", width: 110 },
    { title: "Nghỉ phép", dataIndex: "leave", align: "center", width: 95 },
    { title: "Vắng", dataIndex: "absent", align: "center", width: 70, render: (v) => (v ? <Tag color="red">{v}</Tag> : 0) },
    { title: "Đi muộn", dataIndex: "late", align: "center", width: 90 },
    { title: "Về sớm", dataIndex: "early", align: "center", width: 85 },
    { title: "Thiếu giờ ra", dataIndex: "noOut", align: "center", width: 110 },
    { title: "Tổng giờ", dataIndex: "hours", align: "center", width: 90 },
    { title: "Cần xem lại", dataIndex: "review", align: "center", width: 110, render: (v) => (v ? <Tag color="orange">{v} ngày</Tag> : <Tag color="green">Ổn</Tag>) },
  ];

  const dcols = [
    { title: "Ngày", dataIndex: "date", width: 120, render: dateCell },
    { title: "Vào", dataIndex: "checkIn", width: 60, render: hm },
    { title: "Ra", dataIndex: "checkOut", width: 60, render: hm },
    { title: "Giờ", dataIndex: "hours", width: 55, render: (v) => v ?? "—" },
    { title: "Trạng thái", render: (_, r) => <Space size={[0, 4]} wrap>{dayTags(r)}</Space> },
    { title: "", width: 150, render: (_, r) => !detailData?.locked && (r.isWorkday || r.id) && (
      <Space>
        <a onClick={() => openEdit(r)}>{r.id ? "Sửa" : "Bổ sung"}</a>
        {r.id && r.needsReview && <a onClick={() => act(() => api.post(`/api/attendance/${r.id}/confirm`, {}))}>Xác nhận</a>}
      </Space>) },
  ];

  return (
    <Card title="Tổng hợp công tháng" extra={
      <Space wrap>
        <Button icon={<DownloadOutlined />} onClick={async () => { const err = await downloadFile("/api/attendance/summary/export", { month: m, ...filter }, `TongHopCong_${m}.xlsx`); if (err) message.error(err); }}>Xuất Excel</Button>
        {isAdmin && (data.locked
          ? <Popconfirm title="Mở khóa công tháng này để sửa?" okText="Mở khóa" cancelText="Hủy" onConfirm={() => lockAct("unlock")}><Button icon={<UnlockOutlined />}>Mở khóa</Button></Popconfirm>
          : <Popconfirm title="Chốt công tháng này? Sau khi chốt sẽ không sửa được." okText="Chốt công" cancelText="Hủy" onConfirm={() => lockAct("lock")}><Button type="primary" icon={<LockOutlined />}>Chốt công</Button></Popconfirm>)}
      </Space>}>
      <Space wrap className="filter-bar" style={{ marginBottom: 16 }}>
        <DatePicker picker="month" allowClear={false} value={month} format="MM/YYYY" onChange={(v) => v && setMonth(v)} disabledDate={(d) => d.isAfter(dayjs(), "month")} />
        <Select allowClear placeholder="Phòng ban" style={{ width: 180 }} options={departments.map((d) => ({ value: d.id, label: d.name }))} onChange={(v) => setFilter((f) => ({ ...f, departmentId: v }))} />
        <Input.Search placeholder="Tìm theo tên hoặc mã" allowClear maxLength={100} style={{ width: 240 }} onSearch={(v) => setFilter((f) => ({ ...f, search: v }))} />
      </Space>
      {data.locked && <Alert type="success" showIcon icon={<LockOutlined />} style={{ marginBottom: 16 }} message="Công tháng này đã được chốt" />}
      <Table rowKey="id" size="middle" loading={loading} dataSource={data.items} columns={columns} pagination={{ pageSize: 15, hideOnSinglePage: true, showSizeChanger: false }}
        scroll={{ x: 1100 }} locale={{ emptyText: "Không có nhân viên nào" }} />

      <Drawer open={!!detail} onClose={() => setDetail(null)} width={Math.min(720, window.innerWidth)} destroyOnClose
        title={detail ? `${detail.fullName} (${detail.code}) - tháng ${month.format("MM/YYYY")}` : ""}
        extra={detail && !detailData?.locked && detailData?.sum?.review > 0 && (
          <Popconfirm title="Xác nhận tất cả ngày công của nhân viên này trong tháng?" okText="Xác nhận" cancelText="Hủy"
            onConfirm={() => act(() => api.post("/api/attendance/confirm-month", { month: m, employeeId: detail.id }))}>
            <Button>Xác nhận cả tháng</Button></Popconfirm>)}>
        <Table rowKey="date" size="small" loading={!detailData} dataSource={detailData?.days ?? []} columns={dcols} pagination={false} scroll={{ x: 560 }}
          rowClassName={(r) => (!r.isWorkday && !r.id ? "row-off" : "")} />
      </Drawer>

      <Modal title={editing ? `${editing.id ? "Sửa" : "Bổ sung"} giờ công ngày ${dayjs(editing.date).format("DD/MM/YYYY")}` : ""} open={!!editing} onCancel={() => setEditing(null)}
        onOk={save} okText="Lưu" cancelText="Hủy" destroyOnClose>
        {error && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={error} />}
        <Form form={form} layout="vertical">
          <Space size={16}>
            <Form.Item label="Giờ vào" name="checkIn"><TimePicker format="HH:mm" minuteStep={5} needConfirm={false} /></Form.Item>
            <Form.Item label="Giờ ra" name="checkOut"><TimePicker format="HH:mm" minuteStep={5} needConfirm={false} /></Form.Item>
          </Space>
          <Form.Item label="Ghi chú" name="note"><Input maxLength={255} /></Form.Item>
          {editing?.id && <Form.Item label="Lý do sửa" name="reason" rules={[{ required: true, message: "Vui lòng nhập lý do sửa" }]} extra="Hệ thống lưu người sửa và thời điểm sửa."><Input maxLength={255} /></Form.Item>}
        </Form>
      </Modal>
    </Card>
  );
}

import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, DatePicker, Form, Input, Modal, Select, Space, Table, TimePicker, Upload, message } from "antd";
import { DownloadOutlined, UploadOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { api, downloadFile, errorMessage } from "../api.js";

const T = (v) => (v ? dayjs(`2000-01-01T${v}`) : null);

export default function Attendance() {
  const [data, setData] = useState({ total: 0, items: [] });
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState({ departmentId: undefined, search: "", date: undefined });
  const [page, setPage] = useState(1);
  const [departments, setDepartments] = useState([]);
  const [people, setPeople] = useState([]);

  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();
  const [imp, setImp] = useState(null); // { fileName, data, result }
  const [impBusy, setImpBusy] = useState(false);

  const pickFile = (file) => {
    const rd = new FileReader();
    rd.onload = async () => {
      const data = String(rd.result).split(",")[1];
      setImpBusy(true);
      try {
        const { data: result } = await api.post("/api/attendance/import", { fileName: file.name, data, dryRun: true });
        setImp({ fileName: file.name, data, result });
      } catch (e) { message.error(errorMessage(e)); } finally { setImpBusy(false); }
    };
    rd.readAsDataURL(file);
    return false;
  };
  const doImport = async () => {
    setImpBusy(true);
    try {
      const { data } = await api.post("/api/attendance/import", { fileName: imp.fileName, data: imp.data, dryRun: false });
      message.success(data.message); setImp(null); load();
    } catch (e) { message.error(errorMessage(e)); } finally { setImpBusy(false); }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/api/attendance", { params: { ...filter, page, pageSize: 10 } });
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
    api.get("/api/employees/options").then((r) => setPeople(r.data)).catch(() => {});
  }, []);

  const setF = (patch) => { setPage(1); setFilter((f) => ({ ...f, ...patch })); };

  const open = (row) => {
    setError("");
    setEditing(row ? { ...row, workDate: dayjs(row.workDate), checkIn: T(row.checkIn), checkOut: T(row.checkOut), reason: undefined } : {});
  };

  const save = async () => {
    const v = await form.validateFields().catch(() => null);
    if (!v) return;
    const body = {
      employeeId: v.employeeId ?? editing.employeeId,
      workDate: (v.workDate ?? dayjs(editing.workDate)).format("YYYY-MM-DD"),
      checkIn: v.checkIn ? v.checkIn.format("HH:mm") : null,
      checkOut: v.checkOut ? v.checkOut.format("HH:mm") : null,
      note: v.note,
      reason: v.reason,
    };
    setSaving(true);
    setError("");
    try {
      const { data } = editing.id ? await api.put(`/api/attendance/${editing.id}`, body) : await api.post("/api/attendance", body);
      message.success(data.message);
      setEditing(null);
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
    { title: "Ngày", dataIndex: "workDate", width: 120, render: (d) => dayjs(d).format("DD/MM/YYYY") },
    { title: "Giờ vào", dataIndex: "checkIn", width: 90, render: (v) => v?.slice(0, 5) ?? "—" },
    { title: "Giờ ra", dataIndex: "checkOut", width: 90, render: (v) => v?.slice(0, 5) ?? "—" },
    { title: "Số giờ", dataIndex: "hours", width: 90, align: "center" },
    { title: "Ghi chú", dataIndex: "note", render: (v) => v ?? "—" },
    { title: "", width: 70, render: (_, row) => <a onClick={() => open(row)}>Sửa</a> },
  ];

  return (
    <Card title="Chấm công" extra={<Space wrap>
      <Button icon={<UploadOutlined />} onClick={() => setImp({})}>Nhập từ Excel</Button>
      <Button type="primary" onClick={() => open()}>+ Thêm bản ghi</Button></Space>}>
      <Space wrap className="filter-bar" style={{ marginBottom: 16 }}>
        <Select allowClear placeholder="Phòng ban" style={{ width: 180 }}
          options={departments.map((d) => ({ value: d.id, label: d.name }))} onChange={(v) => setF({ departmentId: v })} />
        <Input.Search placeholder="Tìm theo tên hoặc mã nhân viên" allowClear maxLength={100} style={{ width: 280 }}
          onSearch={(v) => setF({ search: v })} />
        <DatePicker format="DD/MM/YYYY" placeholder="Lọc theo ngày" disabledDate={(d) => d.isAfter(dayjs(), "day")}
          onChange={(d) => setF({ date: d ? d.format("YYYY-MM-DD") : undefined })} />
      </Space>

      <Table rowKey="id" loading={loading} dataSource={data.items} columns={columns}
        locale={{ emptyText: "Chưa có dữ liệu chấm công" }}
        pagination={{ current: page, pageSize: 10, total: data.total, showSizeChanger: false, hideOnSinglePage: true, onChange: setPage }} />

      <Modal title="Nhập chấm công từ máy chấm công" open={!!imp} onCancel={() => setImp(null)} destroyOnClose
        okText="Nhập dữ liệu" cancelText="Đóng" onOk={doImport} okButtonProps={{ disabled: !imp?.result?.valid, loading: impBusy }}>
        <Alert type="info" showIcon style={{ marginBottom: 12 }}
          message="Tệp .xlsx hoặc .csv gồm các cột: Mã NV, Ngày, Giờ vào, Giờ ra. Nếu máy xuất mỗi lần quẹt một dòng, dùng một cột Giờ, hệ thống lấy lần quẹt đầu và cuối trong ngày. Dữ liệu từ máy sẽ ghi đè bản ghi cùng ngày." />
        <Space style={{ marginBottom: 12 }}>
          <Upload accept=".xlsx,.csv" showUploadList={false} beforeUpload={pickFile}><Button icon={<UploadOutlined />} loading={impBusy}>Chọn tệp</Button></Upload>
          <Button icon={<DownloadOutlined />} onClick={async () => { const err = await downloadFile("/api/attendance/import-template", {}, "MauNhapChamCong.xlsx"); if (err) message.error(err); }}>Tải tệp mẫu</Button>
        </Space>
        {imp?.result && (
          <>
            <div style={{ marginBottom: 8 }}>Tệp <b>{imp.fileName}</b>: {imp.result.rows} dòng, <b>{imp.result.valid}</b> ngày công hợp lệ, <b style={{ color: imp.result.errorCount ? "#cf1322" : undefined }}>{imp.result.errorCount}</b> dòng lỗi (sẽ bị bỏ qua).</div>
            {imp.result.errors.length > 0 && (
              <Table size="small" rowKey={(r) => r.row + r.message} dataSource={imp.result.errors} pagination={false} scroll={{ y: 180 }}
                columns={[{ title: "Dòng", dataIndex: "row", width: 70 }, { title: "Lỗi", dataIndex: "message" }]} />
            )}
          </>
        )}
      </Modal>

      <Modal title={editing?.id ? "Sửa giờ công" : "Thêm bản ghi chấm công"} open={!!editing} onCancel={() => setEditing(null)}
        onOk={save} okText="Lưu" cancelText="Hủy" confirmLoading={saving} destroyOnClose>
        {error && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={error} />}
        <Form form={form} layout="vertical" initialValues={editing ?? {}}>
          {editing?.id ? (
            <Alert type="info" showIcon style={{ marginBottom: 12 }}
              message={`${editing.code} - ${editing.fullName}, ngày ${dayjs(editing.workDate).format("DD/MM/YYYY")}`} />
          ) : (
            <>
              <Form.Item label="Nhân viên" name="employeeId" rules={[{ required: true, message: "Vui lòng chọn nhân viên" }]}>
                <Select showSearch optionFilterProp="label" placeholder="Chọn nhân viên"
                  options={people.map((p) => ({ value: p.id, label: `${p.code} - ${p.fullName}` }))} />
              </Form.Item>
              <Form.Item label="Ngày" name="workDate" rules={[{ required: true, message: "Vui lòng chọn ngày" }]}>
                <DatePicker format="DD/MM/YYYY" style={{ width: 200 }} disabledDate={(d) => d.isAfter(dayjs(), "day")} />
              </Form.Item>
            </>
          )}
          <Space size={16}>
            <Form.Item label="Giờ vào" name="checkIn"><TimePicker format="HH:mm" minuteStep={5} needConfirm={false} /></Form.Item>
            <Form.Item label="Giờ ra" name="checkOut"><TimePicker format="HH:mm" minuteStep={5} needConfirm={false} /></Form.Item>
          </Space>
          <Form.Item label="Ghi chú" name="note"><Input maxLength={255} /></Form.Item>
          {editing?.id && (
            <Form.Item label="Lý do sửa" name="reason" rules={[{ required: true, message: "Vui lòng nhập lý do sửa" }]}
              extra="Hệ thống lưu người sửa và thời điểm sửa.">
              <Input maxLength={255} />
            </Form.Item>
          )}
        </Form>
      </Modal>
    </Card>
  );
}

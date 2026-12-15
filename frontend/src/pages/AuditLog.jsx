import { useCallback, useEffect, useState } from "react";
import { Button, Card, DatePicker, Input, Select, Space, Table, Tag, message } from "antd";
import { DownloadOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { api, downloadFile, errorMessage } from "../api.js";
import { ROLE_LABEL } from "../menu.jsx";

const ENTITIES = ["Tài khoản", "Nhân viên", "Phòng ban", "Chức vụ", "Loại nghỉ", "Số phép", "Quy tắc duyệt", "Chấm công", "Ngày lễ", "Lịch làm việc", "Đơn nghỉ"];

// Màu theo loại hành động để dễ quét mắt
function actionColor(a) {
  if (/thất bại|khóa|Từ chối|Xóa|Hủy/.test(a)) return "red";
  if (/Đăng nhập/.test(a)) return "blue";
  if (/Duyệt|Thêm|Tạo|Gửi/.test(a)) return "green";
  return "gold";
}

// Quản trị xem ai đã làm gì, lúc nào
export default function AuditLog() {
  const [data, setData] = useState({ total: 0, items: [] });
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState({});
  const [page, setPage] = useState(1);

  const params = (f) => ({
    search: f.search || undefined, entity: f.entity,
    fromDate: f.range?.[0]?.format("YYYY-MM-DD"), toDate: f.range?.[1]?.format("YYYY-MM-DD"),
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/api/audit-logs", { params: { ...params(filter), page, pageSize: 15 } });
      setData(data);
    } catch (err) {
      message.error(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [filter, page]);
  useEffect(() => { load(); }, [load]);

  const setF = (patch) => { setPage(1); setFilter((f) => ({ ...f, ...patch })); };

  const columns = [
    { title: "Thời gian", dataIndex: "createdAt", width: 170, render: (v) => dayjs(v).format("DD/MM/YYYY HH:mm:ss") },
    { title: "Người thực hiện", width: 190, render: (_, r) => (
      <span>{r.actorName ?? "—"} {r.actorRole && <Tag style={{ marginLeft: 4 }}>{ROLE_LABEL[r.actorRole] ?? r.actorRole}</Tag>}</span>
    ) },
    { title: "Hành động", dataIndex: "action", width: 230, render: (a) => <Tag color={actionColor(a)}>{a}</Tag> },
    { title: "Đối tượng", dataIndex: "entity", width: 130 },
    { title: "Chi tiết", dataIndex: "detail" },
  ];

  return (
    <Card title="Nhật ký hoạt động" extra={
      <Space>
        <Button onClick={load}>Làm mới</Button>
        <Button icon={<DownloadOutlined />} onClick={async () => {
          const err = await downloadFile("/api/audit-logs/export", params(filter), "NhatKyHoatDong.xlsx");
          if (err) message.error(err);
        }}>Xuất Excel</Button>
      </Space>}>
      <Space wrap className="filter-bar" style={{ marginBottom: 16 }}>
        <Input.Search allowClear placeholder="Tìm người thực hiện, hành động, chi tiết" style={{ width: 300 }} onSearch={(v) => setF({ search: v })} />
        <Select allowClear placeholder="Đối tượng" style={{ width: 170 }} options={ENTITIES.map((e) => ({ value: e, label: e }))} onChange={(v) => setF({ entity: v })} />
        <DatePicker.RangePicker format="DD/MM/YYYY" placeholder={["Từ ngày", "Đến ngày"]} onChange={(v) => setF({ range: v })} />
      </Space>
      <Table rowKey="id" loading={loading} dataSource={data.items} columns={columns} scroll={{ x: true }}
        locale={{ emptyText: "Chưa có hoạt động nào được ghi lại" }}
        pagination={{ current: page, pageSize: 15, total: data.total, showSizeChanger: false, hideOnSinglePage: true, onChange: setPage }} />
    </Card>
  );
}

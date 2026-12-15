import { useCallback, useEffect, useState } from "react";
import { Button, Card, Popconfirm, Select, Space, Table, Tag, message } from "antd";
import { useNavigate } from "react-router-dom";
import { DownloadOutlined } from "@ant-design/icons";
import { api, downloadFile, errorMessage } from "../api.js";
import { REQ_STATUS, REQ_STATUS_OPTIONS, formatRange } from "../labels.js";

export default function MyRequests() {
  const navigate = useNavigate();
  const [data, setData] = useState({ total: 0, items: [] });
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState({ status: undefined, leaveTypeId: undefined });
  const [page, setPage] = useState(1);
  const [types, setTypes] = useState([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/api/leave-requests/mine", { params: { ...filter, page, pageSize: 10 } });
      setData(data);
    } catch (err) {
      message.error(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [filter, page]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api.get("/api/leave-types").then((r) => setTypes(r.data)).catch(() => {}); }, []);

  const cancel = async (row) => {
    try {
      const { data } = await api.post(`/api/leave-requests/${row.id}/cancel`, {});
      message.success(data.message);
    } catch (err) {
      message.error(errorMessage(err));
    }
    load();
  };

  const columns = [
    { title: "Mã đơn", dataIndex: "code", width: 100 },
    { title: "Loại nghỉ", dataIndex: "leaveTypeName" },
    { title: "Thời gian", render: (_, r) => formatRange(r.fromDate, r.toDate, r.session) },
    { title: "Số ngày", dataIndex: "days", align: "center", width: 90 },
    {
      title: "Trạng thái", dataIndex: "status", width: 150,
      render: (s) => <Tag color={REQ_STATUS[s]?.color}>{REQ_STATUS[s]?.text ?? s}</Tag>,
    },
    { title: "Số cấp duyệt", dataIndex: "totalLevels", align: "center", width: 120 },
    {
      title: "", width: 150,
      render: (_, r) => (
        <Space>
          <a onClick={() => navigate(`/don/${r.id}`)}>Xem</a>
          {(r.status === "PENDING_L1" || r.status === "PENDING_L2") && (
            <Popconfirm title="Hủy đơn này?" okText="Hủy đơn" cancelText="Không" onConfirm={() => cancel(r)}>
              <a className="danger-link">Hủy đơn</a>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  const setF = (patch) => { setPage(1); setFilter((f) => ({ ...f, ...patch })); };

  return (
    <Card title="Đơn của tôi" extra={
      <Space>
        <Button icon={<DownloadOutlined />} onClick={async () => {
          const err = await downloadFile("/api/leave-requests/export", { scope: "mine", ...filter }, "DonCuaToi.xlsx");
          if (err) message.error(err);
        }}>Xuất Excel</Button>
        <Button type="primary" onClick={() => navigate("/tao-don")}>+ Tạo đơn nghỉ</Button>
      </Space>}>
      <Space wrap className="filter-bar" style={{ marginBottom: 16 }}>
        <Select allowClear placeholder="Trạng thái" style={{ width: 180 }} options={REQ_STATUS_OPTIONS} onChange={(v) => setF({ status: v })} />
        <Select allowClear placeholder="Loại nghỉ" style={{ width: 180 }}
          options={types.map((t) => ({ value: t.id, label: t.name }))} onChange={(v) => setF({ leaveTypeId: v })} />
      </Space>
      <Table rowKey="id" loading={loading} dataSource={data.items} columns={columns}
        locale={{ emptyText: "Bạn chưa có đơn nghỉ nào" }}
        pagination={{ current: page, pageSize: 10, total: data.total, showSizeChanger: false, hideOnSinglePage: true, onChange: setPage }} />
    </Card>
  );
}

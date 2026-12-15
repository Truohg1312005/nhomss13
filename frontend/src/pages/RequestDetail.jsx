import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, Descriptions, Popconfirm, Space, Steps, Table, Tag, message } from "antd";
import { useNavigate, useParams } from "react-router-dom";
import dayjs from "dayjs";
import { api, errorMessage } from "../api.js";
import { ACTION_LABEL, APPROVER_ROLE, REQ_STATUS, formatRange } from "../labels.js";
import RejectModal from "../components/RejectModal.jsx";

export default function RequestDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [req, setReq] = useState(null);
  const [error, setError] = useState("");
  const [rejecting, setRejecting] = useState(false);

  const load = useCallback(() => {
    setError("");
    api.get(`/api/leave-requests/${id}`).then((r) => setReq(r.data)).catch((e) => { setReq(null); setError(errorMessage(e)); });
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const act = async (action, okText) => {
    try {
      const { data } = await api.post(`/api/leave-requests/${id}/${action}`, {});
      message.success(data.message || okText);
    } catch (err) {
      message.error(errorMessage(err));
    }
    load();
  };

  // Tiến trình duyệt: Gửi đơn -> các cấp duyệt -> Hoàn tất
  const buildSteps = () => {
    const h = req.history ?? [];
    const when = (a, lvl) => {
      const x = h.find((i) => i.action === a && (lvl == null || i.level === lvl));
      return x ? dayjs(x.actedAt).format("DD/MM/YYYY HH:mm") : null;
    };
    const items = [{ title: "Gửi đơn", description: [req.employeeName, when("SUBMIT")].filter(Boolean).join(" · ") }];
    const approvers = [[req.approver1Name, req.approver1Role], [req.approver2Name, req.approver2Role]];
    for (let lvl = 1; lvl <= req.totalLevels; lvl++) {
      const [name, role] = approvers[lvl - 1];
      const done = when("APPROVE", lvl);
      const rejected = when("REJECT", lvl);
      let status = "wait";
      let title = `Duyệt cấp ${lvl}`;
      if (done) status = "finish";
      else if (rejected) { status = "error"; title = `Từ chối ở cấp ${lvl}`; }
      else if (req.status === "CANCELED" && req.currentLevel === lvl) { status = "error"; title = "Đã hủy đơn"; }
      else if ((req.status === "PENDING_L1" || req.status === "PENDING_L2") && req.currentLevel === lvl) status = "process";
      items.push({
        title, status,
        description: [name ? `${name} (${APPROVER_ROLE[role] ?? role})` : null, done || rejected].filter(Boolean).join(" · "),
      });
    }
    items.push({ title: "Hoàn tất", status: req.status === "APPROVED" ? "finish" : "wait", description: req.status === "APPROVED" ? "Đơn đã được duyệt" : undefined });
    return items;
  };

  const approverText = (name, role) => (name ? `${name} (${APPROVER_ROLE[role] ?? role})` : "—");

  return (
    <Space direction="vertical" size={16} style={{ display: "flex" }}>
      <Card title={req ? `Chi tiết đơn ${req.code}` : "Chi tiết đơn"}
        extra={
          <Space>
            {req?.canAct && (
              <>
                <Popconfirm title="Duyệt đơn này?" okText="Duyệt" cancelText="Hủy" onConfirm={() => act("approve")}>
                  <Button type="primary">Duyệt</Button>
                </Popconfirm>
                <Button danger onClick={() => setRejecting(true)}>Từ chối</Button>
              </>
            )}
            {req?.canCancel && (
              <Popconfirm title="Hủy đơn này?" okText="Hủy đơn" cancelText="Không" onConfirm={() => act("cancel")}>
                <Button danger>Hủy đơn</Button>
              </Popconfirm>
            )}
            <Button onClick={() => navigate(-1)}>Quay lại</Button>
          </Space>
        }>
        {error && <Alert type="error" showIcon message={error} />}
        {req && (
          <Descriptions bordered size="small" column={{ xs: 1, md: 2 }}>
            <Descriptions.Item label="Nhân viên">{req.employeeCode} - {req.employeeName}</Descriptions.Item>
            <Descriptions.Item label="Phòng ban">{req.departmentName}</Descriptions.Item>
            <Descriptions.Item label="Loại nghỉ">{req.leaveTypeName}</Descriptions.Item>
            <Descriptions.Item label="Thời gian">{formatRange(req.fromDate, req.toDate, req.session)}</Descriptions.Item>
            <Descriptions.Item label="Số ngày">{req.days}</Descriptions.Item>
            <Descriptions.Item label="Trạng thái">
              <Tag color={REQ_STATUS[req.status]?.color}>{REQ_STATUS[req.status]?.text ?? req.status}</Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Cấp xử lý">{req.currentLevel}/{req.totalLevels}</Descriptions.Item>
            <Descriptions.Item label="Lý do">{req.reason}</Descriptions.Item>
            <Descriptions.Item label="Người duyệt cấp 1">{approverText(req.approver1Name, req.approver1Role)}</Descriptions.Item>
            <Descriptions.Item label="Người duyệt cấp 2">{approverText(req.approver2Name, req.approver2Role)}</Descriptions.Item>
          </Descriptions>
        )}
      </Card>

      {req && (
        <>
          <Card title="Tiến trình duyệt">
            <Steps items={buildSteps()} responsive />
          </Card>
          <Card title="Người cùng nghỉ trong kỳ">
            <Table rowKey={(r) => `${r.employeeName}${r.fromDate}`} size="middle" pagination={false} dataSource={req.coLeavers}
              locale={{ emptyText: "Không có ai cùng phòng ban nghỉ trong kỳ này" }}
              columns={[
                { title: "Nhân viên", dataIndex: "employeeName" },
                { title: "Thời gian", render: (_, r) => formatRange(r.fromDate, r.toDate) },
              ]} />
          </Card>
          <Card title="Lịch sử phê duyệt">
            <Table rowKey={(r) => `${r.actedAt}${r.action}`} size="middle" pagination={false} dataSource={req.history}
              columns={[
                { title: "Thời điểm", dataIndex: "actedAt", width: 170, render: (d) => dayjs(d).format("DD/MM/YYYY HH:mm") },
                { title: "Người xử lý", dataIndex: "actorName" },
                { title: "Hành động", dataIndex: "action", render: (a, r) => `${ACTION_LABEL[a] ?? a}${r.level ? ` (cấp ${r.level})` : ""}` },
                { title: "Ghi chú", dataIndex: "note", render: (v) => v ?? "—" },
              ]} />
          </Card>
        </>
      )}
      {rejecting && req && (
        <RejectModal request={req} onClose={() => setRejecting(false)} onDone={() => { setRejecting(false); load(); }} />
      )}
    </Space>
  );
}

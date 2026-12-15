import { useEffect, useState } from "react";
import { Alert, Card, Descriptions, Select, Space, Table, Tag, message } from "antd";
import { useSearchParams } from "react-router-dom";
import dayjs from "dayjs";
import { api, errorMessage } from "../api.js";
import { useAuth } from "../auth.jsx";
import { EMP_STATUS } from "../labels.js";

export default function Profile() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [people, setPeople] = useState([]);
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");

  const selected = Number(params.get("id")) || user.employeeId;

  useEffect(() => {
    api.get("/api/employees/viewable").then((r) => setPeople(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    setError("");
    api.get(`/api/employees/${selected}/profile`)
      .then((r) => setProfile(r.data))
      .catch((err) => { setProfile(null); setError(errorMessage(err)); });
  }, [selected]);

  const e = profile?.employee;
  const fmtDate = (d) => (d ? dayjs(d).format("DD/MM/YYYY") : "—");

  return (
    <Space direction="vertical" size={16} style={{ display: "flex" }}>
      <Card title="Hồ sơ cá nhân và đơn vị"
        extra={people.length > 1 && (
          <Select style={{ width: 280 }} showSearch optionFilterProp="label" value={selected}
            onChange={(v) => setParams({ id: String(v) })}
            options={people.map((p) => ({ value: p.id, label: p.isSelf ? "Bản thân" : `${p.code} - ${p.fullName}` }))} />
        )}>
        {error && <Alert type="error" showIcon message={error} />}
        {e && (
          <Descriptions bordered size="small" column={{ xs: 1, md: 2 }}>
            <Descriptions.Item label="Mã nhân viên">{e.code}</Descriptions.Item>
            <Descriptions.Item label="Họ và tên">{e.fullName}</Descriptions.Item>
            <Descriptions.Item label="Phòng ban">{e.departmentName}</Descriptions.Item>
            <Descriptions.Item label="Chức vụ">{e.positionName}</Descriptions.Item>
            <Descriptions.Item label="Trạng thái"><Tag color={EMP_STATUS[e.status]?.color}>{EMP_STATUS[e.status]?.text}</Tag></Descriptions.Item>
            <Descriptions.Item label="Quản lý trực tiếp">{e.managerName ?? "—"}</Descriptions.Item>
            <Descriptions.Item label="Email">{e.email}</Descriptions.Item>
            <Descriptions.Item label="Số điện thoại">{e.phone ?? "—"}</Descriptions.Item>
            <Descriptions.Item label="Ngày sinh">{fmtDate(e.birthDate)}</Descriptions.Item>
            <Descriptions.Item label="Ngày vào làm">{fmtDate(e.startDate)}</Descriptions.Item>
          </Descriptions>
        )}
      </Card>

      {profile && (
        <>
          <Card title={`Số phép năm ${profile.year}`}>
            <Table rowKey="id" size="middle" pagination={false} dataSource={profile.balances}
              locale={{ emptyText: "Chưa có số phép" }}
              columns={[
                { title: "Loại nghỉ", dataIndex: "leaveTypeName" },
                { title: "Tổng", dataIndex: "total", align: "center" },
                { title: "Đã dùng", dataIndex: "used", align: "center" },
                { title: "Tạm giữ", dataIndex: "held", align: "center" },
                { title: "Còn lại", dataIndex: "remaining", align: "center" },
              ]} />
          </Card>
          <Card title="Dữ liệu công tháng này">
            <Table rowKey="workDate" size="middle" pagination={false} dataSource={profile.attendance}
              locale={{ emptyText: "Chưa có dữ liệu công trong tháng" }}
              columns={[
                { title: "Ngày", dataIndex: "workDate", render: fmtDate },
                { title: "Giờ vào", dataIndex: "checkIn", render: (v) => v?.slice(0, 5) ?? "—" },
                { title: "Giờ ra", dataIndex: "checkOut", render: (v) => v?.slice(0, 5) ?? "—" },
                { title: "Số giờ", dataIndex: "hours", align: "center" },
                { title: "Ghi chú", dataIndex: "note" },
              ]} />
          </Card>
        </>
      )}
    </Space>
  );
}

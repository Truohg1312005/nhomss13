import { useCallback, useEffect, useState } from "react";
import { Button, Card, List, Typography, message } from "antd";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import { api } from "../api.js";

// Đích chuyển đến theo nội dung thông báo (nhãn nút, đường dẫn)
function target(n) {
  const c = n.content || "";
  if (/yêu cầu cấp lại mật khẩu/i.test(c)) return ["Cấp mật khẩu tạm", "/tai-khoan"];
  if (/^Có đăng ký làm thêm/.test(c)) return ["Duyệt làm thêm giờ", "/duyet-lam-them"];
  if (/^Đăng ký làm thêm/.test(c)) return ["Xem làm thêm giờ", "/lam-them"];
  if (n.requestId && /đang chờ bạn duyệt/.test(c)) return ["Duyệt đơn", `/don/${n.requestId}`];
  if (n.requestId) return ["Xem đơn", `/don/${n.requestId}`];
  return null;
}

export default function Notifications() {
  const navigate = useNavigate();
  const [data, setData] = useState({ total: 0, items: [] });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [unread, setUnread] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, count] = await Promise.all([
        api.get("/api/notifications", { params: { page, pageSize: 10 } }),
        api.get("/api/notifications/unread-count"),
      ]);
      setData(list.data);
      setUnread(count.data.count);
    } catch {
      message.error("Không thể cập nhật, vui lòng thử lại");
    } finally {
      setLoading(false);
    }
  }, [page]);
  useEffect(() => { load(); }, [load]);

  const markRead = async (n) => {
    try {
      await api.post(`/api/notifications/${n.id}/read`, {});
      load();
    } catch {
      message.error("Không thể cập nhật, vui lòng thử lại");
    }
  };

  const readAll = async () => {
    try {
      await api.post("/api/notifications/read-all", {});
      message.success("Đã đánh dấu tất cả đã đọc");
      load();
    } catch {
      message.error("Không thể cập nhật, vui lòng thử lại");
    }
  };

  return (
    <Card title="Thông báo" extra={unread > 0 && <Button onClick={readAll}>Đánh dấu tất cả đã đọc</Button>}>
      <List loading={loading} dataSource={data.items} locale={{ emptyText: "Bạn chưa có thông báo nào" }}
        pagination={{ current: page, pageSize: 10, total: data.total, showSizeChanger: false, hideOnSinglePage: true, onChange: setPage }}
        renderItem={(n) => (
          <List.Item className={n.isRead ? undefined : "unread-item"} style={{ paddingInline: 12 }}
            actions={[
              target(n) && <Button key="v" type="primary" ghost size="small" onClick={async () => { const t = target(n); if (!n.isRead) await markRead(n); navigate(t[1]); }}>{target(n)[0]}</Button>,
              !n.isRead && <a key="r" onClick={() => markRead(n)}>Đánh dấu đã đọc</a>,
            ].filter(Boolean)}>
            <List.Item.Meta
              title={<Typography.Text strong={!n.isRead}>{n.content}</Typography.Text>}
              description={dayjs(n.createdAt).format("DD/MM/YYYY HH:mm")}
            />
          </List.Item>
        )} />
    </Card>
  );
}

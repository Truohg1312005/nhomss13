import { useCallback, useEffect, useState } from "react";
import { Button, Card, List, Typography, message } from "antd";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import { api } from "../api.js";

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
              n.requestId && <a key="v" onClick={async () => { if (!n.isRead) await markRead(n); navigate(`/don/${n.requestId}`); }}>Xem đơn</a>,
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

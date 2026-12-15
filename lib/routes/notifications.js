import { query, one, rows, NOW } from "../db.js";
import { notFound, ok, paging } from "../util.js";

export default [
  ["GET", "/api/notifications", undefined, async ({ q, user }) => {
    const { pageSize, offset } = paging(q);
    const unread = q.unreadOnly === "true" ? " AND NOT n.\"isRead\"" : "";
    const total = (await one(`SELECT count(*) AS n FROM notifications n WHERE n."recipientId"=$1${unread}`, [user.eid])).n;
    const items = await rows(
      `SELECT n.id, n.content, n."requestId", n."isRead", n."createdAt" FROM notifications n
       WHERE n."recipientId"=$1${unread} ORDER BY n.id DESC LIMIT ${pageSize} OFFSET ${offset}`,
      [user.eid]
    );
    return { total, items };
  }],

  ["GET", "/api/notifications/unread-count", undefined, async ({ user }) => ({
    count: (await one(`SELECT count(*) AS n FROM notifications WHERE "recipientId"=$1 AND NOT "isRead"`, [user.eid])).n,
  })],

  ["POST", "/api/notifications/read-all", undefined, async ({ user }) => {
    await query(`UPDATE notifications SET "isRead"=true, "updatedAt"=${NOW} WHERE "recipientId"=$1 AND NOT "isRead"`, [user.eid]);
    return ok("Đã đánh dấu tất cả là đã đọc");
  }],

  ["POST", "/api/notifications/:id/read", undefined, async ({ params, user }) => {
    const r = await query(`UPDATE notifications SET "isRead"=true, "updatedAt"=${NOW} WHERE id=$1 AND "recipientId"=$2`, [params.id, user.eid]);
    if (r.rowCount === 0) throw notFound("Thông báo không còn tồn tại");
    return ok("Đã đánh dấu đã đọc");
  }],
];

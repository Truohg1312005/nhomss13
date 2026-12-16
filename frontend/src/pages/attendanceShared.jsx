import { Tag } from "antd";
import dayjs from "dayjs";

export const DOW = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];

// Các nhãn trạng thái của một ngày công
export function dayTags(r) {
  const t = [];
  if (r.holiday) t.push(<Tag key="h" color="purple">{r.holiday}</Tag>);
  else if (!r.isWorkday && !r.id) t.push(<Tag key="o">Ngày nghỉ</Tag>);
  if (r.leave > 0) t.push(<Tag key="l" color="blue">{r.leave === 0.5 ? "Nghỉ phép nửa ngày" : "Nghỉ phép"}</Tag>);
  if (r.absent) t.push(<Tag key="a" color="red">Vắng</Tag>);
  if (r.flags?.includes("LATE")) t.push(<Tag key="late" color="orange">Đi muộn</Tag>);
  if (r.flags?.includes("EARLY")) t.push(<Tag key="early" color="orange">Về sớm</Tag>);
  if (r.flags?.includes("NO_OUT")) t.push(<Tag key="no" color="red">Thiếu giờ ra</Tag>);
  if (r.id && r.reviewed && r.flags?.length) t.push(<Tag key="r" color="green">Đã xác nhận</Tag>);
  if (r.source === "WEB") t.push(<Tag key="w" bordered={false}>Tự chấm</Tag>);
  if (r.source === "IMPORT") t.push(<Tag key="i" bordered={false}>Máy chấm công</Tag>);
  return t;
}
export const dateCell = (d) => `${DOW[dayjs(d).day()]}, ${dayjs(d).format("DD/MM")}`;
export const hm = (v) => (v ? v.slice(0, 5) : "—");

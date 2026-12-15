import { Card, Empty } from "antd";

export default function Placeholder({ title }) {
  return (
    <Card title={title}>
      <Empty description="Chức năng đang được xây dựng" />
    </Card>
  );
}

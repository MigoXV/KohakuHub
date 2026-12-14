import { formatBytes } from "@admin/utils/api";
import "./StatsCard.css";

export const count = (n) => (n == null ? "—" : n.toLocaleString("zh-CN"));
export const bytes = (n) =>
  n == null ? "—" : formatBytes(n).replace(" ", "\u00a0");
export const repoType = (type) =>
  ({ model: "模型", dataset: "数据集", space: "应用空间", bucket: "存储桶" })[
    type
  ] ?? type;

/** @param {{title: string, value: import("react").ReactNode, children?: import("react").ReactNode}} props */
export default function StatsCard({ title, value, children }) {
  return (
    <div className="admin-stat">
      <dt>{title}</dt>
      <dd>{value}</dd>
      {children && <dd className="admin-stat-detail">{children}</dd>}
    </div>
  );
}

export function StorageStat({ storage }) {
  return (
    <StatsCard title="账户存储用量" value={bytes(storage?.total_used)}>
      <span>公开 {bytes(storage?.public_used)}</span>
      <span>私有 {bytes(storage?.private_used)}</span>
    </StatsCard>
  );
}

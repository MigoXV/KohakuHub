import { Button, TabNav } from "@eacsu/mina-ui";
import { Link } from "react-router-dom";

import AccountAvatar from "./AccountAvatar";
import { useBucketsEnabled } from "@/features/buckets/useBucketsEnabled";

const types = [
  ["model", "模型"],
  ["dataset", "数据集"],
  ["space", "应用空间"],
];
export function ProfileTabs({ base, current = "", counts }) {
  const bucketsEnabled = useBucketsEnabled();
  const owner = encodeURIComponent(base.split("/").filter(Boolean).at(-1));
  return (
    <TabNav
      className="profile-tabs"
      label="资源导航"
      value={current || "overview"}
      items={[
        { value: "overview", label: "概览", to: base },
        ...types.map(([type, label]) => ({
          value: type + "s",
          label,
          badge: counts && <span>· {counts[type] || 0}</span>,
          to: base + "/" + type + "s",
        })),
        {
          value: "collections",
          label: "合集",
          to: "/collections?owner=" + owner,
        },
        ...(bucketsEnabled
          ? [
              {
                value: "buckets",
                label: "存储桶",
                to: "/buckets?namespace=" + owner,
              },
            ]
          : []),
      ].map(({ to, ...item }) => ({
        ...item,
        asChild: true,
        children: <Link to={to} />,
      }))}
    />
  );
}
export function ProfileIdentity({
  name,
  fullName,
  joined,
  avatar,
  description,
  children,
}) {
  return (
    <div className="profile-identity">
      <div className="profile-identity-name">
        <AccountAvatar
          namespace={name}
          namespaceLink={`/${name}`}
          className="profile-avatar"
          src={avatar}
        />
        <div>
          <h1>{name}</h1>
          <p>{fullName || "用户"}</p>
        </div>
      </div>
      {joined && (
        <p className="profile-joined">
          <span className="i-carbon-calendar" aria-hidden="true" />
          {joined}加入
        </p>
      )}
      {description && <p className="profile-bio">{description}</p>}
      {children}
    </div>
  );
}
export function StorageSummary({ quota, formatBytes, onDetails }) {
  if (!quota) return null;
  const publicUsed = quota.public_used_bytes ?? quota.public?.used_bytes ?? 0;
  const privateUsed = quota.can_see_private
    ? (quota.private_used_bytes ?? quota.private?.used_bytes ?? 0)
    : 0;
  const publicQuota = quota.public_quota_bytes ?? quota.public?.quota_bytes;
  return (
    <section className="profile-storage">
      <h2>存储用量</h2>
      <dl>
        <div>
          <dt>公开</dt>
          <dd>
            {formatBytes(publicUsed)} /{" "}
            {publicQuota == null ? "不限" : formatBytes(publicQuota)}
          </dd>
        </div>
        {quota.can_see_private && (
          <div>
            <dt>私有</dt>
            <dd>
              {formatBytes(privateUsed)} /{" "}
              {quota.private_quota_bytes == null
                ? "不限"
                : formatBytes(quota.private_quota_bytes)}
            </dd>
          </div>
        )}
        <div>
          <dt>合计</dt>
          <dd>{formatBytes(publicUsed + privateUsed)}</dd>
        </div>
      </dl>
      {onDetails && <Button onClick={onDetails}>存储明细</Button>}
    </section>
  );
}

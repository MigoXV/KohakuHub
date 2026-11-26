import { RouterLink } from "@shared/router";
import { ElButton } from "@shared/ui";
import { useBucketsEnabled } from "@/features/buckets/useBucketsEnabled";

const types = [
  ["model", "模型"],
  ["dataset", "数据集"],
  ["space", "应用空间"],
];
export function ProfileTabs({ base, current = "", counts }) {
  const bucketsEnabled = useBucketsEnabled();
  return (
    <nav className="profile-tabs" aria-label="资源导航">
      <RouterLink to={base} aria-current={!current ? "page" : undefined}>
        概览
      </RouterLink>
      {types.map(([type, label]) => (
        <RouterLink
          key={type}
          to={`${base}/${type}s`}
          aria-current={current === `${type}s` ? "page" : undefined}
        >
          {label}
          {counts && <span> · {counts[type] || 0}</span>}
        </RouterLink>
      ))}
      {bucketsEnabled && <RouterLink to={`/buckets?namespace=${encodeURIComponent(base.split("/").filter(Boolean).at(-1))}`}>存储桶</RouterLink>}
    </nav>
  );
}
export function ProfileIdentity({
  name,
  fullName,
  joined,
  avatar,
  onAvatarError,
  description,
  children,
}) {
  return (
    <div className="profile-identity">
      <div className="profile-identity-name">
        {avatar ? (
          <img src={avatar} alt={`${name} 的头像`} onError={onAvatarError} />
        ) : (
          <span className="i-carbon-user-avatar" aria-hidden="true" />
        )}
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
      {onDetails && <ElButton onClick={onDetails}>存储明细</ElButton>}
    </section>
  );
}

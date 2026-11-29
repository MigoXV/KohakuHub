import { ElProgress } from "@shared/ui";
import { formatFileSize } from "@/utils/lfs";

export default function RepositoryStorage({ storage, namespace }) {
  if (!storage) return null;
  const { used_bytes, effective_quota_bytes, percentage_used, is_inheriting } =
    storage;
  const progressColor =
    percentage_used >= 90
      ? "var(--av-danger)"
      : percentage_used >= 75
        ? "var(--av-warning)"
        : "var(--av-success)";
  return (
    <section className="repo-storage" aria-label="仓库存储">
      <h3>仓库存储</h3>
      <dl>
        <div>
          <dt>配额用量</dt>
          <dd>{used_bytes == null ? "—" : formatFileSize(used_bytes)}</dd>
        </div>
        {effective_quota_bytes != null && (
          <div>
            <dt>配额上限</dt>
            <dd>{formatFileSize(effective_quota_bytes)}</dd>
          </div>
        )}
      </dl>
      {percentage_used != null && (
        <ElProgress
          percentage={Math.min(100, Math.round(percentage_used * 100) / 100)}
          color={progressColor}
          strokeWidth={6}
          format={(percentage) => `${percentage.toFixed(2)}%`}
        />
      )}
      {is_inheriting && <p>继承 {namespace} 的配额</p>}
    </section>
  );
}

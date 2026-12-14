import { Button } from "@eacsu/mina-ui";
const kindLabel = {
  classes: "类别",
  lengths: "字符长度",
  duration: "时长（秒）",
  numeric: "数值",
};
const number = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 3 });

function Distribution({ profile: p }) {
  if (p.kind === "classes") {
    const classes = p.frequencies ?? [];
    if (!classes.length) return null;
    const max = Math.max(...classes.map(([, count]) => count));
    const description = classes
      .map(([v, n]) => String(v) + " · " + n + " 行")
      .join("，");
    return (
      <div className="dataset-dist">
        <div className="dataset-class-bars" role="img" aria-label={description}>
          {classes.map(([v, n]) => (
            <i
              key={String(v)}
              style={{ height: (n * 100) / max + "%" }}
              title={String(v) + " · " + n + " 行"}
            />
          ))}
        </div>
        <small>
          {p.unique > classes.length
            ? `${p.unique} 类 · 前 ${classes.length} 类`
            : `${p.unique} 个类别`}
        </small>
      </div>
    );
  }
  if (!p.bins?.length)
    return (
      <small className="dataset-stat-empty">
        {p.type === "audio" ? "时长未提供" : "暂无分布"}
      </small>
    );
  const max = Math.max(...p.bins);
  return (
    <div
      className={"dataset-dist " + (p.kind === "numeric" ? "" : "derived")}
      aria-label={kindLabel[p.kind] + "分布"}
    >
      <div className="dataset-hist">
        {p.bins.map((n, i) => (
          <i
            key={i}
            style={{ height: (n * 100) / max + "%" }}
            title={
              number.format(p.edges[i]) +
              " – " +
              number.format(p.edges[i + 1]) +
              " · " +
              n +
              " 行"
            }
          />
        ))}
      </div>
      <small>
        <span>{number.format(p.min)}</span>
        {p.max !== p.min && <span>{number.format(p.max)}</span>}
      </small>
    </div>
  );
}

export default function ColumnProfile({
  column,
  profile,
  fallback,
  order,
  onSort,
  disabled,
}) {
  const next =
    order === "asc" ? "降序" : order === "desc" ? "原始顺序" : "升序";
  return (
    <>
      <div className="dataset-profile-name">
        <span className="dataset-column-name" title={column}>
          {column}
        </span>
        {profile && (
          <Button
            variant="ghost"
            type="button"
            className={"dataset-sort " + (order || "")}
            aria-label={column + " · " + next}
            disabled={disabled || !profile.sortable}
            title={profile.sortable ? next : profile.reason}
            onClick={onSort}
          >
            <svg viewBox="0 0 16 17" aria-hidden="true">
              <path className="sort-up" d="m3 7 5-5 5 5z" />
              <path className="sort-down" d="m3 10 5 5 5-5z" />
            </svg>
          </Button>
        )}
      </div>
      {(profile || fallback) && (
        <span className="dataset-column-type">
          {profile
            ? [profile.type, kindLabel[profile.kind]]
                .filter(Boolean)
                .join(" · ")
            : fallback}
        </span>
      )}
      {profile && <Distribution profile={profile} />}
    </>
  );
}

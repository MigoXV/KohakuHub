import { CompactBars, Histogram } from "@eacsu/mina-charts";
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
    return (
      <div className="dataset-dist">
        <CompactBars
          data={classes.map(([v, n], i) => ({
            id: String(i),
            label: String(v),
            value: n,
          }))}
          formatValue={(n) => n + " 行"}
        />{" "}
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

  return (
    <div
      className={"dataset-dist " + (p.kind === "numeric" ? "" : "derived")}
      aria-label={kindLabel[p.kind] + "分布"}
    >
      <Histogram
        compact
        label={kindLabel[p.kind] + "分布"}
        value={{ bins: p.edges, values: p.bins }}
        formatValue={(n) => n + " 行"}
      />{" "}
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

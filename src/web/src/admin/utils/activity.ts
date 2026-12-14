export const activities = {
  commits: "提交活动",
  repositories: "仓库创建",
  users: "用户增长",
};
export type Activity = keyof typeof activities;
export type Timeline = {
  users_by_day: Record<string, number>;
  commits_by_day: Record<string, number>;
  repositories_by_day: Record<
    string,
    Partial<Record<"model" | "dataset" | "space", number>>
  >;
};

// The API returns only days with activity and may include part of the preceding day.
export function dailyActivity(
  source: Timeline,
  metric: Activity,
  days: number,
  now = Date.now(),
) {
  const labels = Array.from({ length: days }, (_, i) =>
    new Date(now - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10),
  );
  function series(label: string, read: (_day: string) => number | undefined) {
    return { label, data: labels.map((day) => read(day) ?? 0) };
  }
  const datasets =
    metric === "repositories"
      ? [
          series("模型", (d) => source.repositories_by_day[d]?.model),
          series("数据集", (d) => source.repositories_by_day[d]?.dataset),
          series("应用空间", (d) => source.repositories_by_day[d]?.space),
        ]
      : metric === "commits"
        ? [series("提交", (d) => source.commits_by_day[d])]
        : [series("新增用户", (d) => source.users_by_day[d])];
  const total = datasets.reduce(
    (n, s) => n + s.data.reduce((a, b) => a + b, 0),
    0,
  );
  return { labels, datasets, total };
}

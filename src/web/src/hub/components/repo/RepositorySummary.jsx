import { useEffect, useState } from "react";
import { TimeSeriesChart } from "@eacsu/mina-charts";
import { repoAPI, statsAPI } from "@/utils/api";
import { formatHumanReadable } from "@/utils/safetensors";
import "./RepositorySummary.css";

export function useRepositorySummary(type, namespace, name, revision) {
  const key = JSON.stringify([type, namespace, name, revision]);
  const [response, setResponse] = useState(null);
  useEffect(() => {
    if (type !== "dataset" && type !== "model") return;
    const controller = new AbortController();
    repoAPI.getSummary(type, namespace, name, revision, controller.signal).then(
      ({ data }) => {
        if (!controller.signal.aborted) setResponse({ key, data });
      },
      () => {
        if (!controller.signal.aborted) setResponse({ key, data: null });
      },
    );
    return () => controller.abort();
  }, [type, namespace, name, revision, key]);
  return response?.key === key ? response.data : null;
}

export function dailyDownloads({ stats, period }) {
  if (!Array.isArray(stats) || !period?.end) return null;
  const end = Date.parse(`${period.end}T00:00:00Z`);
  if (!Number.isFinite(end)) return null;
  const counts = new Map(stats.map(({ date, downloads }) => [date, downloads]));
  const days = Array.from({ length: 30 }, (_, index) => {
    const date = new Date(end - (29 - index) * 86_400_000)
      .toISOString()
      .slice(0, 10);
    return { date, downloads: counts.get(date) ?? 0 };
  });
  return { days, total: days.reduce((total, day) => total + day.downloads, 0) };
}

export function RepositoryDownloadTrend({ type, namespace, name }) {
  const key = JSON.stringify([type, namespace, name]);
  const [response, setResponse] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    statsAPI.getRecentStats(type, namespace, name, 30, controller.signal).then(
      ({ data }) => {
        if (!controller.signal.aborted)
          setResponse({ key, data: dailyDownloads(data) });
      },
      () => {
        if (!controller.signal.aborted) setResponse({ key, data: null });
      },
    );
    return () => controller.abort();
  }, [type, namespace, name, key]);

  const data = response?.key === key ? response.data : null;
  return (
    <section className="repo-download-trend" aria-label="近 30 天下载量">
      <details>
        <summary>
          <span>近 30 天下载量</span>
          <strong className="repo-summary-number">
            {data?.total.toLocaleString("zh-CN") ?? "—"}
          </strong>
        </summary>
        {data && (
          <div className="repo-download-plot">
            <TimeSeriesChart
              compact
              integers
              label={`${data.days[0].date} 至 ${data.days.at(-1).date}每日下载趋势`}
              dates={data.days.map((d) => d.date)}
              series={[
                {
                  label: "下载",
                  values: data.days.map((d) => d.downloads),
                  color: "var(--accent-strong)",
                },
              ]}
              formatValue={(n) => n.toLocaleString("zh-CN") + " 次"}
            />
          </div>
        )}
      </details>
    </section>
  );
}

const dtypeLabels = {
  F64: "FP64",
  F32: "FP32",
  F16: "FP16",
  F8_E4M3: "FP8 E4M3",
  F8_E5M2: "FP8 E5M2",
};

export function ModelWeights({ summary }) {
  const types = Object.entries(summary?.parameters ?? {}).sort(
    (a, b) => b[1] - a[1],
  );
  return (
    <section className="repo-weights">
      <div className="repo-summary-pair">
        <span>权重格式</span>
        <strong>Safetensors</strong>
      </div>
      <div className="repo-summary-metric">
        <span>总参数量</span>
        <strong className="repo-summary-number">
          {summary ? formatHumanReadable(summary.total) : "—"}
        </strong>
      </div>
      <div className="repo-summary-pair repo-summary-types">
        <span>张量类型</span>
        <ul aria-label="张量类型">
          {types.map(([type]) => (
            <li key={type}>{dtypeLabels[type] ?? type}</li>
          ))}
          {!types.length && <li>—</li>}
        </ul>
      </div>
    </section>
  );
}

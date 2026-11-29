import { useEffect, useState } from "react";
import { observer } from "mobx-react-lite";
import { Line } from "react-chartjs-2";
import {
  CategoryScale,
  Chart,
  Filler,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from "chart.js";
import { useThemeStore } from "@shared/theme";
import { repoAPI, statsAPI } from "@/utils/api";
import { formatHumanReadable } from "@/utils/safetensors";
import "./RepositorySummary.css";

Chart.register(
  CategoryScale,
  LinearScale,
  LineElement,
  PointElement,
  Filler,
  Tooltip,
);

export function useRepositorySummary(type, namespace, name, revision) {
  const key = JSON.stringify([type, namespace, name, revision]);
  const [response, setResponse] = useState(null);
  useEffect(() => {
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

export const RepositoryDownloadTrend = observer(
  function RepositoryDownloadTrend({ type, namespace, name }) {
    const key = JSON.stringify([type, namespace, name]);
    const [response, setResponse] = useState(null);
    const dark = useThemeStore().isDark;
    useEffect(() => {
      const controller = new AbortController();
      statsAPI
        .getRecentStats(type, namespace, name, 30, controller.signal)
        .then(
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
    const color = getComputedStyle(document.documentElement)
      .getPropertyValue(dark ? "--av-first-light" : "--accent-strong")
      .trim();
    return (
      <section className="repo-download-trend" aria-label="近 30 天下载量">
        <div>
          <h3>近 30 天下载量</h3>
          <strong className="repo-summary-number">
            {data?.total.toLocaleString("zh-CN") ?? "—"}
          </strong>
        </div>
        {data && (
          <div className="repo-download-plot">
            <Line
              aria-label={`${data.days[0].date} 至 ${data.days.at(-1).date}每日下载趋势`}
              data={{
                labels: data.days.map(({ date }) => date),
                datasets: [
                  {
                    data: data.days.map(({ downloads }) => downloads),
                    borderColor: color,
                    borderWidth: 2,
                    pointRadius: 0,
                    pointHoverRadius: 3,
                    fill: "origin",
                    backgroundColor: ({ chart: { ctx, chartArea } }) => {
                      if (!chartArea) return "transparent";
                      const gradient = ctx.createLinearGradient(
                        0,
                        chartArea.top,
                        0,
                        chartArea.bottom,
                      );
                      gradient.addColorStop(
                        0,
                        `color-mix(in srgb, ${color} 18%, transparent)`,
                      );
                      gradient.addColorStop(1, "transparent");
                      return gradient;
                    },
                  },
                ],
              }}
              options={{
                animation: false,
                maintainAspectRatio: false,
                interaction: { mode: "index", intersect: false },
                layout: { padding: 3 },
                scales: {
                  x: { display: false },
                  y: { display: false, min: 0, suggestedMax: 1 },
                },
                plugins: {
                  legend: { display: false },
                  tooltip: {
                    callbacks: {
                      label: ({ parsed }) =>
                        `${parsed.y.toLocaleString("zh-CN")} 次`,
                    },
                  },
                },
              }}
            />
          </div>
        )}
      </section>
    );
  },
);

const dtypeLabels = {
  F64: "FP64",
  F32: "FP32",
  F16: "FP16",
  F8_E4M3: "FP8 E4M3",
  F8_E5M2: "FP8 E5M2",
};

function ModelWeights({ summary }) {
  const types = Object.entries(summary?.parameters ?? {}).sort(
    (a, b) => b[1] - a[1],
  );
  return (
    <section className="repo-weights">
      <h3>Safetensors 权重</h3>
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

export function ModelRepositorySummary({ namespace, name, revision }) {
  const summary = useRepositorySummary("model", namespace, name, revision);
  return (
    <div className="repo-model-summary">
      <ModelWeights summary={summary?.safetensors} />
      <RepositoryDownloadTrend type="model" namespace={namespace} name={name} />
    </div>
  );
}

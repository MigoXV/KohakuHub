import { Button, Tabs } from "@eacsu/mina-ui";

import { useMemo, useState } from "react";
import { observer } from "mobx-react-lite";
import { Line } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
} from "chart.js";
import { useThemeStore } from "@shared/theme";
import "./ChartCard.css";

import { activities, dailyActivity } from "@admin/utils/activity";
import { Report } from "./Report";
import { count } from "./StatsCard";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
);

const units = {
  commits: "次提交",
  users: "名新增用户",
  repositories: "个新仓库",
};

const Plot = observer(function Plot({ source, metric, days, now }) {
  const dark = useThemeStore().isDark;
  const { labels, datasets, total } = useMemo(
    () => dailyActivity(source, metric, days, now),
    [source, metric, days, now],
  );
  const style = getComputedStyle(document.documentElement);
  const color = (name) => style.getPropertyValue("--" + name).trim();
  const colors = [
    color(dark ? "av-first-light" : "av-rampart-shade"),
    color(dark ? "av-startrace" : "av-verdigris-frost"),
    color("text-secondary"),
  ];
  const text = color("text-secondary");
  const multiple = datasets.length > 1;
  const period = labels[0] + " 至 " + labels.at(-1);
  if (!total)
    return (
      <p className="activity-empty" role="status">
        {period} 没有{activities[metric]}记录
      </p>
    );
  const summary = count(total) + " " + units[metric];
  const data = {
    labels,
    datasets: datasets.map((s, i) => ({
      ...s,
      borderColor: colors[i],
      backgroundColor: colors[i],
      fill: false,
      borderWidth: 2,
      pointStyle: ["circle", "rect", "rectRot"][i],
      borderDash: [[], [6, 4], [2, 4]][i],
      pointRadius: days === 7 ? 3 : multiple && days === 30 ? 2 : 0,
      pointHoverRadius: 4,
    })),
  };
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: {
        display: multiple,
        position: "bottom",
        align: "start",
        labels: {
          color: text,
          usePointStyle: true,
          pointStyleWidth: 10,
          boxHeight: 7,
          padding: 16,
        },
      },
      tooltip: {
        backgroundColor: color("bg-primary"),
        titleColor: color("text-primary"),
        bodyColor: text,
        borderColor: color("border-strong"),
        borderWidth: 1,
        padding: 12,
      },
    },
    scales: {
      x: {
        border: { display: false },
        grid: { display: false },
        ticks: {
          color: text,
          maxRotation: 0,
          maxTicksLimit: 9,
          padding: 8,
          callback: (index) => labels[index]?.slice(5).replace("-", "/"),
        },
      },
      y: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: color("border"), drawTicks: false },
        ticks: { color: text, precision: 0, padding: 10, maxTicksLimit: 5 },
      },
    },
  };
  return (
    <>
      <div className="activity-summary" aria-live="polite">
        <strong>{summary}</strong>
        <span>{period} · UTC</span>
      </div>
      <div className="activity-plot">
        <Line
          role="img"
          aria-label={activities[metric] + "，" + period + "，" + summary}
          data={data}
          options={options}
        />
      </div>
    </>
  );
});

export default function ChartCard({ report, days, setDays }) {
  const [metric, select] = useState("commits");
  const keys = Object.keys(activities);
  return (
    <section className="dashboard-section admin-chart" aria-label="活动趋势">
      <div className="activity-heading">
        <h2>活动趋势</h2>
        <div role="group" aria-label="时间范围" className="activity-period">
          {[7, 30, 90].map((d) => (
            <Button
              variant="ghost"
              key={d}
              type="button"
              aria-pressed={d === days}
              onClick={() => setDays(d)}
            >
              近 {d} 天
            </Button>
          ))}
        </div>
      </div>
      <Tabs
        label="活动类型"
        value={metric}
        onValueChange={select}
        items={keys.map((key) => ({
          value: key,
          label: activities[key],
          content: (
            <div aria-busy={report.pending}>
              <Report report={report} label="活动趋势">
                {(source) => (
                  <Plot
                    source={source}
                    metric={key}
                    days={days}
                    now={report.received}
                  />
                )}
              </Report>
            </div>
          ),
        }))}
      />
    </section>
  );
}

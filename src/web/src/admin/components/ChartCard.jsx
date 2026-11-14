import { useMemo } from "react";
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
import { useThemeStore } from "@admin/stores/theme";
import "./ChartCard.css";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
);
export default observer(function ChartCard({
  title,
  labels = [],
  datasets = [],
  height = 200,
}) {
  const dark = useThemeStore().isDark;
  const { data, options } = useMemo(() => {
    const style = getComputedStyle(document.documentElement);
    const color = (name) => style.getPropertyValue(name).trim();
    const lines = [
      color(dark ? "--av-first-light" : "--av-rampart-shade"),
      color(dark ? "--av-startrace" : "--av-verdigris-frost"),
      color("--text-secondary"),
    ];
    const text = color("--text-secondary"),
      border = color("--border");
    return {
      data: {
        labels,
        datasets: datasets.map((dataset, i) => ({
          ...dataset,
          borderColor: lines[i % lines.length],
          backgroundColor: lines[i % lines.length],
          borderWidth: 2,
          fill: false,
          tension: 0,
          pointRadius: 3,
          pointStyle: ["circle", "rect", "rectRot"][i % 3],
          borderDash: [[], [4, 4], [1, 4]][i % 3],
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: {
            position: "bottom",
            align: "start",
            labels: {
              color: text,
              usePointStyle: true,
              boxWidth: 20,
              boxHeight: 4,
              padding: 20,
              font: { family: "Noto Sans", size: 12 },
            },
          },
          tooltip: { mode: "index", intersect: false },
        },
        scales: {
          x: {
            border: { color: border },
            grid: { display: false },
            ticks: {
              color: text,
              maxRotation: 0,
              maxTicksLimit: 6,
              font: { size: 12 },
            },
          },
          y: {
            beginAtZero: true,
            border: { display: false },
            grid: { color: border },
            ticks: {
              color: text,
              precision: 0,
              maxTicksLimit: 5,
              font: { size: 12 },
            },
          },
        },
      },
    };
  }, [dark, labels, datasets]);
  return (
    <section className="admin-chart">
      <h2>{title}</h2>
      {labels.length > 0 && (
        <p className="admin-chart-period">
          {labels[0]}–{labels.at(-1)} · 每日数量
        </p>
      )}
      <div style={{ height }}>
        <Line role="img" aria-label={title} data={data} options={options} />
      </div>
    </section>
  );
});

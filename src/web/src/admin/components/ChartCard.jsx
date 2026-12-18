import { Button, Tabs } from "@eacsu/mina-ui";

import { useMemo, useState } from "react";
import { TimeSeriesChart } from "@eacsu/mina-charts";
import "./ChartCard.css";

import { activities, dailyActivity } from "@admin/utils/activity";
import { Report } from "./Report";
import { count } from "./StatsCard";

const units = {
  commits: "次提交",
  users: "名新增用户",
  repositories: "个新仓库",
};

function Plot({ source, metric, days, now }) {
  const { labels, datasets, total } = useMemo(
    () => dailyActivity(source, metric, days, now),
    [source, metric, days, now],
  );
  const period = labels[0] + " 至 " + labels.at(-1);
  if (!total)
    return (
      <p className="activity-empty" role="status">
        {period} 没有{activities[metric]}记录
      </p>
    );
  const summary = count(total) + " " + units[metric];
  return (
    <>
      <div className="activity-summary" aria-live="polite">
        <strong>{summary}</strong>
        <span>{period} · UTC</span>
      </div>
      <div className="activity-plot">
        <TimeSeriesChart
          label={activities[metric] + "，" + period + "，" + summary}
          dates={labels}
          integers
          series={datasets.map(({ label, data }, i) => ({
            label,
            values: data,
            color: [
              "var(--accent-strong)",
              "var(--av-startrace)",
              "var(--text-secondary)",
            ][i],
          }))}
        />
      </div>
    </>
  );
}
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
              selected={d === days}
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

import { Button, Loading } from "@eacsu/mina-ui";
import { useState } from "react";
import { observer } from "mobx-react-lite";
import { Link } from "react-router-dom";

import AdminLayout from "@admin/components/AdminLayout";
import StatsCard, {
  StorageStat,
  bytes,
  count,
  repoType,
} from "@admin/components/StatsCard";
import ChartCard from "@admin/components/ChartCard";
import { Report, useReport } from "@admin/components/Report";
import { useAdminStore } from "@admin/stores/admin";
import {
  getDetailedStats,
  getTopRepositories,
  getTimeseriesStats,
  getQuotaOverview,
} from "@admin/utils/api";
import "./index.css";

const topRepositories = (token) => getTopRepositories(token, 5, "commits");

function Rankings({ repos, stats }) {
  return (
    <div className="dashboard-rankings dashboard-section">
      <section>
        <h2>仓库提交排行</h2>
        <Report report={repos} label="仓库排行">
          {({ top_repositories: rows }) =>
            rows?.length ? (
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>仓库</th>
                    <th>提交次数</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.repo_type + row.repo_full_id}>
                      <td>
                        <div className="rank-name">
                          <small>{repoType(row.repo_type)}</small>
                          <span>{row.repo_full_id}</span>
                          {row.private && <small>私有</small>}
                        </div>
                      </td>
                      <td>{count(row.commit_count)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="admin-note">暂无仓库提交记录</p>
            )
          }
        </Report>
      </section>
      <section>
        <h2>贡献者排行</h2>
        <Report report={stats} label="贡献者排行">
          {({ commits }) =>
            commits?.top_contributors?.length ? (
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>用户名</th>
                    <th>提交次数</th>
                  </tr>
                </thead>
                <tbody>
                  {commits.top_contributors.map((row) => (
                    <tr key={row.username}>
                      <td>{row.username}</td>
                      <td>{count(row.commit_count)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="admin-note">暂无贡献记录</p>
            )
          }
        </Report>
      </section>
    </div>
  );
}

function Summary({
  data: { users, organizations, repositories, commits, storage, lfs },
}) {
  return (
    <>
      <dl className="admin-metrics">
        <StatsCard title="仓库" value={count(repositories?.total)}>
          {Object.entries(repositories?.by_type ?? {}).map(
            ([type, n]) =>
              n > 0 && (
                <span key={type}>
                  {repoType(type)} {count(n)}
                </span>
              ),
          )}
        </StatsCard>
        <StatsCard title="累计提交" value={count(commits?.total)} />
        <StorageStat storage={storage} />
      </dl>
      <div className="dashboard-secondary">
        <span>
          用户 <b>{count(users?.total)}</b>
        </span>
        <span>
          已启用 <b>{count(users?.active)}</b>
        </span>
        <span>
          已验证 <b>{count(users?.verified)}</b>
        </span>
        <span>
          组织 <b>{count(organizations?.total)}</b>
        </span>
        <span>
          LFS 历史记录 <b>{count(lfs?.total_objects)}</b> 条，累计{" "}
          <b>{bytes(lfs?.total_size)}</b>
        </span>
      </div>
    </>
  );
}

export default observer(function Dashboard() {
  const { token } = useAdminStore();
  const [revision, refresh] = useState(0);
  const [days, setDays] = useState(30);
  const stats = useReport(getDetailedStats, token, revision);
  const repos = useReport(topRepositories, token, revision);
  const quota = useReport(getQuotaOverview, token, revision);
  const activity = useReport(getTimeseriesStats, token, revision, days);
  const busy = [stats, repos, quota, activity].some((r) => r.pending);
  return (
    <AdminLayout>
      <div className="page-container dashboard-page">
        <div className="admin-page-heading">
          <h1>总览</h1>
          <Button
            variant="ghost"
            aria-busy={!!busy}
            disabled={busy}
            onClick={() => refresh((n) => n + 1)}
          >
            {busy && <Loading label="" />}
            <span className="i-carbon-renew" aria-hidden="true" />
            刷新统计
          </Button>
        </div>
        <Report report={quota} label="配额提醒" silent>
          {(q) => {
            const users = q.users_over_quota.length,
              repos = q.repos_over_quota.length;
            return (
              users + repos > 0 && (
                <div className="admin-notice" role="status">
                  <strong>配额提醒</strong>
                  <span>
                    {[users && users + " 个用户", repos && repos + " 个仓库"]
                      .filter(Boolean)
                      .join("、")}
                    超出配额
                  </span>
                  <Link to="/QuotaOverview">查看详情</Link>
                </div>
              )
            );
          }}
        </Report>
        <section aria-label="站点统计" aria-busy={stats.pending}>
          <Report report={stats} label="站点统计">
            {(data) => <Summary data={data} />}
          </Report>
        </section>
        <ChartCard report={activity} days={days} setDays={setDays} />
        <Rankings repos={repos} stats={stats} />
        <nav
          className="dashboard-section dashboard-quick-actions"
          aria-label="快捷操作"
        >
          <span>快捷操作</span>
          {[
            ["/users", "管理用户"],
            ["/repositories", "查看仓库"],
            ["/commits", "查看提交"],
            ["/storage", "浏览存储"],
            ["/QuotaOverview", "管理配额"],
          ].map(([to, label]) => (
            <Link key={to} to={to}>
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </AdminLayout>
  );
});

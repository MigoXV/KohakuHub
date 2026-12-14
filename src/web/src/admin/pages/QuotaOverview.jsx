import { Button, Loading, ScrollArea } from "@eacsu/mina-ui";

import { useState } from "react";
import { observer } from "mobx-react-lite";
import { Link } from "react-router-dom";

import AdminLayout from "@admin/components/AdminLayout";
import { Report, useReport } from "@admin/components/Report";
import StatsCard, {
  StorageStat,
  bytes,
  repoType,
} from "@admin/components/StatsCard";
import { useAdminStore } from "@admin/stores/admin";
import { getQuotaOverview } from "@admin/utils/api";
import "./QuotaOverview.css";

function Usage({ used, limit, percent }) {
  return (
    <div className="quota-cell">
      <span className={percent > 100 ? "text-danger" : ""}>
        {percent == null ? "—" : percent + "%"}
      </span>
      <small>
        {bytes(used)} / {limit == null ? "不限" : bytes(limit)}
      </small>
    </div>
  );
}

function QuotaAlerts({ users, repos }) {
  return (
    <section className="quota-alerts">
      <h2>配额状态</h2>
      {!users.length && !repos.length && (
        <p className="admin-note">暂无超出配额的项目</p>
      )}
      {!!users.length && (
        <>
          <h3>超出配额的用户 · {users.length}</h3>
          <ScrollArea label="超出配额的用户" className="admin-table-scroll">
            <table className="admin-table admin-compact-table">
              <thead>
                <tr>
                  <th>用户名</th>
                  <th>私有用量</th>
                  <th>公开用量</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {users.map((row) => (
                  <tr key={row.username}>
                    <td>{row.username}</td>
                    <td data-label="私有用量">
                      <Usage
                        used={row.private_used}
                        limit={row.private_quota}
                        percent={row.private_percentage}
                      />
                    </td>
                    <td data-label="公开用量">
                      <Usage
                        used={row.public_used}
                        limit={row.public_quota}
                        percent={row.public_percentage}
                      />
                    </td>
                    <td>
                      <Link to="/users">管理用户</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
        </>
      )}
      {!!repos.length && (
        <>
          <h3>超出配额的仓库 · {repos.length}</h3>
          <ScrollArea label="超出配额的仓库" className="admin-table-scroll">
            <table className="admin-table admin-compact-table">
              <thead>
                <tr>
                  <th>仓库</th>
                  <th>用量</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {repos.map((row) => (
                  <tr key={row.repo_type + row.full_id}>
                    <td>
                      {row.full_id} <small>{repoType(row.repo_type)}</small>
                    </td>
                    <td data-label="用量">
                      <Usage
                        used={row.used_bytes}
                        limit={row.quota_bytes}
                        percent={row.percentage}
                      />
                    </td>
                    <td>
                      <Link to="/repositories">查看仓库</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
        </>
      )}
    </section>
  );
}
export default observer(function QuotaOverview() {
  const { token } = useAdminStore();
  const [revision, refresh] = useState(0);
  const report = useReport(getQuotaOverview, token, revision);
  return (
    <AdminLayout>
      <div className="page-container quota-overview-page">
        <div className="admin-page-heading">
          <h1>存储配额</h1>
          <Button
            variant="ghost"
            aria-busy={!!report.pending}
            disabled={report.pending}
            onClick={() => refresh((n) => n + 1)}
          >
            {report.pending && <Loading label="" />}
            刷新
          </Button>
        </div>
        <Report report={report} label="存储配额">
          {({
            system_storage: storage,
            users_over_quota: users,
            repos_over_quota: repos,
            top_consumers: rows,
          }) => (
            <>
              <QuotaAlerts users={users} repos={repos} />
              <dl className="admin-data-section admin-metrics">
                <StorageStat storage={storage} />
                <StatsCard
                  title="LFS 历史记录累计大小"
                  value={bytes(storage?.lfs_used)}
                >
                  按历史记录累计，单独统计
                </StatsCard>
              </dl>
              <section className="admin-data-section">
                <h2>存储用量排行</h2>
                {rows.length ? (
                  <ScrollArea
                    label="存储用量排行"
                    className="admin-table-scroll"
                  >
                    <table className="admin-table admin-compact-table quota-ranking">
                      <thead>
                        <tr>
                          <th>排名</th>
                          <th>名称</th>
                          <th>存储用量</th>
                          <th>操作</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row, i) => (
                          <tr key={row.username}>
                            <td>{i + 1}</td>
                            <td>
                              {row.username}{" "}
                              <small>{row.is_org ? "组织" : "用户"}</small>
                            </td>
                            <td>{bytes(row.total_bytes)}</td>
                            <td>
                              <Link to="/users">查看</Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </ScrollArea>
                ) : (
                  <p className="admin-note">暂无存储记录</p>
                )}
              </section>
            </>
          )}
        </Report>
      </div>
    </AdminLayout>
  );
});

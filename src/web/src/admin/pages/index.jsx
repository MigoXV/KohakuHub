import "@admin/components/StatsCard.css";
import { view, bindings, cell, derived, classes, display } from "@shared/state";
import * as UI from "@shared/ui";
const { ElCard, ElTag, ElTable, ElTableColumn, ElButton, LoadingMask } = UI;
import AdminLayout from "@admin/components/AdminLayout.jsx";
import StatsCard from "@admin/components/StatsCard.jsx";
import ChartCard from "@admin/components/ChartCard.jsx";
import { useAdminStore } from "@admin/stores/admin";
import {
  getDetailedStats,
  getTopRepositories,
  getTimeseriesStats,
  getQuotaOverview,
} from "@admin/utils/api";
import { formatBytes } from "@admin/utils/api";
import { ElMessage } from "@shared/ui";
import "./index.css";
export default view(function Page_index({
  props: __props,
  lifecycle: __life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  const router = $router;
  const adminStore = useAdminStore();
  const stats = cell(null);
  const topRepos = cell([]);
  const loading = cell(false);
  const timeseriesData = cell(null);
  const chartDays = cell(30);
  const quotaOverview = cell(null);
  const hasData = derived(() => stats.value !== null);
  async function loadStats() {
    if (!adminStore.token) {
      router.push("/login");
      return;
    }
    loading.value = true;
    try {
      const [statsData, topReposData, timeseriesResult, quotaData] =
        await Promise.all([
          getDetailedStats(adminStore.token),
          getTopRepositories(adminStore.token, 5, "commits"),
          getTimeseriesStats(adminStore.token, chartDays.value),
          getQuotaOverview(adminStore.token),
        ]);
      stats.value = statsData;
      topRepos.value = topReposData.top_repositories;
      timeseriesData.value = timeseriesResult;
      quotaOverview.value = quotaData;
    } catch (error) {
      console.error("Failed to load stats:", error);
      if (error.response?.status === 401 || error.response?.status === 403) {
        ElMessage.error("管理员令牌无效，请重新登录。");
        adminStore.logout();
        router.push("/login");
      } else {
        ElMessage.error(
          error.response?.data?.detail?.error || "Failed to load system stats",
        );
      }
    } finally {
      loading.value = false;
    }
  }

  // Computed chart data for user growth
  const userGrowthChart = derived(() => {
    if (!timeseriesData.value) return null;
    const dates = Object.keys(timeseriesData.value.users_by_day).sort();
    const values = dates.map((date) => timeseriesData.value.users_by_day[date]);
    return {
      labels: dates,
      datasets: [
        {
          label: "New Users",
          data: values,
          fill: true,
          tension: 0.4,
        },
      ],
    };
  });

  // Computed chart data for repository growth
  const repoGrowthChart = derived(() => {
    if (!timeseriesData.value) return null;
    const dates = Object.keys(timeseriesData.value.repositories_by_day).sort();
    const modelData = dates.map(
      (date) => timeseriesData.value.repositories_by_day[date]?.model || 0,
    );
    const datasetData = dates.map(
      (date) => timeseriesData.value.repositories_by_day[date]?.dataset || 0,
    );
    const spaceData = dates.map(
      (date) => timeseriesData.value.repositories_by_day[date]?.space || 0,
    );
    return {
      labels: dates,
      datasets: [
        {
          label: "模型",
          data: modelData,
          fill: true,
        },
        {
          label: "数据集",
          data: datasetData,
          fill: true,
        },
        {
          label: "应用空间",
          data: spaceData,
          fill: true,
        },
      ],
    };
  });

  // Computed chart data for commit activity
  const commitActivityChart = derived(() => {
    if (!timeseriesData.value) return null;
    const dates = Object.keys(timeseriesData.value.commits_by_day).sort();
    const values = dates.map(
      (date) => timeseriesData.value.commits_by_day[date],
    );
    return {
      labels: dates,
      datasets: [
        {
          label: "提交",
          data: values,
          fill: true,
          tension: 0.4,
        },
      ],
    };
  });
  function getRepoTypeColor(type) {
    switch (type) {
      case "model":
        return "primary";
      case "dataset":
        return "success";
      case "space":
        return "warning";
      default:
        return "info";
    }
  }
  __life.onMount(() => {
    loadStats();
  });
  const _ctx = bindings(
    {
      get router() {
        return router;
      },
      get adminStore() {
        return adminStore;
      },
      get stats() {
        return stats;
      },
      get topRepos() {
        return topRepos;
      },
      get loading() {
        return loading;
      },
      get timeseriesData() {
        return timeseriesData;
      },
      get chartDays() {
        return chartDays;
      },
      get quotaOverview() {
        return quotaOverview;
      },
      get hasData() {
        return hasData;
      },
      get loadStats() {
        return loadStats;
      },
      get userGrowthChart() {
        return userGrowthChart;
      },
      get repoGrowthChart() {
        return repoGrowthChart;
      },
      get commitActivityChart() {
        return commitActivityChart;
      },
      get getRepoTypeColor() {
        return getRepoTypeColor;
      },
      get AdminLayout() {
        return AdminLayout;
      },
      get StatsCard() {
        return StatsCard;
      },
      get ChartCard() {
        return ChartCard;
      },
      get useAdminStore() {
        return useAdminStore;
      },
      get getDetailedStats() {
        return getDetailedStats;
      },
      get getTopRepositories() {
        return getTopRepositories;
      },
      get getTimeseriesStats() {
        return getTimeseriesStats;
      },
      get getQuotaOverview() {
        return getQuotaOverview;
      },
      get formatBytes() {
        return formatBytes;
      },
      get ElMessage() {
        return ElMessage;
      },
    },
    __props,
    {
      $router,
      $route,
      $refs,
    },
  );
  return () => (
    <AdminLayout>
      <div className="page-container dashboard-page">
        <div className="admin-page-heading">
          <div>
            <h1>总览</h1>
            <p className="admin-page-description">
              查看本站用户、仓库与活动概况。
            </p>
          </div>
          <ElButton onClick={_ctx.loadStats} loading={_ctx.loading}>
            刷新统计
          </ElButton>
        </div>
        <div className="stats-grid" data-loading={_ctx.loading}>
          <StatsCard
            title="用户总数"
            value={_ctx.stats?.users?.total || 0}
            subtitle={
              (_ctx.stats?.users?.active || 0) +
              " 位活跃 · " +
              (_ctx.stats?.users?.verified || 0) +
              " 位已验证"
            }
          />
          <StatsCard
            title="组织"
            value={_ctx.stats?.organizations?.total || 0}
          />
          <StatsCard
            title="仓库"
            value={_ctx.stats?.repositories?.total || 0}
            subtitle={
              "其中：" +
              (_ctx.stats?.repositories?.by_type?.model || 0) +
              " 个模型，" +
              (_ctx.stats?.repositories?.by_type?.dataset || 0) +
              " 个数据集"
            }
          />
          <StatsCard
            title="提交总数"
            value={Number(_ctx.stats?.commits?.total || 0).toLocaleString()}
          />
          <StatsCard
            title="存储总用量"
            value={_ctx.formatBytes(_ctx.stats?.storage?.total_used || 0)}
            subtitle={
              "公开 " +
              _ctx.formatBytes(_ctx.stats?.storage?.public_used || 0) +
              " · 私有 " +
              _ctx.formatBytes(_ctx.stats?.storage?.private_used || 0)
            }
          />
          <StatsCard
            title="LFS 对象"
            value={_ctx.stats?.lfs?.total_objects || 0}
            subtitle={_ctx.formatBytes(_ctx.stats?.lfs?.total_size || 0)}
          />
          {_ctx.loading && <LoadingMask />}
        </div>
        {_ctx.timeseriesData && (
          <div className="charts-grid">
            <ChartCard
              title="提交活动"
              labels={_ctx.commitActivityChart.labels}
              datasets={_ctx.commitActivityChart.datasets}
            />
            <ChartCard
              title="用户增长"
              labels={_ctx.userGrowthChart.labels}
              datasets={_ctx.userGrowthChart.datasets}
            />
            <ChartCard
              title="仓库创建"
              labels={_ctx.repoGrowthChart.labels}
              datasets={_ctx.repoGrowthChart.datasets}
            />
          </div>
        )}
        {_ctx.quotaOverview &&
        (_ctx.quotaOverview.users_over_quota.length > 0 ||
          _ctx.quotaOverview.repos_over_quota.length > 0) ? (
          <ElCard
            data-ra151fbd2={""}
            className={classes("mb-6")}
            slots={{
              header: (__slot) => (
                <>
                  <div
                    data-ra151fbd2={""}
                    className={classes("flex items-center gap-2")}
                  >
                    <div
                      data-ra151fbd2={""}
                      className={classes("i-carbon-warning text-accent")}
                    ></div>
                    <span data-ra151fbd2={""} className={classes("font-bold")}>
                      {"配额提醒"}
                    </span>
                    <ElTag data-ra151fbd2={""} type={"warning"} size={"small"}>
                      {display(
                        _ctx.quotaOverview.users_over_quota.length +
                          _ctx.quotaOverview.repos_over_quota.length,
                      )}
                    </ElTag>
                  </div>
                </>
              ),
            }}
          >
            {_ctx.quotaOverview.users_over_quota.length > 0 ? (
              <div data-ra151fbd2={""} className={classes("mb-4")}>
                <h3
                  data-ra151fbd2={""}
                  className={classes("text-sm font-semibold mb-2 text-accent")}
                >
                  {" Users Over Quota ("}
                  {display(_ctx.quotaOverview.users_over_quota.length)}
                  {") "}
                </h3>
                <ElTable
                  data-ra151fbd2={""}
                  data={_ctx.quotaOverview.users_over_quota.slice(0, 5)}
                  size={"small"}
                  stripe={true}
                >
                  <ElTableColumn
                    data-ra151fbd2={""}
                    prop={"username"}
                    label={"用户名"}
                    width={"150"}
                  ></ElTableColumn>
                  <ElTableColumn
                    data-ra151fbd2={""}
                    label={"私有"}
                    width={"150"}
                    align={"right"}
                    slots={{
                      default: ({ row }) => (
                        <>
                          <span
                            data-ra151fbd2={""}
                            className={classes({
                              "text-accent font-semibold":
                                row.private_percentage > 100,
                            })}
                          >
                            {display(row.private_percentage)}
                            {"% "}
                          </span>
                        </>
                      ),
                    }}
                  ></ElTableColumn>
                  <ElTableColumn
                    data-ra151fbd2={""}
                    label={"公开"}
                    width={"150"}
                    align={"right"}
                    slots={{
                      default: ({ row }) => (
                        <>
                          <span
                            data-ra151fbd2={""}
                            className={classes({
                              "text-accent font-semibold":
                                row.public_percentage > 100,
                            })}
                          >
                            {display(row.public_percentage)}
                            {"% "}
                          </span>
                        </>
                      ),
                    }}
                  ></ElTableColumn>
                  <ElTableColumn
                    data-ra151fbd2={""}
                    label={"操作"}
                    width={"150"}
                    align={"right"}
                    slots={{
                      default: ({ row: _row }) => (
                        <>
                          <ElButton
                            data-ra151fbd2={""}
                            type={"primary"}
                            size={"small"}
                            onClick={(_$event) => {
                              _ctx.$router.push(`/users`);
                            }}
                          >
                            {" Manage "}
                          </ElButton>
                        </>
                      ),
                    }}
                  ></ElTableColumn>
                </ElTable>
              </div>
            ) : null}
            {_ctx.quotaOverview.repos_over_quota.length > 0 ? (
              <div data-ra151fbd2={""}>
                <h3
                  data-ra151fbd2={""}
                  className={classes("text-sm font-semibold mb-2 text-accent")}
                >
                  {" Repositories Over Quota ("}
                  {display(_ctx.quotaOverview.repos_over_quota.length)}
                  {") "}
                </h3>
                <ElTable
                  data-ra151fbd2={""}
                  data={_ctx.quotaOverview.repos_over_quota.slice(0, 5)}
                  size={"small"}
                  stripe={true}
                >
                  <ElTableColumn
                    data-ra151fbd2={""}
                    label={"仓库"}
                    minWidth={"200"}
                    slots={{
                      default: ({ row }) => (
                        <>
                          <ElTag
                            data-ra151fbd2={""}
                            type={_ctx.getRepoTypeColor(row.repo_type)}
                            size={"small"}
                          >
                            {display(row.repo_type)}
                          </ElTag>
                          <span
                            data-ra151fbd2={""}
                            className={classes("ml-2 font-mono text-sm")}
                          >
                            {display(row.full_id)}
                          </span>
                        </>
                      ),
                    }}
                  ></ElTableColumn>
                  <ElTableColumn
                    data-ra151fbd2={""}
                    label={"用量"}
                    width={"120"}
                    align={"right"}
                    slots={{
                      default: ({ row }) => (
                        <>
                          <span
                            data-ra151fbd2={""}
                            className={classes("text-accent font-semibold")}
                          >
                            {display(row.percentage)}
                            {"% "}
                          </span>
                        </>
                      ),
                    }}
                  ></ElTableColumn>
                  <ElTableColumn
                    data-ra151fbd2={""}
                    label={"大小"}
                    width={"120"}
                    align={"right"}
                    slots={{
                      default: ({ row }) => (
                        <>{display(_ctx.formatBytes(row.used_bytes))}</>
                      ),
                    }}
                  ></ElTableColumn>
                  <ElTableColumn
                    data-ra151fbd2={""}
                    label={"操作"}
                    width={"150"}
                    align={"right"}
                    slots={{
                      default: ({ row: _row }) => (
                        <>
                          <ElButton
                            data-ra151fbd2={""}
                            type={"primary"}
                            size={"small"}
                            onClick={(_$event) => {
                              _ctx.$router.push(`/repositories`);
                            }}
                          >
                            {" 查看 "}
                          </ElButton>
                        </>
                      ),
                    }}
                  ></ElTableColumn>
                </ElTable>
              </div>
            ) : null}
          </ElCard>
        ) : null}
        <div className="dashboard-rankings">
          {_ctx.stats?.commits?.top_contributors?.length > 0 ? (
            <ElCard
              data-ra151fbd2={""}
              className={classes("mb-6")}
              slots={{
                header: (__slot) => (
                  <>
                    <span data-ra151fbd2={""} className={classes("font-bold")}>
                      {"贡献者排行"}
                    </span>
                  </>
                ),
              }}
            >
              <ElTable
                data-ra151fbd2={""}
                data={_ctx.stats.commits.top_contributors}
                stripe={true}
              >
                <ElTableColumn
                  data-ra151fbd2={""}
                  prop={"username"}
                  label={"用户名"}
                ></ElTableColumn>
                <ElTableColumn
                  data-ra151fbd2={""}
                  label={"提交"}
                  width={"120"}
                  align={"right"}
                  slots={{
                    default: ({ row }) => (
                      <>
                        <ElTag data-ra151fbd2={""} type={"success"}>
                          {display(row.commit_count)}
                        </ElTag>
                      </>
                    ),
                  }}
                ></ElTableColumn>
              </ElTable>
            </ElCard>
          ) : null}
          {_ctx.topRepos.length > 0 ? (
            <ElCard
              data-ra151fbd2={""}
              className={classes("mb-6")}
              slots={{
                header: (__slot) => (
                  <>
                    <span data-ra151fbd2={""} className={classes("font-bold")}>
                      {"仓库提交次数排行"}
                    </span>
                  </>
                ),
              }}
            >
              <ElTable data-ra151fbd2={""} data={_ctx.topRepos} stripe={true}>
                <ElTableColumn
                  data-ra151fbd2={""}
                  label={"仓库"}
                  minWidth={"250"}
                  slots={{
                    default: ({ row }) => (
                      <>
                        <div
                          data-ra151fbd2={""}
                          className={classes("flex items-center gap-2")}
                        >
                          <ElTag
                            data-ra151fbd2={""}
                            type={_ctx.getRepoTypeColor(row.repo_type)}
                            size={"small"}
                          >
                            {display(row.repo_type)}
                          </ElTag>
                          <span
                            data-ra151fbd2={""}
                            className={classes("font-mono")}
                          >
                            {display(row.repo_full_id)}
                          </span>
                          {row.private ? (
                            <ElTag
                              data-ra151fbd2={""}
                              type={"warning"}
                              size={"small"}
                              effect={"plain"}
                            >
                              {" 私有 "}
                            </ElTag>
                          ) : null}
                        </div>
                      </>
                    ),
                  }}
                ></ElTableColumn>
                <ElTableColumn
                  data-ra151fbd2={""}
                  label={"提交"}
                  width={"120"}
                  align={"right"}
                  slots={{
                    default: ({ row }) => (
                      <>
                        <ElTag data-ra151fbd2={""} type={"success"}>
                          {display(row.commit_count)}
                        </ElTag>
                      </>
                    ),
                  }}
                ></ElTableColumn>
              </ElTable>
            </ElCard>
          ) : null}
        </div>
        <nav className="dashboard-quick-actions" aria-label="快捷操作">
          <span>快捷操作</span>
          {[
            ["/users", "管理用户", "i-carbon-user-multiple"],
            ["/repositories", "查看仓库", "i-carbon-data-table"],
            ["/commits", "查看提交", "i-carbon-commit"],
            ["/storage", "浏览存储", "i-carbon-data-base"],
            ["/quotas", "管理配额", "i-carbon-grid"],
          ].map(([path, label, icon]) => (
            <ElButton key={path} text onClick={() => _ctx.router.push(path)}>
              <span className={icon} />
              {label}
            </ElButton>
          ))}
        </nav>
      </div>
    </AdminLayout>
  );
});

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
        ElMessage.error("Invalid admin token. Please login again.");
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
          borderColor: "#409EFF",
          backgroundColor: "rgba(64, 158, 255, 0.1)",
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
          label: "Models",
          data: modelData,
          borderColor: "#409EFF",
          backgroundColor: "rgba(64, 158, 255, 0.1)",
          fill: true,
        },
        {
          label: "Datasets",
          data: datasetData,
          borderColor: "#67C23A",
          backgroundColor: "rgba(103, 194, 58, 0.1)",
          fill: true,
        },
        {
          label: "Spaces",
          data: spaceData,
          borderColor: "#E6A23C",
          backgroundColor: "rgba(230, 162, 60, 0.1)",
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
          label: "Commits",
          data: values,
          borderColor: "#F56C6C",
          backgroundColor: "rgba(245, 108, 108, 0.1)",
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
    <>
      <AdminLayout data-ra151fbd2={""}>
        <div data-ra151fbd2={""} className={classes("page-container")}>
          <h1
            data-ra151fbd2={""}
            className={classes(
              "text-3xl font-bold mb-6 text-gray-900 dark:text-gray-100",
            )}
          >
            {" Dashboard "}
          </h1>
          <div
            data-ra151fbd2={""}
            data-loading={_ctx.loading}
            className={classes("stats-grid")}
          >
            <StatsCard
              data-ra151fbd2={""}
              title={"Total Users"}
              value={_ctx.stats?.users?.total || 0}
              subtitle={`Active: ${_ctx.stats?.users?.active || 0} | Verified: ${_ctx.stats?.users?.verified || 0}`}
              icon={"i-carbon-user-multiple"}
              color={"blue"}
            ></StatsCard>
            <StatsCard
              data-ra151fbd2={""}
              title={"Organizations"}
              value={_ctx.stats?.organizations?.total || 0}
              icon={"i-carbon-enterprise"}
              color={"purple"}
            ></StatsCard>
            <StatsCard
              data-ra151fbd2={""}
              title={"Total Repositories"}
              value={_ctx.stats?.repositories?.total || 0}
              subtitle={`Models: ${_ctx.stats?.repositories?.by_type?.model || 0} | Datasets: ${_ctx.stats?.repositories?.by_type?.dataset || 0}`}
              icon={"i-carbon-data-base"}
              color={"green"}
            ></StatsCard>
            <StatsCard
              data-ra151fbd2={""}
              title={"Total Commits"}
              value={_ctx.stats?.commits?.total || 0}
              icon={"i-carbon-version"}
              color={"orange"}
            ></StatsCard>
            <StatsCard
              data-ra151fbd2={""}
              title={"Total Storage"}
              value={_ctx.formatBytes(_ctx.stats?.storage?.total_used || 0)}
              subtitle={`Private: ${_ctx.formatBytes(_ctx.stats?.storage?.private_used || 0)} | Public: ${_ctx.formatBytes(_ctx.stats?.storage?.public_used || 0)}`}
              icon={"i-carbon-data-volume"}
              color={"cyan"}
            ></StatsCard>
            <StatsCard
              data-ra151fbd2={""}
              title={"LFS Objects"}
              value={_ctx.stats?.lfs?.total_objects || 0}
              subtitle={_ctx.formatBytes(_ctx.stats?.lfs?.total_size || 0)}
              icon={"i-carbon-document"}
              color={"pink"}
            ></StatsCard>
            {_ctx.loading ? <LoadingMask /> : null}
          </div>
          {_ctx.timeseriesData ? (
            <div data-ra151fbd2={""} className={classes("charts-grid mb-6")}>
              {_ctx.userGrowthChart ? (
                <ChartCard
                  data-ra151fbd2={""}
                  title={"User Growth (Last 30 Days)"}
                  labels={_ctx.userGrowthChart.labels}
                  datasets={_ctx.userGrowthChart.datasets}
                  height={220}
                ></ChartCard>
              ) : null}
              {_ctx.repoGrowthChart ? (
                <ChartCard
                  data-ra151fbd2={""}
                  title={"Repository Creation (Last 30 Days)"}
                  labels={_ctx.repoGrowthChart.labels}
                  datasets={_ctx.repoGrowthChart.datasets}
                  height={220}
                ></ChartCard>
              ) : null}
              {_ctx.commitActivityChart ? (
                <ChartCard
                  data-ra151fbd2={""}
                  title={"Commit Activity (Last 30 Days)"}
                  labels={_ctx.commitActivityChart.labels}
                  datasets={_ctx.commitActivityChart.datasets}
                  height={220}
                ></ChartCard>
              ) : null}
            </div>
          ) : null}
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
                        className={classes("i-carbon-warning text-orange-600")}
                      ></div>
                      <span
                        data-ra151fbd2={""}
                        className={classes("font-bold")}
                      >
                        {"Quota Warnings"}
                      </span>
                      <ElTag
                        data-ra151fbd2={""}
                        type={"warning"}
                        size={"small"}
                      >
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
                    className={classes(
                      "text-sm font-semibold mb-2 text-red-600",
                    )}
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
                      label={"Username"}
                      width={"150"}
                    ></ElTableColumn>
                    <ElTableColumn
                      data-ra151fbd2={""}
                      label={"Private"}
                      width={"150"}
                      align={"right"}
                      slots={{
                        default: ({ row }) => (
                          <>
                            <span
                              data-ra151fbd2={""}
                              className={classes({
                                "text-red-600 font-semibold":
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
                      label={"Public"}
                      width={"150"}
                      align={"right"}
                      slots={{
                        default: ({ row }) => (
                          <>
                            <span
                              data-ra151fbd2={""}
                              className={classes({
                                "text-red-600 font-semibold":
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
                      label={"Action"}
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
                    className={classes(
                      "text-sm font-semibold mb-2 text-red-600",
                    )}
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
                      label={"Repository"}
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
                      label={"Usage"}
                      width={"120"}
                      align={"right"}
                      slots={{
                        default: ({ row }) => (
                          <>
                            <span
                              data-ra151fbd2={""}
                              className={classes("text-red-600 font-semibold")}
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
                      label={"Size"}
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
                      label={"Action"}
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
                              {" View "}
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
          {_ctx.stats?.commits?.top_contributors?.length > 0 ? (
            <ElCard
              data-ra151fbd2={""}
              className={classes("mb-6")}
              slots={{
                header: (__slot) => (
                  <>
                    <span data-ra151fbd2={""} className={classes("font-bold")}>
                      {"Top Contributors"}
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
                  label={"Username"}
                ></ElTableColumn>
                <ElTableColumn
                  data-ra151fbd2={""}
                  label={"Commits"}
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
                      {"Top Repositories by Commits"}
                    </span>
                  </>
                ),
              }}
            >
              <ElTable data-ra151fbd2={""} data={_ctx.topRepos} stripe={true}>
                <ElTableColumn
                  data-ra151fbd2={""}
                  label={"Repository"}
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
                              {" Private "}
                            </ElTag>
                          ) : null}
                        </div>
                      </>
                    ),
                  }}
                ></ElTableColumn>
                <ElTableColumn
                  data-ra151fbd2={""}
                  label={"Commits"}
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
          <div data-ra151fbd2={""} className={classes("mt-8")}>
            <h2
              data-ra151fbd2={""}
              className={classes(
                "text-2xl font-bold mb-4 text-gray-900 dark:text-gray-100",
              )}
            >
              {" Quick Actions "}
            </h2>
            <div
              data-ra151fbd2={""}
              className={classes("flex gap-4 flex-wrap")}
            >
              <ElButton
                data-ra151fbd2={""}
                type={"primary"}
                onClick={(_$event) => {
                  _ctx.$router.push("/users");
                }}
                icon={"User"}
              >
                {" Manage Users "}
              </ElButton>
              <ElButton
                data-ra151fbd2={""}
                type={"success"}
                onClick={(_$event) => {
                  _ctx.$router.push("/repositories");
                }}
                icon={"DataBase"}
              >
                {" View Repositories "}
              </ElButton>
              <ElButton
                data-ra151fbd2={""}
                onClick={(_$event) => {
                  _ctx.$router.push("/commits");
                }}
                icon={"GitCommit"}
              >
                {" View Commits "}
              </ElButton>
              <ElButton
                data-ra151fbd2={""}
                onClick={(_$event) => {
                  _ctx.$router.push("/storage");
                }}
                icon={"Storage"}
              >
                {" Browse Storage "}
              </ElButton>
              <ElButton
                data-ra151fbd2={""}
                onClick={(_$event) => {
                  _ctx.$router.push("/quotas");
                }}
                icon={"DataVolume"}
              >
                {" Manage Quotas "}
              </ElButton>
              <ElButton
                data-ra151fbd2={""}
                onClick={_ctx.loadStats}
                icon={"Renew"}
              >
                {" Refresh Stats "}
              </ElButton>
            </div>
          </div>
        </div>
      </AdminLayout>
    </>
  );
});

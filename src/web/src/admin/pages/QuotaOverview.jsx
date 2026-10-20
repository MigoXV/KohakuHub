import { view, bindings, cell, classes, display } from "@shared/state";
import * as UI from "@shared/ui";
const {
  ElButton,
  ElCard,
  ElAlert,
  ElTable,
  ElTableColumn,
  ElTag,
  ElResult,
  LoadingMask,
} = UI;
import AdminLayout from "@admin/components/AdminLayout.jsx";
import { useAdminStore } from "@admin/stores/admin";
import { getQuotaOverview, formatBytes } from "@admin/utils/api";
import { ElMessage } from "@shared/ui";
import "./QuotaOverview.css";
export default view(function Page_QuotaOverview({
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
  const overview = cell(null);
  const loading = cell(false);
  function checkAuth() {
    if (!adminStore.token) {
      router.push("/login");
      return false;
    }
    return true;
  }
  async function loadOverview() {
    if (!checkAuth()) return;
    loading.value = true;
    try {
      overview.value = await getQuotaOverview(adminStore.token);
    } catch (error) {
      console.error("Failed to load quota overview:", error);
      if (error.response?.status === 401 || error.response?.status === 403) {
        ElMessage.error("Invalid admin token. Please login again.");
        adminStore.logout();
        router.push("/login");
      } else {
        ElMessage.error(
          error.response?.data?.detail?.error ||
            "Failed to load quota overview",
        );
      }
    } finally {
      loading.value = false;
    }
  }
  function navigateToUser(username) {
    router.push(`/users`);
    ElMessage.info(`Navigate to user: ${username}`);
  }
  function navigateToRepo() {
    router.push(`/repositories`);
  }
  __life.onMount(() => {
    loadOverview();
  });
  const _ctx = bindings(
    {
      get router() {
        return router;
      },
      get adminStore() {
        return adminStore;
      },
      get overview() {
        return overview;
      },
      get loading() {
        return loading;
      },
      get checkAuth() {
        return checkAuth;
      },
      get loadOverview() {
        return loadOverview;
      },
      get navigateToUser() {
        return navigateToUser;
      },
      get navigateToRepo() {
        return navigateToRepo;
      },
      get AdminLayout() {
        return AdminLayout;
      },
      get useAdminStore() {
        return useAdminStore;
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
      <AdminLayout data-r261dd907={""}>
        <div data-r261dd907={""} className={classes("page-container")}>
          <div
            data-r261dd907={""}
            className={classes("flex justify-between items-center mb-6")}
          >
            <h1
              data-r261dd907={""}
              className={classes(
                "text-3xl font-bold text-gray-900 dark:text-gray-100",
              )}
            >
              {" Quota Overview "}
            </h1>
            <ElButton
              data-r261dd907={""}
              onClick={_ctx.loadOverview}
              icon={"Refresh"}
              loading={_ctx.loading}
            >
              {" Refresh "}
            </ElButton>
          </div>
          <div data-r261dd907={""} data-loading={_ctx.loading}>
            <ElCard
              data-r261dd907={""}
              className={classes("mb-6")}
              slots={{
                header: (__slot) => (
                  <>
                    <div
                      data-r261dd907={""}
                      className={classes("flex items-center gap-2")}
                    >
                      <div
                        data-r261dd907={""}
                        className={classes(
                          "i-carbon-data-volume text-blue-600 text-xl",
                        )}
                      ></div>
                      <span
                        data-r261dd907={""}
                        className={classes("font-bold text-lg")}
                      >
                        {"System Storage"}
                      </span>
                    </div>
                  </>
                ),
              }}
            >
              {_ctx.overview ? (
                <div data-r261dd907={""} className={classes("storage-summary")}>
                  <div
                    data-r261dd907={""}
                    className={classes(
                      "grid grid-cols-1 md:grid-cols-3 gap-4 mb-4",
                    )}
                  >
                    <div data-r261dd907={""} className={classes("stat-box")}>
                      <div
                        data-r261dd907={""}
                        className={classes("stat-label")}
                      >
                        {"Private Storage"}
                      </div>
                      <div
                        data-r261dd907={""}
                        className={classes("stat-value")}
                      >
                        {display(
                          _ctx.formatBytes(
                            _ctx.overview.system_storage.private_used,
                          ),
                        )}
                      </div>
                    </div>
                    <div data-r261dd907={""} className={classes("stat-box")}>
                      <div
                        data-r261dd907={""}
                        className={classes("stat-label")}
                      >
                        {"Public Storage"}
                      </div>
                      <div
                        data-r261dd907={""}
                        className={classes("stat-value")}
                      >
                        {display(
                          _ctx.formatBytes(
                            _ctx.overview.system_storage.public_used,
                          ),
                        )}
                      </div>
                    </div>
                    <div data-r261dd907={""} className={classes("stat-box")}>
                      <div
                        data-r261dd907={""}
                        className={classes("stat-label")}
                      >
                        {"LFS Storage"}
                      </div>
                      <div
                        data-r261dd907={""}
                        className={classes("stat-value")}
                      >
                        {display(
                          _ctx.formatBytes(
                            _ctx.overview.system_storage.lfs_used,
                          ),
                        )}
                      </div>
                    </div>
                  </div>
                  <div data-r261dd907={""} className={classes("total-storage")}>
                    <div
                      data-r261dd907={""}
                      className={classes("total-storage-label")}
                    >
                      {"Total Storage Used"}
                    </div>
                    <div
                      data-r261dd907={""}
                      className={classes("total-storage-value")}
                    >
                      {display(
                        _ctx.formatBytes(
                          _ctx.overview.system_storage.total_used,
                        ),
                      )}
                    </div>
                  </div>
                </div>
              ) : null}
            </ElCard>
            {_ctx.overview &&
            (_ctx.overview.users_over_quota.length > 0 ||
              _ctx.overview.repos_over_quota.length > 0) ? (
              <div data-r261dd907={""} className={classes("mb-6")}>
                <ElAlert
                  data-r261dd907={""}
                  type={"warning"}
                  closable={false}
                  showIcon={true}
                  className={classes("mb-4")}
                  slots={{
                    title: (__slot) => (
                      <>
                        <span
                          data-r261dd907={""}
                          className={classes("font-bold")}
                        >
                          {display(
                            _ctx.overview.users_over_quota.length +
                              _ctx.overview.repos_over_quota.length,
                          )}
                          {" Warning(s) Detected "}
                        </span>
                      </>
                    ),
                  }}
                >
                  {
                    " Some users or repositories have exceeded their storage quotas. "
                  }
                </ElAlert>
                {_ctx.overview.users_over_quota.length > 0 ? (
                  <ElCard
                    data-r261dd907={""}
                    className={classes("mb-4")}
                    slots={{
                      header: (__slot) => (
                        <>
                          <div
                            data-r261dd907={""}
                            className={classes("flex items-center gap-2")}
                          >
                            <div
                              data-r261dd907={""}
                              className={classes(
                                "i-carbon-warning-alt text-red-600 text-xl",
                              )}
                            ></div>
                            <span
                              data-r261dd907={""}
                              className={classes("font-bold")}
                            >
                              {" Users Over Quota ("}
                              {display(_ctx.overview.users_over_quota.length)}
                              {") "}
                            </span>
                          </div>
                        </>
                      ),
                    }}
                  >
                    <ElTable
                      data-r261dd907={""}
                      data={_ctx.overview.users_over_quota}
                      stripe={true}
                    >
                      <ElTableColumn
                        data-r261dd907={""}
                        prop={"username"}
                        label={"Username"}
                        width={"180"}
                        slots={{
                          default: ({ row }) => (
                            <>
                              <ElButton
                                data-r261dd907={""}
                                type={"text"}
                                onClick={(_$event) => {
                                  _ctx.navigateToUser(row.username);
                                }}
                              >
                                {display(row.username)}
                              </ElButton>
                            </>
                          ),
                        }}
                      ></ElTableColumn>
                      <ElTableColumn
                        data-r261dd907={""}
                        label={"Private Usage"}
                        width={"200"}
                        slots={{
                          default: ({ row }) => (
                            <>
                              <div
                                data-r261dd907={""}
                                className={classes("quota-cell")}
                              >
                                <span
                                  data-r261dd907={""}
                                  className={classes({
                                    "text-red-600 font-semibold":
                                      row.private_percentage > 100,
                                    "text-orange-600":
                                      row.private_percentage > 90,
                                  })}
                                >
                                  {display(row.private_percentage)}
                                  {"% "}
                                </span>
                                <div
                                  data-r261dd907={""}
                                  className={classes("text-xs text-gray-500")}
                                >
                                  {display(_ctx.formatBytes(row.private_used))}
                                  {" / "}
                                  {display(_ctx.formatBytes(row.private_quota))}
                                </div>
                              </div>
                            </>
                          ),
                        }}
                      ></ElTableColumn>
                      <ElTableColumn
                        data-r261dd907={""}
                        label={"Public Usage"}
                        width={"200"}
                        slots={{
                          default: ({ row }) => (
                            <>
                              <div
                                data-r261dd907={""}
                                className={classes("quota-cell")}
                              >
                                <span
                                  data-r261dd907={""}
                                  className={classes({
                                    "text-red-600 font-semibold":
                                      row.public_percentage > 100,
                                    "text-orange-600":
                                      row.public_percentage > 90,
                                  })}
                                >
                                  {display(row.public_percentage)}
                                  {"% "}
                                </span>
                                <div
                                  data-r261dd907={""}
                                  className={classes("text-xs text-gray-500")}
                                >
                                  {display(_ctx.formatBytes(row.public_used))}
                                  {" / "}
                                  {display(_ctx.formatBytes(row.public_quota))}
                                </div>
                              </div>
                            </>
                          ),
                        }}
                      ></ElTableColumn>
                      <ElTableColumn
                        data-r261dd907={""}
                        label={"Action"}
                        width={"150"}
                        align={"right"}
                        slots={{
                          default: ({ row }) => (
                            <>
                              <ElButton
                                data-r261dd907={""}
                                type={"primary"}
                                size={"small"}
                                onClick={(_$event) => {
                                  _ctx.navigateToUser(row.username);
                                }}
                              >
                                {" Manage "}
                              </ElButton>
                            </>
                          ),
                        }}
                      ></ElTableColumn>
                    </ElTable>
                  </ElCard>
                ) : null}
                {_ctx.overview.repos_over_quota.length > 0 ? (
                  <ElCard
                    data-r261dd907={""}
                    className={classes("mb-4")}
                    slots={{
                      header: (__slot) => (
                        <>
                          <div
                            data-r261dd907={""}
                            className={classes("flex items-center gap-2")}
                          >
                            <div
                              data-r261dd907={""}
                              className={classes(
                                "i-carbon-warning-alt text-orange-600 text-xl",
                              )}
                            ></div>
                            <span
                              data-r261dd907={""}
                              className={classes("font-bold")}
                            >
                              {" Repositories Over Quota ("}
                              {display(_ctx.overview.repos_over_quota.length)}
                              {") "}
                            </span>
                          </div>
                        </>
                      ),
                    }}
                  >
                    <ElTable
                      data-r261dd907={""}
                      data={_ctx.overview.repos_over_quota}
                      stripe={true}
                    >
                      <ElTableColumn
                        data-r261dd907={""}
                        label={"Repository"}
                        minWidth={"250"}
                        slots={{
                          default: ({ row }) => (
                            <>
                              <div
                                data-r261dd907={""}
                                className={classes("flex items-center gap-2")}
                              >
                                <ElTag
                                  data-r261dd907={""}
                                  type={
                                    row.repo_type === "model"
                                      ? "primary"
                                      : row.repo_type === "dataset"
                                        ? "success"
                                        : "warning"
                                  }
                                  size={"small"}
                                >
                                  {display(row.repo_type)}
                                </ElTag>
                                <span
                                  data-r261dd907={""}
                                  className={classes("font-mono text-sm")}
                                >
                                  {display(row.full_id)}
                                </span>
                              </div>
                            </>
                          ),
                        }}
                      ></ElTableColumn>
                      <ElTableColumn
                        data-r261dd907={""}
                        label={"Usage"}
                        width={"200"}
                        slots={{
                          default: ({ row }) => (
                            <>
                              <div
                                data-r261dd907={""}
                                className={classes("quota-cell")}
                              >
                                <span
                                  data-r261dd907={""}
                                  className={classes(
                                    "text-red-600 font-semibold",
                                  )}
                                >
                                  {display(row.percentage)}
                                  {"% "}
                                </span>
                                <div
                                  data-r261dd907={""}
                                  className={classes("text-xs text-gray-500")}
                                >
                                  {display(_ctx.formatBytes(row.used_bytes))}
                                  {" / "}
                                  {display(_ctx.formatBytes(row.quota_bytes))}
                                </div>
                              </div>
                            </>
                          ),
                        }}
                      ></ElTableColumn>
                      <ElTableColumn
                        data-r261dd907={""}
                        label={"Action"}
                        width={"150"}
                        align={"right"}
                        slots={{
                          default: ({ row: _row }) => (
                            <>
                              <ElButton
                                data-r261dd907={""}
                                type={"primary"}
                                size={"small"}
                                onClick={(_$event) => {
                                  _ctx.navigateToRepo();
                                }}
                              >
                                {" View "}
                              </ElButton>
                            </>
                          ),
                        }}
                      ></ElTableColumn>
                    </ElTable>
                  </ElCard>
                ) : null}
              </div>
            ) : null}
            <ElCard
              data-r261dd907={""}
              className={classes("mb-6")}
              slots={{
                header: (__slot) => (
                  <>
                    <div
                      data-r261dd907={""}
                      className={classes("flex items-center gap-2")}
                    >
                      <div
                        data-r261dd907={""}
                        className={classes(
                          "i-carbon-chart-bar text-purple-600 text-xl",
                        )}
                      ></div>
                      <span
                        data-r261dd907={""}
                        className={classes("font-bold")}
                      >
                        {"Top Storage Consumers"}
                      </span>
                    </div>
                  </>
                ),
              }}
            >
              {_ctx.overview ? (
                <ElTable
                  data-r261dd907={""}
                  data={_ctx.overview.top_consumers}
                  stripe={true}
                  maxHeight={"400"}
                >
                  <ElTableColumn
                    data-r261dd907={""}
                    label={"Rank"}
                    width={"80"}
                    align={"center"}
                    slots={{
                      default: ({ $index: _$index }) => (
                        <>
                          <ElTag
                            data-r261dd907={""}
                            type={
                              _ctx.$index === 0
                                ? "warning"
                                : _ctx.$index === 1
                                  ? "info"
                                  : ""
                            }
                            size={"small"}
                          >
                            {" #"}
                            {display(_ctx.$index + 1)}
                          </ElTag>
                        </>
                      ),
                    }}
                  ></ElTableColumn>
                  <ElTableColumn
                    data-r261dd907={""}
                    label={"Name"}
                    minWidth={"200"}
                    slots={{
                      default: ({ row }) => (
                        <>
                          <div
                            data-r261dd907={""}
                            className={classes("flex items-center gap-2")}
                          >
                            <div
                              data-r261dd907={""}
                              className={classes(
                                row.is_org
                                  ? "i-carbon-enterprise text-purple-600"
                                  : "i-carbon-user text-blue-600",
                              )}
                            ></div>
                            <span
                              data-r261dd907={""}
                              className={classes("font-semibold")}
                            >
                              {display(row.username)}
                            </span>
                            {row.is_org ? (
                              <ElTag
                                data-r261dd907={""}
                                type={"info"}
                                size={"small"}
                                effect={"plain"}
                              >
                                {" Organization "}
                              </ElTag>
                            ) : null}
                          </div>
                        </>
                      ),
                    }}
                  ></ElTableColumn>
                  <ElTableColumn
                    data-r261dd907={""}
                    label={"Total Storage"}
                    width={"180"}
                    align={"right"}
                    slots={{
                      default: ({ row }) => (
                        <>
                          <span
                            data-r261dd907={""}
                            className={classes("font-mono font-semibold")}
                          >
                            {display(_ctx.formatBytes(row.total_bytes))}
                          </span>
                        </>
                      ),
                    }}
                  ></ElTableColumn>
                  <ElTableColumn
                    data-r261dd907={""}
                    label={"Action"}
                    width={"120"}
                    align={"right"}
                    slots={{
                      default: ({ row }) => (
                        <>
                          <ElButton
                            data-r261dd907={""}
                            size={"small"}
                            onClick={(_$event) => {
                              _ctx.navigateToUser(row.username);
                            }}
                          >
                            {" View "}
                          </ElButton>
                        </>
                      ),
                    }}
                  ></ElTableColumn>
                </ElTable>
              ) : null}
            </ElCard>
            {_ctx.overview &&
            _ctx.overview.users_over_quota.length === 0 &&
            _ctx.overview.repos_over_quota.length === 0 ? (
              <ElResult
                data-r261dd907={""}
                icon={"success"}
                title={"All Clear!"}
                subTitle={
                  "No users or repositories are over their storage quotas."
                }
                className={classes("mb-6")}
              ></ElResult>
            ) : null}
            {_ctx.loading ? <LoadingMask /> : null}
          </div>
        </div>
      </AdminLayout>
    </>
  );
});

import { view, bindings, cell, classes, display } from "@shared/state";
import * as UI from "@shared/ui";
const { ElButton, ElTable, ElTableColumn, ElTag, LoadingMask } = UI;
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
        ElMessage.error("管理员令牌无效，请重新登录。");
        adminStore.logout();
        router.push("/login");
      } else {
        ElMessage.error(
          error.response?.data?.detail?.error ||
            "加载配额失败，请刷新重试。",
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
    <AdminLayout>
      <div className="page-container quota-overview-page">
        <div className="admin-page-heading">
          <div>
            <h1>存储配额</h1>
            <p className="admin-page-description">查看用户与仓库的存储用量。</p>
          </div>
          <ElButton onClick={_ctx.loadOverview} loading={_ctx.loading}>
            刷新
          </ElButton>
        </div>
        {_ctx.loading && <LoadingMask />}
        {_ctx.overview && (
          <>
            <div className="admin-summary-grid">
              {[
                ["私有存储", "private_used"],
                ["公开存储", "public_used"],
                ["LFS 存储", "lfs_used"],
                ["总存储", "total_used"],
              ].map(([label, key]) => (
                <div className="admin-summary-stat" key={key}>
                  <span>{label}</span>
                  <strong>
                    {_ctx.formatBytes(_ctx.overview.system_storage?.[key] || 0)}
                  </strong>
                </div>
              ))}
            </div>
            <section className="admin-data-section">
              <h2>配额状态</h2>
              {!_ctx.overview.users_over_quota?.length &&
              !_ctx.overview.repos_over_quota?.length ? (
                <div className="admin-empty-panel">
                  <h3>暂无超出配额的项目</h3>
                  <p>当前没有用户或仓库超出存储配额。</p>
                </div>
              ) : (
                <>
                  {!!_ctx.overview.users_over_quota?.length && (
                    <>
                      <h3>超出配额的用户</h3>
                      <ElTable
                        data-r261dd907={""}
                        data={_ctx.overview.users_over_quota}
                        stripe={true}
                      >
                        <ElTableColumn
                          data-r261dd907={""}
                          prop={"username"}
                          label={"用户名"}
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
                          label={"私有用量"}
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
                                      "text-accent font-semibold":
                                        row.private_percentage > 100,
                                      "text-accent":
                                        row.private_percentage > 90,
                                    })}
                                  >
                                    {display(row.private_percentage)}
                                    {"% "}
                                  </span>
                                  <div
                                    data-r261dd907={""}
                                    className={classes("text-xs text-muted")}
                                  >
                                    {display(
                                      _ctx.formatBytes(row.private_used),
                                    )}
                                    {" / "}
                                    {display(
                                      _ctx.formatBytes(row.private_quota),
                                    )}
                                  </div>
                                </div>
                              </>
                            ),
                          }}
                        ></ElTableColumn>
                        <ElTableColumn
                          data-r261dd907={""}
                          label={"公开用量"}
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
                                      "text-accent font-semibold":
                                        row.public_percentage > 100,
                                      "text-accent": row.public_percentage > 90,
                                    })}
                                  >
                                    {display(row.public_percentage)}
                                    {"% "}
                                  </span>
                                  <div
                                    data-r261dd907={""}
                                    className={classes("text-xs text-muted")}
                                  >
                                    {display(_ctx.formatBytes(row.public_used))}
                                    {" / "}
                                    {display(
                                      _ctx.formatBytes(row.public_quota),
                                    )}
                                  </div>
                                </div>
                              </>
                            ),
                          }}
                        ></ElTableColumn>
                        <ElTableColumn
                          data-r261dd907={""}
                          label={"操作"}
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
                    </>
                  )}
                  {!!_ctx.overview.repos_over_quota?.length && (
                    <>
                      <h3>超出配额的仓库</h3>
                      <ElTable
                        data-r261dd907={""}
                        data={_ctx.overview.repos_over_quota}
                        stripe={true}
                      >
                        <ElTableColumn
                          data-r261dd907={""}
                          label={"仓库"}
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
                          label={"用量"}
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
                                      "text-accent font-semibold",
                                    )}
                                  >
                                    {display(row.percentage)}
                                    {"% "}
                                  </span>
                                  <div
                                    data-r261dd907={""}
                                    className={classes("text-xs text-muted")}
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
                          label={"操作"}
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
                                  {" 查看 "}
                                </ElButton>
                              </>
                            ),
                          }}
                        ></ElTableColumn>
                      </ElTable>
                    </>
                  )}
                </>
              )}
            </section>
            <section className="admin-data-section">
              <h2>存储用量排行</h2>
              {_ctx.overview.top_consumers?.length ? (
                <ElTable
                  data-r261dd907={""}
                  data={_ctx.overview.top_consumers}
                  stripe={true}
                  maxHeight={"400"}
                >
                  <ElTableColumn
                    data-r261dd907={""}
                    label={"排名"}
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
                    label={"名称"}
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
                                  ? "i-carbon-enterprise text-accent"
                                  : "i-carbon-user text-accent",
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
                                {" 组织： "}
                              </ElTag>
                            ) : null}
                          </div>
                        </>
                      ),
                    }}
                  ></ElTableColumn>
                  <ElTableColumn
                    data-r261dd907={""}
                    label={"存储总用量"}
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
                    label={"操作"}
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
                            {" 查看 "}
                          </ElButton>
                        </>
                      ),
                    }}
                  ></ElTableColumn>
                </ElTable>
              ) : (
                <div className="admin-empty-panel">
                  <h3>暂无数据</h3>
                  <p>存储用量排行数据不可用。</p>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AdminLayout>
  );
});

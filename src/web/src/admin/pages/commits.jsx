import {
  view,
  bindings,
  cell,
  derived,
  classes,
  styleObject,
  display,
} from "@shared/state";
import * as UI from "@shared/ui";
const {
  ElCard,
  ElFormItem,
  ElInput,
  ElButton,
  ElEmpty,
  ElTable,
  ElTableColumn,
  ElTag,
  ElPagination,
} = UI;
import AdminLayout from "@admin/components/AdminLayout.jsx";
import { useAdminStore } from "@admin/stores/admin";
import { listCommits } from "@admin/utils/api";
import { ElMessage } from "@shared/ui";
import dayjs from "dayjs";
import "./commits.css";
export default view(function Page_commits({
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
  const commits = cell([]);
  const loading = cell(false);

  // Filters
  const filterRepoId = cell("");
  const filterUsername = cell("");

  // Pagination
  const currentPage = cell(1);
  const pageSize = cell(20);

  // Sorting
  const sortBy = cell("created_at");
  const sortOrder = cell("descending");

  // Computed sorted commits
  const sortedCommits = derived(() => {
    if (!commits.value || commits.value.length === 0) return [];
    const sorted = [...commits.value];
    sorted.sort((a, b) => {
      let aVal, bVal;
      switch (sortBy.value) {
        case "id":
          aVal = a.id;
          bVal = b.id;
          break;
        case "created_at":
          aVal = new Date(a.created_at).getTime();
          bVal = new Date(b.created_at).getTime();
          break;
        case "username":
          aVal = a.username?.toLowerCase() || "";
          bVal = b.username?.toLowerCase() || "";
          break;
        case "repo_full_id":
          aVal = a.repo_full_id?.toLowerCase() || "";
          bVal = b.repo_full_id?.toLowerCase() || "";
          break;
        default:
          aVal = a[sortBy.value];
          bVal = b[sortBy.value];
      }
      if (sortOrder.value === "ascending") {
        return aVal > bVal ? 1 : aVal < bVal ? -1 : 0;
      } else {
        return aVal < bVal ? 1 : aVal > bVal ? -1 : 0;
      }
    });
    return sorted;
  });
  function checkAuth() {
    if (!adminStore.token) {
      router.push("/login");
      return false;
    }
    return true;
  }
  async function loadCommits() {
    if (!checkAuth()) return;
    loading.value = true;
    try {
      const response = await listCommits(adminStore.token, {
        repo_full_id: filterRepoId.value || undefined,
        username: filterUsername.value || undefined,
        limit: pageSize.value,
        offset: (currentPage.value - 1) * pageSize.value,
      });
      commits.value = response.commits;
    } catch (error) {
      console.error("Failed to load commits:", error);
      if (error.response?.status === 401 || error.response?.status === 403) {
        ElMessage.error("Invalid admin token. Please login again.");
        adminStore.logout();
        router.push("/login");
      } else {
        ElMessage.error(
          error.response?.data?.detail?.error || "Failed to load commits",
        );
      }
    } finally {
      loading.value = false;
    }
  }
  function formatDate(dateStr) {
    return dayjs(dateStr).format("YYYY-MM-DD HH:mm:ss");
  }
  function handleSortChange({ prop, order }) {
    if (!prop || !order) {
      sortBy.value = "created_at";
      sortOrder.value = "descending";
      return;
    }
    sortBy.value = prop;
    sortOrder.value = order;
  }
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
  function truncateCommitId(commitId) {
    return commitId?.substring(0, 8) || "";
  }
  function truncateMessage(message, maxLength = 100) {
    if (!message) return "";
    return message.length > maxLength
      ? message.substring(0, maxLength) + "..."
      : message;
  }
  function applyFilters() {
    currentPage.value = 1;
    loadCommits();
  }
  function resetFilters() {
    filterRepoId.value = "";
    filterUsername.value = "";
    currentPage.value = 1;
    loadCommits();
  }
  __life.onMount(() => {
    loadCommits();
  });
  const _ctx = bindings(
    {
      get router() {
        return router;
      },
      get adminStore() {
        return adminStore;
      },
      get commits() {
        return commits;
      },
      get loading() {
        return loading;
      },
      get filterRepoId() {
        return filterRepoId;
      },
      get filterUsername() {
        return filterUsername;
      },
      get currentPage() {
        return currentPage;
      },
      get pageSize() {
        return pageSize;
      },
      get sortBy() {
        return sortBy;
      },
      get sortOrder() {
        return sortOrder;
      },
      get sortedCommits() {
        return sortedCommits;
      },
      get checkAuth() {
        return checkAuth;
      },
      get loadCommits() {
        return loadCommits;
      },
      get formatDate() {
        return formatDate;
      },
      get handleSortChange() {
        return handleSortChange;
      },
      get getRepoTypeColor() {
        return getRepoTypeColor;
      },
      get truncateCommitId() {
        return truncateCommitId;
      },
      get truncateMessage() {
        return truncateMessage;
      },
      get applyFilters() {
        return applyFilters;
      },
      get resetFilters() {
        return resetFilters;
      },
      get AdminLayout() {
        return AdminLayout;
      },
      get useAdminStore() {
        return useAdminStore;
      },
      get listCommits() {
        return listCommits;
      },
      get ElMessage() {
        return ElMessage;
      },
      get dayjs() {
        return dayjs;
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
      <AdminLayout data-ra57a1f0a={""}>
        <div data-ra57a1f0a={""} className={classes("page-container")}>
          <div
            data-ra57a1f0a={""}
            className={classes("flex justify-between items-center mb-6")}
          >
            <h1
              data-ra57a1f0a={""}
              className={classes(
                "text-3xl font-bold text-gray-900 dark:text-gray-100",
              )}
            >
              {" Commit History "}
            </h1>
          </div>
          <ElCard data-ra57a1f0a={""} className={classes("mb-4")}>
            <div
              data-ra57a1f0a={""}
              className={classes("flex gap-4 items-end")}
            >
              <ElFormItem
                data-ra57a1f0a={""}
                label={"Repository ID"}
                className={classes("mb-0")}
              >
                <ElInput
                  data-ra57a1f0a={""}
                  modelValue={_ctx.filterRepoId ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.filterRepoId = $event;
                  }}
                  placeholder={"e.g., org/repo-name"}
                  clearable={true}
                  style={styleObject("width: 250px")}
                ></ElInput>
              </ElFormItem>
              <ElFormItem
                data-ra57a1f0a={""}
                label={"Author"}
                className={classes("mb-0")}
              >
                <ElInput
                  data-ra57a1f0a={""}
                  modelValue={_ctx.filterUsername ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.filterUsername = $event;
                  }}
                  placeholder={"Filter by username"}
                  clearable={true}
                  style={styleObject("width: 200px")}
                ></ElInput>
              </ElFormItem>
              <ElButton
                data-ra57a1f0a={""}
                type={"primary"}
                onClick={_ctx.applyFilters}
              >
                {"Apply Filters"}
              </ElButton>
              <ElButton data-ra57a1f0a={""} onClick={_ctx.resetFilters}>
                {"Reset"}
              </ElButton>
            </div>
          </ElCard>
          <ElCard data-ra57a1f0a={""}>
            {!_ctx.loading && _ctx.commits.length === 0 ? (
              <ElEmpty
                data-ra57a1f0a={""}
                description={"No commits found"}
              ></ElEmpty>
            ) : (
              <ElTable
                data-ra57a1f0a={""}
                data={_ctx.sortedCommits}
                loading={_ctx.loading}
                stripe={true}
                onSortChange={_ctx.handleSortChange}
                defaultSort={{
                  prop: "created_at",
                  order: "descending",
                }}
              >
                <ElTableColumn
                  data-ra57a1f0a={""}
                  prop={"id"}
                  label={"ID"}
                  width={"80"}
                  sortable={"custom"}
                ></ElTableColumn>
                <ElTableColumn
                  data-ra57a1f0a={""}
                  label={"Commit SHA"}
                  width={"120"}
                  slots={{
                    default: ({ row }) => (
                      <>
                        <code
                          data-ra57a1f0a={""}
                          className={classes(
                            "text-xs font-mono text-gray-600 dark:text-gray-400",
                          )}
                        >
                          {display(_ctx.truncateCommitId(row.commit_id))}
                        </code>
                      </>
                    ),
                  }}
                ></ElTableColumn>
                <ElTableColumn
                  data-ra57a1f0a={""}
                  prop={"repo_full_id"}
                  label={"Repository"}
                  minWidth={"200"}
                  sortable={"custom"}
                  slots={{
                    default: ({ row }) => (
                      <>
                        <div
                          data-ra57a1f0a={""}
                          className={classes("flex items-center gap-2")}
                        >
                          <ElTag
                            data-ra57a1f0a={""}
                            type={_ctx.getRepoTypeColor(row.repo_type)}
                            size={"small"}
                          >
                            {display(row.repo_type)}
                          </ElTag>
                          <span
                            data-ra57a1f0a={""}
                            className={classes("font-mono text-sm")}
                          >
                            {display(row.repo_full_id)}
                          </span>
                        </div>
                      </>
                    ),
                  }}
                ></ElTableColumn>
                <ElTableColumn
                  data-ra57a1f0a={""}
                  prop={"branch"}
                  label={"Branch"}
                  width={"120"}
                ></ElTableColumn>
                <ElTableColumn
                  data-ra57a1f0a={""}
                  prop={"username"}
                  label={"Author"}
                  width={"150"}
                  sortable={"custom"}
                ></ElTableColumn>
                <ElTableColumn
                  data-ra57a1f0a={""}
                  label={"Message"}
                  minWidth={"250"}
                  slots={{
                    default: ({ row }) => (
                      <>
                        <div
                          data-ra57a1f0a={""}
                          className={classes("text-sm")}
                          title={row.message}
                        >
                          {display(_ctx.truncateMessage(row.message))}
                        </div>
                      </>
                    ),
                  }}
                ></ElTableColumn>
                <ElTableColumn
                  data-ra57a1f0a={""}
                  prop={"created_at"}
                  label={"Created"}
                  width={"180"}
                  sortable={"custom"}
                  slots={{
                    default: ({ row }) => (
                      <>{display(_ctx.formatDate(row.created_at))}</>
                    ),
                  }}
                ></ElTableColumn>
              </ElTable>
            )}
            <div
              data-ra57a1f0a={""}
              className={classes("mt-4 flex justify-center")}
            >
              <ElPagination
                data-ra57a1f0a={""}
                currentPage={_ctx.currentPage ?? undefined}
                onUpdateCurrentPage={($event) => {
                  _ctx.currentPage = $event;
                }}
                pageSize={_ctx.pageSize ?? undefined}
                onUpdatePageSize={($event) => {
                  _ctx.pageSize = $event;
                }}
                pageSizes={[10, 20, 50, 100]}
                layout={"sizes, prev, pager, next"}
                total={_ctx.commits.length}
                onCurrentChange={_ctx.loadCommits}
                onSizeChange={_ctx.loadCommits}
              ></ElPagination>
            </div>
          </ElCard>
        </div>
      </AdminLayout>
    </>
  );
});

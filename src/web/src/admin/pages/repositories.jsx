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
  ElButton,
  ElCard,
  ElInput,
  ElFormItem,
  ElSelect,
  ElOption,
  ElEmpty,
  ElTable,
  ElTableColumn,
  ElTag,
  ElProgress,
  ElPagination,
  ElDialog,
  ElTabs,
  ElTabPane,
  ElDescriptions,
  ElDescriptionsItem,
  ElSkeleton,
  ElForm,
  ElAlert,
} = UI;
import AdminLayout from "@admin/components/AdminLayout.jsx";
import FileTree from "@admin/components/FileTree.jsx";
import { useAdminStore } from "@admin/stores/admin";
import {
  listRepositories,
  getRepositoryDetails,
  getRepositoryStorageBreakdown,
  recalculateAllRepoStorage,
  listCommits,
  deleteRepositoryAdmin,
  moveRepositoryAdmin,
  squashRepositoryAdmin,
} from "@admin/utils/api";
import { formatBytes } from "@admin/utils/api";
import { ElMessage, ElMessageBox } from "@shared/ui";
import dayjs from "dayjs";
import "./repositories.css";
export default view(function Page_repositories({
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
  const repositories = cell([]);
  const totalCount = cell(0);
  const loading = cell(false);
  const recalculating = cell(false);
  const selectedRepo = cell(null);
  const repoDialogVisible = cell(false);
  const activeTab = cell("overview");
  const storageBreakdown = cell(null);
  const repoCommits = cell([]);
  const loadingStorage = cell(false);
  const loadingCommits = cell(false);

  // Actions
  const actionLoading = cell(false);
  const moveForm = cell({
    toNamespace: "",
    toName: "",
  });

  // Search
  const searchQuery = cell("");
  const searchDebounceTimer = cell(null);

  // Filters
  const filterRepoType = cell("");
  const filterNamespace = cell("");

  // Pagination
  const currentPage = cell(1);
  const pageSize = cell(20);

  // Sorting
  const sortBy = cell("id");
  const sortOrder = cell("descending");

  // Computed sorted repositories
  const sortedRepos = derived(() => {
    if (!repositories.value || repositories.value.length === 0) return [];
    const sorted = [...repositories.value];
    sorted.sort((a, b) => {
      let aVal, bVal;
      switch (sortBy.value) {
        case "id":
          aVal = a.id;
          bVal = b.id;
          break;
        case "full_id":
          aVal = a.full_id?.toLowerCase() || "";
          bVal = b.full_id?.toLowerCase() || "";
          break;
        case "owner_username":
          aVal = a.owner_username?.toLowerCase() || "";
          bVal = b.owner_username?.toLowerCase() || "";
          break;
        case "created_at":
          aVal = new Date(a.created_at).getTime();
          bVal = new Date(b.created_at).getTime();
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
  async function loadRepositories() {
    if (!checkAuth()) return;
    loading.value = true;
    try {
      const response = await listRepositories(adminStore.token, {
        search: searchQuery.value || undefined,
        repo_type: filterRepoType.value || undefined,
        namespace: filterNamespace.value || undefined,
        limit: pageSize.value,
        offset: (currentPage.value - 1) * pageSize.value,
      });
      repositories.value = response.repositories;
      totalCount.value = response.total || 0;
    } catch (error) {
      console.error("Failed to load repositories:", error);
      if (error.response?.status === 401 || error.response?.status === 403) {
        ElMessage.error("Invalid admin token. Please login again.");
        adminStore.logout();
        router.push("/login");
      } else {
        ElMessage.error(
          error.response?.data?.detail?.error || "Failed to load repositories",
        );
      }
    } finally {
      loading.value = false;
    }
  }
  function handleSearchInput() {
    // Clear existing timer
    if (searchDebounceTimer.value) {
      clearTimeout(searchDebounceTimer.value);
    }

    // Set new timer - wait 500ms after last input before searching
    searchDebounceTimer.value = setTimeout(() => {
      currentPage.value = 1; // Reset to first page when searching
      loadRepositories();
    }, 500);
  }
  function clearSearch() {
    searchQuery.value = "";
    loadRepositories();
  }
  async function handleViewRepo(row) {
    if (!checkAuth()) return;
    try {
      selectedRepo.value = await getRepositoryDetails(
        adminStore.token,
        row.repo_type,
        row.namespace,
        row.name,
      );
      activeTab.value = "overview";

      // Reset data from previous repo
      storageBreakdown.value = null;
      repoCommits.value = [];
      repoDialogVisible.value = true;

      // Load storage breakdown in background
      loadStorageBreakdown();
    } catch (error) {
      ElMessage.error(
        error.response?.data?.detail?.error ||
          "Failed to load repository details",
      );
    }
  }
  async function loadStorageBreakdown() {
    if (!selectedRepo.value) return;
    loadingStorage.value = true;
    try {
      storageBreakdown.value = await getRepositoryStorageBreakdown(
        adminStore.token,
        selectedRepo.value.repo_type,
        selectedRepo.value.namespace,
        selectedRepo.value.name,
      );
    } catch (error) {
      console.error("Failed to load storage breakdown:", error);
    } finally {
      loadingStorage.value = false;
    }
  }
  async function loadRepoCommits() {
    if (!selectedRepo.value) return;
    loadingCommits.value = true;
    try {
      const response = await listCommits(adminStore.token, {
        repo_full_id: selectedRepo.value.full_id,
        limit: 20,
      });
      repoCommits.value = response.commits || [];
    } catch (error) {
      console.error("Failed to load commits:", error);
    } finally {
      loadingCommits.value = false;
    }
  }
  function formatDate(dateStr) {
    return dayjs(dateStr).format("YYYY-MM-DD HH:mm");
  }
  function handleSortChange({ prop, order }) {
    if (!prop || !order) {
      sortBy.value = "id";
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
  function applyFilters() {
    currentPage.value = 1;
    loadRepositories();
  }
  function resetFilters() {
    filterRepoType.value = "";
    filterNamespace.value = "";
    currentPage.value = 1;
    loadRepositories();
  }
  async function handleRecalculateAll() {
    if (!checkAuth()) return;
    try {
      await ElMessageBox.confirm(
        `This will recalculate storage for ${repositories.value.length || "all"} repositories. This may take some time. Continue?`,
        "Recalculate All Repository Storage",
        {
          type: "warning",
          confirmButtonText: "Recalculate",
          cancelButtonText: "Cancel",
        },
      );
      recalculating.value = true;
      ElMessage.info("Recalculating storage for all repositories...");
      const result = await recalculateAllRepoStorage(adminStore.token, {
        repo_type: filterRepoType.value || undefined,
        namespace: filterNamespace.value || undefined,
      });
      ElMessage.success(
        `Storage recalculated: ${result.success_count}/${result.total} succeeded${result.failure_count > 0 ? `, ${result.failure_count} failed` : ""}`,
      );

      // Reload repositories to show updated storage
      await loadRepositories();
    } catch (err) {
      if (err !== "cancel") {
        console.error("Failed to recalculate storage:", err);
        ElMessage.error(
          err.response?.data?.detail?.error ||
            "Failed to recalculate repository storage",
        );
      }
    } finally {
      recalculating.value = false;
    }
  }
  function getProgressColor(percentage) {
    if (percentage >= 90) return "danger";
    if (percentage >= 75) return "warning";
    return "success";
  }

  // Repository actions
  async function confirmMoveRepo() {
    if (!moveForm.value.toNamespace || !moveForm.value.toName) {
      ElMessage.warning("Please enter both namespace and name");
      return;
    }
    const from = selectedRepo.value.full_id;
    const to = `${moveForm.value.toNamespace}/${moveForm.value.toName}`;
    try {
      await ElMessageBox.confirm(
        `Move repository from ${from} to ${to}?`,
        "Confirm Move",
        {
          type: "warning",
        },
      );
      actionLoading.value = true;
      await moveRepositoryAdmin(
        adminStore.token,
        selectedRepo.value.repo_type,
        selectedRepo.value.namespace,
        selectedRepo.value.name,
        moveForm.value.toNamespace,
        moveForm.value.toName,
      );
      ElMessage.success("Repository moved successfully");
      repoDialogVisible.value = false;
      loadRepositories();
    } catch (err) {
      if (err !== "cancel") {
        ElMessage.error(
          err.response?.data?.detail || "Failed to move repository",
        );
      }
    } finally {
      actionLoading.value = false;
    }
  }
  async function confirmSquashRepo() {
    try {
      await ElMessageBox.prompt(
        `Type "${selectedRepo.value.name}" to confirm squash`,
        "Confirm Squash",
        {
          inputPattern: new RegExp(`^${selectedRepo.value.name}$`),
          inputErrorMessage: "Name does not match",
        },
      );
      actionLoading.value = true;
      await squashRepositoryAdmin(
        adminStore.token,
        selectedRepo.value.repo_type,
        selectedRepo.value.namespace,
        selectedRepo.value.name,
      );
      ElMessage.success("Repository squashed successfully");
      await handleViewRepo(selectedRepo.value);
    } catch (err) {
      if (err !== "cancel") {
        ElMessage.error(err.response?.data?.detail || "Failed to squash");
      }
    } finally {
      actionLoading.value = false;
    }
  }
  async function confirmDeleteRepo() {
    try {
      await ElMessageBox.prompt(
        'Type "DELETE" to confirm permanent deletion',
        "Confirm Delete",
        {
          inputPattern: /^DELETE$/,
          inputErrorMessage: "Must type DELETE",
        },
      );
      actionLoading.value = true;
      await deleteRepositoryAdmin(
        adminStore.token,
        selectedRepo.value.repo_type,
        selectedRepo.value.namespace,
        selectedRepo.value.name,
      );
      ElMessage.success("Repository deleted successfully");
      repoDialogVisible.value = false;
      loadRepositories();
    } catch (err) {
      if (err !== "cancel") {
        ElMessage.error(err.response?.data?.detail || "Failed to delete");
      }
    } finally {
      actionLoading.value = false;
    }
  }
  __life.onMount(() => {
    loadRepositories();
  });
  const _ctx = bindings(
    {
      get router() {
        return router;
      },
      get adminStore() {
        return adminStore;
      },
      get repositories() {
        return repositories;
      },
      get totalCount() {
        return totalCount;
      },
      get loading() {
        return loading;
      },
      get recalculating() {
        return recalculating;
      },
      get selectedRepo() {
        return selectedRepo;
      },
      get repoDialogVisible() {
        return repoDialogVisible;
      },
      get activeTab() {
        return activeTab;
      },
      get storageBreakdown() {
        return storageBreakdown;
      },
      get repoCommits() {
        return repoCommits;
      },
      get loadingStorage() {
        return loadingStorage;
      },
      get loadingCommits() {
        return loadingCommits;
      },
      get actionLoading() {
        return actionLoading;
      },
      get moveForm() {
        return moveForm;
      },
      get searchQuery() {
        return searchQuery;
      },
      get searchDebounceTimer() {
        return searchDebounceTimer;
      },
      get filterRepoType() {
        return filterRepoType;
      },
      get filterNamespace() {
        return filterNamespace;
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
      get sortedRepos() {
        return sortedRepos;
      },
      get checkAuth() {
        return checkAuth;
      },
      get loadRepositories() {
        return loadRepositories;
      },
      get handleSearchInput() {
        return handleSearchInput;
      },
      get clearSearch() {
        return clearSearch;
      },
      get handleViewRepo() {
        return handleViewRepo;
      },
      get loadStorageBreakdown() {
        return loadStorageBreakdown;
      },
      get loadRepoCommits() {
        return loadRepoCommits;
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
      get applyFilters() {
        return applyFilters;
      },
      get resetFilters() {
        return resetFilters;
      },
      get handleRecalculateAll() {
        return handleRecalculateAll;
      },
      get getProgressColor() {
        return getProgressColor;
      },
      get confirmMoveRepo() {
        return confirmMoveRepo;
      },
      get confirmSquashRepo() {
        return confirmSquashRepo;
      },
      get confirmDeleteRepo() {
        return confirmDeleteRepo;
      },
      get AdminLayout() {
        return AdminLayout;
      },
      get FileTree() {
        return FileTree;
      },
      get useAdminStore() {
        return useAdminStore;
      },
      get listRepositories() {
        return listRepositories;
      },
      get getRepositoryDetails() {
        return getRepositoryDetails;
      },
      get getRepositoryStorageBreakdown() {
        return getRepositoryStorageBreakdown;
      },
      get recalculateAllRepoStorage() {
        return recalculateAllRepoStorage;
      },
      get listCommits() {
        return listCommits;
      },
      get deleteRepositoryAdmin() {
        return deleteRepositoryAdmin;
      },
      get moveRepositoryAdmin() {
        return moveRepositoryAdmin;
      },
      get squashRepositoryAdmin() {
        return squashRepositoryAdmin;
      },
      get formatBytes() {
        return formatBytes;
      },
      get ElMessage() {
        return ElMessage;
      },
      get ElMessageBox() {
        return ElMessageBox;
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
      <AdminLayout data-r39dba704={""}>
        <div data-r39dba704={""} className={classes("page-container")}>
          <div
            data-r39dba704={""}
            className={classes("flex justify-between items-center mb-6")}
          >
            <h1
              data-r39dba704={""}
              className={classes(
                "text-3xl font-bold text-gray-900 dark:text-gray-100",
              )}
            >
              {" Repository Management "}
            </h1>
            <ElButton
              data-r39dba704={""}
              type={"warning"}
              onClick={_ctx.handleRecalculateAll}
              loading={_ctx.recalculating}
            >
              <span data-r39dba704={""} className={classes("mr-2")}>
                {"🔄"}
              </span>
              {" Recalculate All Storage "}
            </ElButton>
          </div>
          <ElCard data-r39dba704={""} className={classes("mb-4")}>
            <div
              data-r39dba704={""}
              className={classes("flex gap-4 items-center")}
            >
              <ElInput
                data-r39dba704={""}
                modelValue={_ctx.searchQuery ?? undefined}
                onUpdateModelValue={($event) => {
                  _ctx.searchQuery = $event;
                }}
                placeholder={"Search repositories by name or full ID..."}
                clearable={true}
                onInput={_ctx.handleSearchInput}
                onClear={_ctx.clearSearch}
                style={styleObject("max-width: 500px")}
                slots={{
                  prefix: (__slot) => (
                    <>
                      <div
                        data-r39dba704={""}
                        className={classes("i-carbon-search text-gray-400")}
                      ></div>
                    </>
                  ),
                }}
              ></ElInput>
              {_ctx.searchQuery ? (
                <span
                  data-r39dba704={""}
                  className={classes("text-sm text-gray-500")}
                >
                  {' Searching for: "'}
                  {display(_ctx.searchQuery)}
                  {'" '}
                </span>
              ) : null}
            </div>
          </ElCard>
          <ElCard data-r39dba704={""} className={classes("mb-4")}>
            <div
              data-r39dba704={""}
              className={classes("flex gap-4 items-end")}
            >
              <ElFormItem
                data-r39dba704={""}
                label={"Repository Type"}
                className={classes("mb-0")}
              >
                <ElSelect
                  data-r39dba704={""}
                  modelValue={_ctx.filterRepoType ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.filterRepoType = $event;
                  }}
                  placeholder={"All Types"}
                  clearable={true}
                  style={styleObject("width: 150px")}
                >
                  <ElOption
                    data-r39dba704={""}
                    label={"Model"}
                    value={"model"}
                  ></ElOption>
                  <ElOption
                    data-r39dba704={""}
                    label={"Dataset"}
                    value={"dataset"}
                  ></ElOption>
                  <ElOption
                    data-r39dba704={""}
                    label={"Space"}
                    value={"space"}
                  ></ElOption>
                </ElSelect>
              </ElFormItem>
              <ElFormItem
                data-r39dba704={""}
                label={"Namespace"}
                className={classes("mb-0")}
              >
                <ElInput
                  data-r39dba704={""}
                  modelValue={_ctx.filterNamespace ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.filterNamespace = $event;
                  }}
                  placeholder={"Filter by namespace"}
                  clearable={true}
                  style={styleObject("width: 200px")}
                ></ElInput>
              </ElFormItem>
              <ElButton
                data-r39dba704={""}
                type={"primary"}
                onClick={_ctx.applyFilters}
              >
                {"Apply Filters"}
              </ElButton>
              <ElButton data-r39dba704={""} onClick={_ctx.resetFilters}>
                {"Reset"}
              </ElButton>
            </div>
          </ElCard>
          <ElCard data-r39dba704={""}>
            {!_ctx.loading && _ctx.repositories.length === 0 ? (
              <ElEmpty
                data-r39dba704={""}
                description={"No repositories found"}
              ></ElEmpty>
            ) : (
              <ElTable
                data-r39dba704={""}
                data={_ctx.sortedRepos}
                loading={_ctx.loading}
                stripe={true}
                onSortChange={_ctx.handleSortChange}
                defaultSort={{
                  prop: "id",
                  order: "descending",
                }}
              >
                <ElTableColumn
                  data-r39dba704={""}
                  prop={"id"}
                  label={"ID"}
                  width={"80"}
                  sortable={"custom"}
                ></ElTableColumn>
                <ElTableColumn
                  data-r39dba704={""}
                  label={"Type"}
                  width={"100"}
                  slots={{
                    default: ({ row }) => (
                      <>
                        <ElTag
                          data-r39dba704={""}
                          type={_ctx.getRepoTypeColor(row.repo_type)}
                          size={"small"}
                        >
                          {display(row.repo_type)}
                        </ElTag>
                      </>
                    ),
                  }}
                ></ElTableColumn>
                <ElTableColumn
                  data-r39dba704={""}
                  prop={"full_id"}
                  label={"Repository"}
                  minWidth={"250"}
                  sortable={"custom"}
                  slots={{
                    default: ({ row }) => (
                      <>
                        <div
                          data-r39dba704={""}
                          className={classes("flex items-center gap-2")}
                        >
                          <span
                            data-r39dba704={""}
                            className={classes("font-mono")}
                          >
                            {display(row.full_id)}
                          </span>
                          {row.private ? (
                            <ElTag
                              data-r39dba704={""}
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
                  data-r39dba704={""}
                  prop={"owner_username"}
                  label={"Owner"}
                  width={"150"}
                  sortable={"custom"}
                ></ElTableColumn>
                <ElTableColumn
                  data-r39dba704={""}
                  label={"Storage Used"}
                  width={"140"}
                  sortable={"custom"}
                  prop={"used_bytes"}
                  slots={{
                    default: ({ row }) => (
                      <>
                        <span
                          data-r39dba704={""}
                          className={classes("font-mono")}
                        >
                          {display(_ctx.formatBytes(row.used_bytes))}
                        </span>
                      </>
                    ),
                  }}
                ></ElTableColumn>
                <ElTableColumn
                  data-r39dba704={""}
                  label={"Quota"}
                  width={"120"}
                  slots={{
                    default: ({ row }) => (
                      <>
                        {row.quota_bytes ? (
                          <span
                            data-r39dba704={""}
                            className={classes("font-mono text-sm")}
                          >
                            {display(_ctx.formatBytes(row.quota_bytes))}
                          </span>
                        ) : (
                          <span
                            data-r39dba704={""}
                            className={classes("text-gray-400 text-sm")}
                          >
                            {"Inherit"}
                          </span>
                        )}
                      </>
                    ),
                  }}
                ></ElTableColumn>
                <ElTableColumn
                  data-r39dba704={""}
                  label={"% Used"}
                  width={"140"}
                  slots={{
                    default: ({ row }) => (
                      <>
                        {row.percentage_used !== null &&
                        row.percentage_used !== undefined ? (
                          <div data-r39dba704={""}>
                            <ElProgress
                              data-r39dba704={""}
                              percentage={Math.min(100, row.percentage_used)}
                              status={_ctx.getProgressColor(
                                row.percentage_used,
                              )}
                              format={(p) => `${p.toFixed(1)}%`}
                            ></ElProgress>
                          </div>
                        ) : (
                          <span
                            data-r39dba704={""}
                            className={classes("text-gray-400")}
                          >
                            {"-"}
                          </span>
                        )}
                      </>
                    ),
                  }}
                ></ElTableColumn>
                <ElTableColumn
                  data-r39dba704={""}
                  prop={"created_at"}
                  label={"Created"}
                  width={"160"}
                  sortable={"custom"}
                  slots={{
                    default: ({ row }) => (
                      <>{display(_ctx.formatDate(row.created_at))}</>
                    ),
                  }}
                ></ElTableColumn>
                <ElTableColumn
                  data-r39dba704={""}
                  label={"Actions"}
                  width={"120"}
                  fixed={"right"}
                  slots={{
                    default: ({ row }) => (
                      <>
                        <ElButton
                          data-r39dba704={""}
                          size={"small"}
                          onClick={(_$event) => {
                            _ctx.handleViewRepo(row);
                          }}
                        >
                          {" View Details "}
                        </ElButton>
                      </>
                    ),
                  }}
                ></ElTableColumn>
              </ElTable>
            )}
            <div
              data-r39dba704={""}
              className={classes("mt-4 flex justify-center")}
            >
              <ElPagination
                data-r39dba704={""}
                currentPage={_ctx.currentPage ?? undefined}
                onUpdateCurrentPage={($event) => {
                  _ctx.currentPage = $event;
                }}
                pageSize={_ctx.pageSize ?? undefined}
                onUpdatePageSize={($event) => {
                  _ctx.pageSize = $event;
                }}
                pageSizes={[10, 20, 50, 100]}
                layout={"total, sizes, prev, pager, next"}
                total={_ctx.totalCount}
                onCurrentChange={_ctx.loadRepositories}
                onSizeChange={_ctx.loadRepositories}
              ></ElPagination>
            </div>
          </ElCard>
          <ElDialog
            data-r39dba704={""}
            modelValue={_ctx.repoDialogVisible ?? undefined}
            onUpdateModelValue={($event) => {
              _ctx.repoDialogVisible = $event;
            }}
            width={"900px"}
            title={
              _ctx.selectedRepo
                ? _ctx.selectedRepo.full_id
                : "Repository Details"
            }
            slots={{
              footer: (__slot) => (
                <>
                  <ElButton
                    data-r39dba704={""}
                    onClick={(_$event) => {
                      _ctx.repoDialogVisible = false;
                    }}
                  >
                    {"Close"}
                  </ElButton>
                </>
              ),
            }}
          >
            {_ctx.selectedRepo ? (
              <div data-r39dba704={""} className={classes("repo-details")}>
                <ElTabs
                  data-r39dba704={""}
                  modelValue={_ctx.activeTab ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.activeTab = $event;
                  }}
                >
                  <ElTabPane
                    data-r39dba704={""}
                    label={"Overview"}
                    name={"overview"}
                  >
                    <div data-r39dba704={""} className={classes("mb-4")}>
                      <ElTag
                        data-r39dba704={""}
                        type={_ctx.getRepoTypeColor(
                          _ctx.selectedRepo.repo_type,
                        )}
                        className={classes("mr-2")}
                      >
                        {display(_ctx.selectedRepo.repo_type)}
                      </ElTag>
                      <ElTag
                        data-r39dba704={""}
                        type={_ctx.selectedRepo.private ? "warning" : "success"}
                        effect={"plain"}
                      >
                        {display(
                          _ctx.selectedRepo.private ? "Private" : "Public",
                        )}
                      </ElTag>
                    </div>
                    <ElDescriptions
                      data-r39dba704={""}
                      column={2}
                      border={true}
                    >
                      <ElDescriptionsItem data-r39dba704={""} label={"ID"}>
                        {display(_ctx.selectedRepo.id)}
                      </ElDescriptionsItem>
                      <ElDescriptionsItem data-r39dba704={""} label={"Owner"}>
                        {display(_ctx.selectedRepo.owner_username)}
                      </ElDescriptionsItem>
                      <ElDescriptionsItem
                        data-r39dba704={""}
                        label={"Namespace"}
                      >
                        {display(_ctx.selectedRepo.namespace)}
                      </ElDescriptionsItem>
                      <ElDescriptionsItem data-r39dba704={""} label={"Name"}>
                        {display(_ctx.selectedRepo.name)}
                      </ElDescriptionsItem>
                      <ElDescriptionsItem data-r39dba704={""} label={"Created"}>
                        {display(_ctx.formatDate(_ctx.selectedRepo.created_at))}
                      </ElDescriptionsItem>
                      <ElDescriptionsItem data-r39dba704={""} label={"Files"}>
                        <strong data-r39dba704={""}>
                          {display(_ctx.selectedRepo.file_count)}
                        </strong>
                      </ElDescriptionsItem>
                      <ElDescriptionsItem data-r39dba704={""} label={"Commits"}>
                        <strong data-r39dba704={""}>
                          {display(_ctx.selectedRepo.commit_count)}
                        </strong>
                      </ElDescriptionsItem>
                      <ElDescriptionsItem
                        data-r39dba704={""}
                        label={"Total Size"}
                      >
                        <strong data-r39dba704={""}>
                          {display(
                            _ctx.formatBytes(_ctx.selectedRepo.total_size),
                          )}
                        </strong>
                      </ElDescriptionsItem>
                      <ElDescriptionsItem
                        data-r39dba704={""}
                        label={"Storage Used"}
                      >
                        <strong data-r39dba704={""}>
                          {display(
                            _ctx.formatBytes(_ctx.selectedRepo.used_bytes),
                          )}
                        </strong>
                      </ElDescriptionsItem>
                      <ElDescriptionsItem
                        data-r39dba704={""}
                        label={"Repository Quota"}
                      >
                        {_ctx.selectedRepo.quota_bytes ? (
                          <span data-r39dba704={""}>
                            <strong data-r39dba704={""}>
                              {display(
                                _ctx.formatBytes(_ctx.selectedRepo.quota_bytes),
                              )}
                            </strong>
                          </span>
                        ) : (
                          <span
                            data-r39dba704={""}
                            className={classes("text-gray-400")}
                          >
                            {"Inherit from namespace"}
                          </span>
                        )}
                      </ElDescriptionsItem>
                    </ElDescriptions>
                    <div data-r39dba704={""} className={classes("mt-4")}>
                      <ElButton
                        data-r39dba704={""}
                        type={"primary"}
                        onClick={(_$event) => {
                          _ctx.$router.push(
                            `/${_ctx.selectedRepo.repo_type}s/${_ctx.selectedRepo.namespace}/${_ctx.selectedRepo.name}`,
                          );
                        }}
                      >
                        <div
                          data-r39dba704={""}
                          className={classes("i-carbon-launch mr-2")}
                        ></div>
                        {" View in Main App "}
                      </ElButton>
                    </div>
                  </ElTabPane>
                  <ElTabPane data-r39dba704={""} label={"Files"} name={"files"}>
                    <FileTree
                      data-r39dba704={""}
                      repoType={_ctx.selectedRepo.repo_type}
                      namespace={_ctx.selectedRepo.namespace}
                      name={_ctx.selectedRepo.name}
                      token={_ctx.adminStore.token}
                    ></FileTree>
                  </ElTabPane>
                  <ElTabPane
                    data-r39dba704={""}
                    label={"Commits"}
                    name={"commits"}
                  >
                    {_ctx.activeTab === "commits" &&
                    !_ctx.loadingCommits &&
                    _ctx.repoCommits.length === 0 ? (
                      <div data-r39dba704={""}>
                        <ElButton
                          data-r39dba704={""}
                          type={"primary"}
                          size={"small"}
                          onClick={_ctx.loadRepoCommits}
                          className={classes("mb-4")}
                        >
                          {" Load Commits "}
                        </ElButton>
                      </div>
                    ) : null}
                    {_ctx.repoCommits.length > 0 ? (
                      <ElTable
                        data-r39dba704={""}
                        data={_ctx.repoCommits}
                        loading={_ctx.loadingCommits}
                        stripe={true}
                        maxHeight={"400"}
                      >
                        <ElTableColumn
                          data-r39dba704={""}
                          label={"SHA"}
                          width={"100"}
                          slots={{
                            default: ({ row }) => (
                              <>
                                <code
                                  data-r39dba704={""}
                                  className={classes("text-xs")}
                                >
                                  {display(row.commit_id.substring(0, 8))}
                                </code>
                              </>
                            ),
                          }}
                        ></ElTableColumn>
                        <ElTableColumn
                          data-r39dba704={""}
                          prop={"username"}
                          label={"Author"}
                          width={"120"}
                        ></ElTableColumn>
                        <ElTableColumn
                          data-r39dba704={""}
                          label={"Message"}
                          minWidth={"250"}
                          slots={{
                            default: ({ row }) => (
                              <>
                                <div
                                  data-r39dba704={""}
                                  className={classes("text-sm")}
                                >
                                  {display(row.message)}
                                </div>
                              </>
                            ),
                          }}
                        ></ElTableColumn>
                        <ElTableColumn
                          data-r39dba704={""}
                          prop={"branch"}
                          label={"Branch"}
                          width={"100"}
                        ></ElTableColumn>
                        <ElTableColumn
                          data-r39dba704={""}
                          label={"Date"}
                          width={"160"}
                          slots={{
                            default: ({ row }) => (
                              <>{display(_ctx.formatDate(row.created_at))}</>
                            ),
                          }}
                        ></ElTableColumn>
                      </ElTable>
                    ) : _ctx.activeTab === "commits" ? (
                      <div
                        data-r39dba704={""}
                        className={classes("text-center py-8")}
                      >
                        <ElButton
                          data-r39dba704={""}
                          type={"primary"}
                          onClick={_ctx.loadRepoCommits}
                          loading={_ctx.loadingCommits}
                        >
                          {" Load Commits "}
                        </ElButton>
                      </div>
                    ) : null}
                  </ElTabPane>
                  <ElTabPane
                    data-r39dba704={""}
                    label={"Storage"}
                    name={"storage"}
                  >
                    {_ctx.loadingStorage ? (
                      <div
                        data-r39dba704={""}
                        className={classes("text-center py-8")}
                      >
                        <ElSkeleton
                          data-r39dba704={""}
                          rows={5}
                          animated={true}
                        ></ElSkeleton>
                      </div>
                    ) : _ctx.storageBreakdown ? (
                      <div
                        data-r39dba704={""}
                        className={classes("storage-breakdown")}
                      >
                        <h3
                          data-r39dba704={""}
                          className={classes("text-lg font-semibold mb-3")}
                        >
                          {"Storage Breakdown"}
                        </h3>
                        <ElDescriptions
                          data-r39dba704={""}
                          column={2}
                          border={true}
                          className={classes("mb-4")}
                        >
                          <ElDescriptionsItem
                            data-r39dba704={""}
                            label={"Regular Files"}
                          >
                            <strong data-r39dba704={""}>
                              {display(
                                _ctx.formatBytes(
                                  _ctx.storageBreakdown.regular_files_size,
                                ),
                              )}
                            </strong>
                            <span
                              data-r39dba704={""}
                              className={classes("text-xs text-gray-500 ml-2")}
                            >
                              {" ("}
                              {display(
                                (
                                  (_ctx.storageBreakdown.regular_files_size /
                                    _ctx.storageBreakdown.total_size) *
                                  100
                                ).toFixed(1),
                              )}
                              {"%) "}
                            </span>
                          </ElDescriptionsItem>
                          <ElDescriptionsItem
                            data-r39dba704={""}
                            label={"LFS Files"}
                          >
                            <strong data-r39dba704={""}>
                              {display(
                                _ctx.formatBytes(
                                  _ctx.storageBreakdown.lfs_files_size,
                                ),
                              )}
                            </strong>
                            <span
                              data-r39dba704={""}
                              className={classes("text-xs text-gray-500 ml-2")}
                            >
                              {" ("}
                              {display(
                                (
                                  (_ctx.storageBreakdown.lfs_files_size /
                                    _ctx.storageBreakdown.total_size) *
                                  100
                                ).toFixed(1),
                              )}
                              {"%) "}
                            </span>
                          </ElDescriptionsItem>
                          <ElDescriptionsItem
                            data-r39dba704={""}
                            label={"Total Size"}
                          >
                            <strong data-r39dba704={""}>
                              {display(
                                _ctx.formatBytes(
                                  _ctx.storageBreakdown.total_size,
                                ),
                              )}
                            </strong>
                          </ElDescriptionsItem>
                          <ElDescriptionsItem
                            data-r39dba704={""}
                            label={"LFS Objects"}
                          >
                            <strong data-r39dba704={""}>
                              {display(_ctx.storageBreakdown.lfs_object_count)}
                            </strong>
                          </ElDescriptionsItem>
                          <ElDescriptionsItem
                            data-r39dba704={""}
                            label={"Unique LFS Objects"}
                          >
                            <strong data-r39dba704={""}>
                              {display(
                                _ctx.storageBreakdown.unique_lfs_objects,
                              )}
                            </strong>
                          </ElDescriptionsItem>
                          <ElDescriptionsItem
                            data-r39dba704={""}
                            label={"Deduplication Savings"}
                          >
                            <strong data-r39dba704={""}>
                              {display(
                                _ctx.formatBytes(
                                  _ctx.storageBreakdown.deduplication_savings,
                                ),
                              )}
                            </strong>
                          </ElDescriptionsItem>
                        </ElDescriptions>
                        <div data-r39dba704={""} className={classes("mt-4")}>
                          <h4
                            data-r39dba704={""}
                            className={classes("text-sm font-semibold mb-2")}
                          >
                            {" Storage Distribution "}
                          </h4>
                          <div
                            data-r39dba704={""}
                            className={classes("flex gap-2")}
                          >
                            <div
                              data-r39dba704={""}
                              className={classes("storage-bar")}
                              style={styleObject({
                                width:
                                  (_ctx.storageBreakdown.regular_files_size /
                                    _ctx.storageBreakdown.total_size) *
                                    100 +
                                  "%",
                                backgroundColor: "#409EFF",
                              })}
                            >
                              {_ctx.storageBreakdown.regular_files_size > 0 ? (
                                <span
                                  data-r39dba704={""}
                                  className={classes("text-xs text-white px-2")}
                                >
                                  {" Regular "}
                                </span>
                              ) : null}
                            </div>
                            <div
                              data-r39dba704={""}
                              className={classes("storage-bar")}
                              style={styleObject({
                                width:
                                  (_ctx.storageBreakdown.lfs_files_size /
                                    _ctx.storageBreakdown.total_size) *
                                    100 +
                                  "%",
                                backgroundColor: "#E6A23C",
                              })}
                            >
                              {_ctx.storageBreakdown.lfs_files_size > 0 ? (
                                <span
                                  data-r39dba704={""}
                                  className={classes("text-xs text-white px-2")}
                                >
                                  {" LFS "}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div
                        data-r39dba704={""}
                        className={classes("text-center py-8")}
                      >
                        <ElButton
                          data-r39dba704={""}
                          type={"primary"}
                          onClick={_ctx.loadStorageBreakdown}
                        >
                          {" Load Storage Analytics "}
                        </ElButton>
                      </div>
                    )}
                  </ElTabPane>
                  <ElTabPane
                    data-r39dba704={""}
                    label={"Actions"}
                    name={"actions"}
                  >
                    <div data-r39dba704={""} className={classes("space-y-4")}>
                      <ElCard
                        data-r39dba704={""}
                        className={classes("bg-white dark:bg-gray-800")}
                        slots={{
                          header: (__slot) => (
                            <>
                              <div
                                data-r39dba704={""}
                                className={classes("font-semibold")}
                              >
                                {"Move/Rename Repository"}
                              </div>
                            </>
                          ),
                        }}
                      >
                        <ElForm data-r39dba704={""} labelPosition={"top"}>
                          <ElFormItem
                            data-r39dba704={""}
                            label={"To Namespace"}
                          >
                            <ElInput
                              data-r39dba704={""}
                              modelValue={
                                _ctx.moveForm.toNamespace ?? undefined
                              }
                              onUpdateModelValue={($event) => {
                                _ctx.moveForm.toNamespace = $event;
                              }}
                              placeholder={"target-org"}
                            ></ElInput>
                          </ElFormItem>
                          <ElFormItem data-r39dba704={""} label={"To Name"}>
                            <ElInput
                              data-r39dba704={""}
                              modelValue={_ctx.moveForm.toName ?? undefined}
                              onUpdateModelValue={($event) => {
                                _ctx.moveForm.toName = $event;
                              }}
                              placeholder={"new-name"}
                            ></ElInput>
                          </ElFormItem>
                          <ElButton
                            data-r39dba704={""}
                            type={"primary"}
                            onClick={_ctx.confirmMoveRepo}
                            loading={_ctx.actionLoading}
                          >
                            {" Move Repository "}
                          </ElButton>
                        </ElForm>
                      </ElCard>
                      <ElCard
                        data-r39dba704={""}
                        className={classes("bg-white dark:bg-gray-800")}
                        slots={{
                          header: (__slot) => (
                            <>
                              <div
                                data-r39dba704={""}
                                className={classes("font-semibold")}
                              >
                                {"Squash Repository"}
                              </div>
                            </>
                          ),
                        }}
                      >
                        <ElAlert
                          data-r39dba704={""}
                          type={"warning"}
                          closable={false}
                          className={classes("mb-4")}
                        >
                          {
                            " Clears all commit history. Only current state preserved. IRREVERSIBLE! "
                          }
                        </ElAlert>
                        <ElButton
                          data-r39dba704={""}
                          type={"warning"}
                          onClick={_ctx.confirmSquashRepo}
                          loading={_ctx.actionLoading}
                        >
                          {" Squash Repository "}
                        </ElButton>
                      </ElCard>
                      <ElCard
                        data-r39dba704={""}
                        className={classes("bg-white dark:bg-gray-800")}
                        slots={{
                          header: (__slot) => (
                            <>
                              <div
                                data-r39dba704={""}
                                className={classes(
                                  "font-semibold text-red-600",
                                )}
                              >
                                {" Delete Repository "}
                              </div>
                            </>
                          ),
                        }}
                      >
                        <ElAlert
                          data-r39dba704={""}
                          type={"error"}
                          closable={false}
                          className={classes("mb-4")}
                        >
                          {
                            " IRREVERSIBLE! Deletes all files, history, and metadata. "
                          }
                        </ElAlert>
                        <ElButton
                          data-r39dba704={""}
                          type={"danger"}
                          onClick={_ctx.confirmDeleteRepo}
                          loading={_ctx.actionLoading}
                        >
                          {" Delete Repository "}
                        </ElButton>
                      </ElCard>
                    </div>
                  </ElTabPane>
                </ElTabs>
              </div>
            ) : null}
          </ElDialog>
        </div>
      </AdminLayout>
    </>
  );
});

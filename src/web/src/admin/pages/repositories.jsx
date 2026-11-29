import { view, bindings, cell, derived, classes } from "@shared/state";
import * as UI from "@shared/ui";
const {
  ElButton,
  ElInput,
  ElFormItem,
  ElSelect,
  ElOption,
  ElEmpty,
  ElTable,
  ElTableColumn,
  ElTag,
  ElPagination,
  ElDialog,
  ElTabs,
  ElTabPane,
  ElDescriptions,
  ElDescriptionsItem,
  ElForm,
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

const repoTypeLabels = { model: "模型", dataset: "数据集", space: "应用空间" };

function ownerName(repo) {
  if (repo.owner_id == null && repo.owner_username === "unknown") return null;
  return repo.owner_username || null;
}
function bytesLabel(bytes) {
  return bytes == null ? "—" : formatBytes(bytes);
}
function repoWebPath(repo) {
  return `/${repo.repo_type}s/${encodeURIComponent(repo.namespace)}/${encodeURIComponent(repo.name)}`;
}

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
  const loading = cell(true);
  const listError = cell("");
  let listRequest = 0;
  const recalculating = cell(false);
  const selectedRepo = cell(null);
  const loadingDetails = cell(false);
  const repoDialogVisible = cell(false);
  const activeTab = cell("overview");
  const storageBreakdown = cell(null);
  const repoCommits = cell([]);
  const loadingStorage = cell(false);
  const loadingCommits = cell(false);
  const commitsLoaded = cell(false);
  const commitsError = cell(false);
  const storageError = cell(false);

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
  const ownersOmitted = derived(
    () =>
      repositories.value.length > 1 &&
      repositories.value.every(
        (row) => !("owner_id" in row) && !("owner_username" in row),
      ),
  );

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
    const request = ++listRequest;
    loading.value = true;
    listError.value = "";
    try {
      const response = await listRepositories(adminStore.token, {
        search: searchQuery.value || undefined,
        repo_type: filterRepoType.value || undefined,
        namespace: filterNamespace.value || undefined,
        limit: pageSize.value,
        offset: (currentPage.value - 1) * pageSize.value,
      });
      if (request !== listRequest) return;
      repositories.value = response.repositories;
      totalCount.value = response.total ?? response.repositories.length;
    } catch (error) {
      if (request !== listRequest) return;
      if (error.response?.status === 401 || error.response?.status === 403) {
        ElMessage.error("管理员令牌无效，请重新登录。");
        adminStore.logout();
        router.push("/login");
      } else {
        listError.value = "无法加载仓库列表，请重试。";
      }
    } finally {
      if (request === listRequest) loading.value = false;
    }
  }
  function handleSearchInput(value) {
    clearTimeout(searchDebounceTimer.value);
    if (!value) applyFilters();
    else searchDebounceTimer.value = setTimeout(applyFilters, 500);
  }
  async function handleViewRepo(row) {
    if (!checkAuth() || loadingDetails.value) return;
    loadingDetails.value = true;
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
      storageError.value = false;
      repoCommits.value = [];
      loadingCommits.value = false;
      commitsLoaded.value = false;
      commitsError.value = false;
      moveForm.value = { toNamespace: "", toName: "" };
      repoDialogVisible.value = true;

      // Load storage breakdown in background
      loadStorageBreakdown();
    } catch (error) {
      ElMessage.error(
        error.response?.data?.detail?.error || "无法加载仓库详情，请重试",
      );
    } finally {
      loadingDetails.value = false;
    }
  }
  async function loadStorageBreakdown() {
    const repo = selectedRepo.value;
    if (!repo) return;
    loadingStorage.value = true;
    storageError.value = false;
    try {
      const breakdown = await getRepositoryStorageBreakdown(
        adminStore.token,
        repo.repo_type,
        repo.namespace,
        repo.name,
      );
      if (selectedRepo.value === repo) storageBreakdown.value = breakdown;
    } catch {
      if (selectedRepo.value === repo) storageError.value = true;
    } finally {
      if (selectedRepo.value === repo) loadingStorage.value = false;
    }
  }
  async function loadRepoCommits() {
    const repo = selectedRepo.value;
    if (!repo || loadingCommits.value) return;
    loadingCommits.value = true;
    commitsError.value = false;
    try {
      const response = await listCommits(adminStore.token, {
        repo_full_id: repo.full_id,
        limit: 20,
      });
      if (selectedRepo.value === repo) {
        repoCommits.value = response.commits || [];
        commitsLoaded.value = true;
      }
    } catch {
      if (selectedRepo.value === repo) commitsError.value = true;
    } finally {
      if (selectedRepo.value === repo) loadingCommits.value = false;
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
  function applyFilters() {
    clearTimeout(searchDebounceTimer.value);
    currentPage.value = 1;
    loadRepositories();
  }
  function resetFilters() {
    searchQuery.value = "";
    filterRepoType.value = "";
    filterNamespace.value = "";
    applyFilters();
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
          cancelButtonText: "取消",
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
        "确认删除",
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
  __life.onDispose(() => {
    listRequest += 1;
    clearTimeout(searchDebounceTimer.value);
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
      get applyFilters() {
        return applyFilters;
      },
      get resetFilters() {
        return resetFilters;
      },
      get handleRecalculateAll() {
        return handleRecalculateAll;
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
        <div className="page-container admin-repositories-page">
          <div data-r39dba704={""} className="admin-page-heading">
            <div className="admin-title">
              <h1>仓库</h1>
              <p className="admin-page-description">
                管理仓库存储、所有权与生命周期。
              </p>
            </div>
            <ElButton
              data-r39dba704={""}
              onClick={_ctx.handleRecalculateAll}
              loading={_ctx.recalculating}
            >
              {" 重新计算全部存储 "}
            </ElButton>
          </div>
          <form
            className="admin-repo-toolbar"
            aria-label="仓库筛选"
            onSubmit={(event) => {
              event.preventDefault();
              _ctx.applyFilters();
            }}
          >
            <ElInput
              aria-label="搜索仓库"
              modelValue={_ctx.searchQuery}
              onUpdateModelValue={(value) => {
                _ctx.searchQuery = value;
              }}
              onInput={_ctx.handleSearchInput}
              placeholder="搜索仓库…"
              clearable
              className="admin-repo-search"
            />
            <ElSelect
              aria-label="仓库类型"
              modelValue={_ctx.filterRepoType}
              onUpdateModelValue={(value) => {
                _ctx.filterRepoType = value;
              }}
              placeholder="全部类型"
              clearable
            >
              <ElOption value="" label="全部类型" />
              <ElOption value="model" label="模型" />
              <ElOption value="dataset" label="数据集" />
              <ElOption value="space" label="应用空间" />
            </ElSelect>
            <ElInput
              aria-label="命名空间"
              modelValue={_ctx.filterNamespace}
              onUpdateModelValue={(value) => {
                _ctx.filterNamespace = value;
              }}
              placeholder="命名空间"
              clearable
              className="admin-repo-namespace"
            />
            <div className="admin-repo-filter-actions">
              <ElButton type="primary" nativeType="submit">
                应用
              </ElButton>
              <ElButton text onClick={_ctx.resetFilters}>
                重置
              </ElButton>
            </div>
          </form>
          <div
            className="admin-repo-summary"
            role={listError.value ? "alert" : "status"}
          >
            <span>
              {listError.value ||
                (_ctx.loading
                  ? "正在加载仓库…"
                  : `共 ${_ctx.totalCount} 个仓库`)}
            </span>
            {!listError.value && !_ctx.loading && ownersOmitted.value && (
              <span>所有者详情暂不可用</span>
            )}
          </div>

          <div className="admin-repo-results">
            {!_ctx.loading &&
            !listError.value &&
            _ctx.repositories.length === 0 ? (
              <ElEmpty data-r39dba704={""} description={"暂无仓库"}></ElEmpty>
            ) : (
              <ElTable
                className="admin-repositories-table"
                data-r39dba704={""}
                data={_ctx.sortedRepos}
                loading={_ctx.loading}
                onSortChange={_ctx.handleSortChange}
                defaultSort={{
                  prop: "id",
                  order: "descending",
                }}
              >
                <ElTableColumn
                  prop="full_id"
                  label="仓库"
                  sortable="custom"
                  slots={{
                    default: ({ row }) => (
                      <div className="admin-cell-stack">
                        <span className="admin-cell-key">
                          {row.full_id ||
                            (row.namespace && row.name
                              ? row.namespace + "/" + row.name
                              : row.id || "—")}
                          {row.private && <ElTag size="small">私有</ElTag>}
                        </span>
                        {ownerName(row) && ownerName(row) !== row.namespace && (
                          <small>所有者 {ownerName(row)}</small>
                        )}
                        {!ownerName(row) && !ownersOmitted.value && (
                          <small>所有者未知</small>
                        )}
                      </div>
                    ),
                  }}
                />
                <ElTableColumn
                  label="类型"
                  width={96}
                  slots={{
                    default: ({ row }) => (
                      <span>
                        {repoTypeLabels[row.repo_type] || row.repo_type}
                      </span>
                    ),
                  }}
                />
                <ElTableColumn
                  label="存储"
                  prop="used_bytes"
                  width={128}
                  sortable="custom"
                  slots={{
                    default: ({ row }) => (
                      <span>
                        {_ctx.formatBytes(row.used_bytes ?? row.size ?? 0)}
                      </span>
                    ),
                  }}
                />
                <ElTableColumn
                  label="配额"
                  width={144}
                  slots={{
                    default: ({ row }) => (
                      <div className="admin-cell-stack">
                        <span>
                          {row.quota_bytes == null
                            ? "继承"
                            : _ctx.formatBytes(row.quota_bytes)}
                        </span>
                        <small>
                          使用量{" "}
                          {row.percentage_used == null
                            ? "—"
                            : `${row.percentage_used.toFixed(1)}%`}
                        </small>
                      </div>
                    ),
                  }}
                />
                <ElTableColumn
                  label="创建时间"
                  prop="created_at"
                  width={184}
                  sortable="custom"
                  slots={{
                    default: ({ row }) =>
                      row.created_at && dayjs(row.created_at).isValid() ? (
                        <time
                          className="admin-cell-stack"
                          dateTime={row.created_at}
                        >
                          <span>
                            {dayjs(row.created_at).format("YYYY年M月D日")}
                          </span>
                          <small>{dayjs(row.created_at).format("HH:mm")}</small>
                        </time>
                      ) : (
                        "—"
                      ),
                  }}
                />
                <ElTableColumn
                  label="操作"
                  width={248}
                  slots={{
                    default: ({ row }) => (
                      <ElButton
                        size="small"
                        text
                        disabled={loadingDetails.value}
                        onClick={() => _ctx.handleViewRepo(row)}
                      >
                        查看详情
                      </ElButton>
                    ),
                  }}
                />
              </ElTable>
            )}
            {_ctx.totalCount > 10 && (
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
            )}
          </div>
          <ElDialog
            data-r39dba704={""}
            modelValue={_ctx.repoDialogVisible ?? undefined}
            onUpdateModelValue={($event) => {
              _ctx.repoDialogVisible = $event;
            }}
            className="repo-detail-dialog"
            width="960px"
            top="min(112px, 12.5vh)"
            showClose={false}
            title={_ctx.selectedRepo ? _ctx.selectedRepo.full_id : "仓库详情"}
            slots={{
              footer: (__slot) => (
                <>
                  <ElButton
                    data-r39dba704={""}
                    onClick={(_$event) => {
                      _ctx.repoDialogVisible = false;
                    }}
                  >
                    {"关闭"}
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
                    if ($event === "commits" && !commitsLoaded.value)
                      _ctx.loadRepoCommits();
                  }}
                >
                  <ElTabPane label="概览" name="overview">
                    <div className="repo-detail-meta">
                      <ElTag size="small">
                        {repoTypeLabels[_ctx.selectedRepo.repo_type] ||
                          _ctx.selectedRepo.repo_type}
                      </ElTag>
                      <ElTag size="small">
                        {_ctx.selectedRepo.private ? "私有" : "公开"}
                      </ElTag>
                    </div>
                    <div className="repo-overview-grid">
                      <ElDescriptions column={1}>
                        <ElDescriptionsItem label="ID">
                          {_ctx.selectedRepo.full_id || _ctx.selectedRepo.id}
                        </ElDescriptionsItem>
                        <ElDescriptionsItem label="所有者">
                          {ownerName(_ctx.selectedRepo) || "暂不可用"}
                        </ElDescriptionsItem>
                        <ElDescriptionsItem label="命名空间">
                          {_ctx.selectedRepo.namespace}
                        </ElDescriptionsItem>
                        <ElDescriptionsItem label="名称">
                          {_ctx.selectedRepo.name}
                        </ElDescriptionsItem>
                        <ElDescriptionsItem label="创建时间">
                          {_ctx.selectedRepo.created_at
                            ? _ctx.formatDate(_ctx.selectedRepo.created_at)
                            : "—"}
                        </ElDescriptionsItem>
                      </ElDescriptions>
                      <ElDescriptions column={1}>
                        <ElDescriptionsItem label="文件">
                          {_ctx.selectedRepo.file_count ?? "—"}
                        </ElDescriptionsItem>
                        <ElDescriptionsItem label="提交">
                          {_ctx.selectedRepo.commit_count ?? "—"}
                        </ElDescriptionsItem>
                        <ElDescriptionsItem label="总大小">
                          {bytesLabel(_ctx.selectedRepo.total_size)}
                        </ElDescriptionsItem>
                        <ElDescriptionsItem label="已用存储">
                          {bytesLabel(_ctx.selectedRepo.used_bytes)}
                        </ElDescriptionsItem>
                        <ElDescriptionsItem label="配额">
                          {_ctx.selectedRepo.quota_bytes == null
                            ? "继承命名空间配额"
                            : bytesLabel(_ctx.selectedRepo.quota_bytes)}
                        </ElDescriptionsItem>
                      </ElDescriptions>
                    </div>
                    <a
                      className="repo-detail-link"
                      href={repoWebPath(_ctx.selectedRepo)}
                    >
                      打开仓库
                    </a>
                  </ElTabPane>
                  <ElTabPane data-r39dba704={""} label={"文件"} name={"files"}>
                    <FileTree
                      data-r39dba704={""}
                      repoType={_ctx.selectedRepo.repo_type}
                      namespace={_ctx.selectedRepo.namespace}
                      name={_ctx.selectedRepo.name}
                      token={_ctx.adminStore.token}
                    ></FileTree>
                  </ElTabPane>
                  <ElTabPane label="提交" name="commits">
                    {_ctx.loadingCommits ? (
                      <p className="repo-detail-status" role="status">
                        正在加载提交…
                      </p>
                    ) : commitsError.value ? (
                      <div className="repo-detail-status" role="alert">
                        无法加载提交记录。
                        <ElButton
                          size="small"
                          text
                          onClick={_ctx.loadRepoCommits}
                        >
                          重试
                        </ElButton>
                      </div>
                    ) : _ctx.repoCommits.length ? (
                      <>
                        <ElButton
                          size="small"
                          text
                          className="mb-4"
                          onClick={_ctx.loadRepoCommits}
                        >
                          刷新
                        </ElButton>
                        <ElTable
                          className="repo-detail-table"
                          data={_ctx.repoCommits}
                        >
                          <ElTableColumn
                            label="SHA"
                            width={96}
                            slots={{
                              default: ({ row }) => (
                                <code>{row.commit_id?.slice(0, 8) || "—"}</code>
                              ),
                            }}
                          />
                          <ElTableColumn
                            prop="username"
                            label="作者"
                            width={120}
                          />
                          <ElTableColumn prop="message" label="提交信息" />
                          <ElTableColumn
                            prop="branch"
                            label="分支"
                            width={96}
                          />
                          <ElTableColumn
                            label="日期"
                            width={160}
                            slots={{
                              default: ({ row }) =>
                                row.created_at
                                  ? _ctx.formatDate(row.created_at)
                                  : "—",
                            }}
                          />
                        </ElTable>
                      </>
                    ) : (
                      <p className="repo-detail-status" role="status">
                        暂无提交记录。
                      </p>
                    )}
                  </ElTabPane>
                  <ElTabPane label="存储" name="storage">
                    <ElDescriptions column={1}>
                      <ElDescriptionsItem label="已用存储">
                        {bytesLabel(_ctx.selectedRepo.used_bytes)}
                      </ElDescriptionsItem>
                      <ElDescriptionsItem label="配额">
                        {_ctx.selectedRepo.quota_bytes == null
                          ? "继承命名空间配额"
                          : bytesLabel(_ctx.selectedRepo.quota_bytes)}
                      </ElDescriptionsItem>
                      <ElDescriptionsItem label="用量">
                        {_ctx.selectedRepo.percentage_used == null
                          ? "—"
                          : _ctx.selectedRepo.percentage_used.toFixed(1) + "%"}
                      </ElDescriptionsItem>
                    </ElDescriptions>
                    {_ctx.loadingStorage ? (
                      <p role="status" className="repo-detail-status">
                        正在加载存储明细…
                      </p>
                    ) : storageError.value ? (
                      <div role="alert" className="repo-detail-status">
                        存储明细暂不可用。
                        <ElButton
                          size="small"
                          text
                          onClick={_ctx.loadStorageBreakdown}
                        >
                          重试
                        </ElButton>
                      </div>
                    ) : (
                      _ctx.storageBreakdown && (
                        <section className="repo-storage-breakdown">
                          <h3>存储明细</h3>
                          <ElDescriptions column={2}>
                            <ElDescriptionsItem label="普通文件">
                              {bytesLabel(
                                _ctx.storageBreakdown.regular_files_size,
                              )}
                            </ElDescriptionsItem>
                            <ElDescriptionsItem label="LFS 文件">
                              {bytesLabel(_ctx.storageBreakdown.lfs_files_size)}
                            </ElDescriptionsItem>
                            <ElDescriptionsItem label="文件总大小">
                              {bytesLabel(_ctx.storageBreakdown.total_size)}
                            </ElDescriptionsItem>
                            <ElDescriptionsItem label="LFS 文件记录">
                              {_ctx.storageBreakdown.lfs_object_count ?? "—"}
                            </ElDescriptionsItem>
                            <ElDescriptionsItem label="LFS 对象">
                              {_ctx.storageBreakdown.unique_lfs_objects ?? "—"}
                            </ElDescriptionsItem>
                            <ElDescriptionsItem label="去重节省">
                              {bytesLabel(
                                _ctx.storageBreakdown.deduplication_savings,
                              )}
                            </ElDescriptionsItem>
                          </ElDescriptions>
                        </section>
                      )
                    )}
                  </ElTabPane>
                  <ElTabPane label="操作" name="actions">
                    <section className="repo-action-section">
                      <h3>移动或重命名仓库</h3>
                      <ElForm
                        labelPosition="top"
                        onSubmit={(event) => {
                          event.preventDefault();
                          _ctx.confirmMoveRepo();
                        }}
                      >
                        <div className="repo-move-fields">
                          <ElFormItem label="目标命名空间">
                            <ElInput
                              modelValue={_ctx.moveForm.toNamespace}
                              onUpdateModelValue={(value) => {
                                _ctx.moveForm.toNamespace = value;
                              }}
                            />
                          </ElFormItem>
                          <ElFormItem label="目标名称">
                            <ElInput
                              modelValue={_ctx.moveForm.toName}
                              onUpdateModelValue={(value) => {
                                _ctx.moveForm.toName = value;
                              }}
                            />
                          </ElFormItem>
                        </div>
                        <ElButton
                          nativeType="submit"
                          loading={_ctx.actionLoading}
                        >
                          移动仓库
                        </ElButton>
                      </ElForm>
                    </section>
                    <section className="repo-action-section">
                      <h3>清除仓库历史</h3>
                      <p>清除全部历史提交和文件版本，仅保留当前状态。</p>
                      <ElButton
                        type="danger"
                        onClick={_ctx.confirmSquashRepo}
                        loading={_ctx.actionLoading}
                      >
                        清除历史
                      </ElButton>
                    </section>
                    <section className="repo-action-section">
                      <h3>删除仓库</h3>
                      <p>永久删除仓库及其文件、历史和元数据。</p>
                      <ElButton
                        type="danger"
                        onClick={_ctx.confirmDeleteRepo}
                        loading={_ctx.actionLoading}
                      >
                        删除仓库
                      </ElButton>
                    </section>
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

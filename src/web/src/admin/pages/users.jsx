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
  ElDropdown,
  ElDropdownMenu,
  ElDropdownItem,
  ElCheckbox,
  ElButton,
  ElCard,
  ElInput,
  ElSwitch,
  ElEmpty,
  ElTable,
  ElTableColumn,
  ElTag,
  ElDialog,
  ElForm,
  ElFormItem,
  ElDescriptions,
  ElDescriptionsItem,
  ElDivider,
} = UI;
import AdminLayout from "@admin/components/AdminLayout.jsx";
import { useAdminStore } from "@admin/stores/admin";
import {
  listUsers,
  getUserInfo,
  createUser,
  deleteUser,
  setEmailVerification,
  updateUserQuota,
} from "@admin/utils/api";
import { formatBytes } from "@admin/utils/api";
import { ElMessage, ElMessageBox } from "@shared/ui";
import dayjs from "dayjs";
import "./users.css";
export default view(function Page_users({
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
  const users = cell([]);
  const loading = cell(false);
  const dialogVisible = cell(false);
  const userDialogVisible = cell(false);
  const quotaDialogVisible = cell(false);
  const selectedUser = cell(null);
  const quotaForm = cell({
    username: "",
    private_quota_bytes: null,
    public_quota_bytes: null,
  });
  const quotaInputPrivate = cell("");
  const quotaInputPublic = cell("");

  // Parse human-readable size (100G, 5TB, 500MB) to bytes (decimal 1000^k)
  function parseHumanSize(input) {
    if (!input || input === "null" || input === "unlimited") return null;
    const match = input.trim().match(/^(\d+(?:\.\d+)?)\s*([KMGTB]+)?$/i);
    if (!match) return null;
    const value = parseFloat(match[1]);
    const unit = (match[2] || "").toUpperCase().replace("B", "");
    const multipliers = {
      "": 1,
      K: 1000,
      M: 1000000,
      G: 1000000000,
      T: 1000000000000,
    };
    return Math.floor(value * (multipliers[unit] || 1));
  }

  // Format bytes to human-readable (decimal)
  function formatBytesDecimal(bytes) {
    if (bytes === null || bytes === undefined) return "不限";
    if (bytes === 0) return "0 B";
    const units = ["B", "KB", "MB", "GB", "TB"];
    let size = bytes;
    let unitIndex = 0;
    while (size >= 1000 && unitIndex < units.length - 1) {
      size /= 1000;
      unitIndex++;
    }
    return `${size.toFixed(2)} ${units[unitIndex]}`;
  }

  // Search and filters
  const searchQuery = cell("");
  const searchDebounceTimer = cell(null);
  const showOrgs = cell(true); // Toggle to show/hide organizations

  // Pagination
  const currentPage = cell(1);
  const pageSize = cell(20);

  // Sorting
  const sortBy = cell("id");
  const sortOrder = cell("ascending");

  // Computed sorted users
  const sortedUsers = derived(() => {
    if (!users.value || users.value.length === 0) return [];
    const sorted = [...users.value];
    sorted.sort((a, b) => {
      let aVal, bVal;
      switch (sortBy.value) {
        case "id":
          aVal = a.id;
          bVal = b.id;
          break;
        case "username":
          aVal = a.username?.toLowerCase() || "";
          bVal = b.username?.toLowerCase() || "";
          break;
        case "private_used":
          aVal = a.private_used_bytes || 0;
          bVal = b.private_used_bytes || 0;
          break;
        case "public_used":
          aVal = a.public_used_bytes || 0;
          bVal = b.public_used_bytes || 0;
          break;
        case "total_used":
          aVal = (a.private_used_bytes || 0) + (a.public_used_bytes || 0);
          bVal = (b.private_used_bytes || 0) + (b.public_used_bytes || 0);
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

  // Create user form
  const createForm = cell({
    username: "",
    email: "",
    password: "",
    email_verified: false,
    private_quota_bytes: null,
    public_quota_bytes: null,
  });
  function checkAuth() {
    if (!adminStore.token) {
      router.push("/login");
      return false;
    }
    return true;
  }
  async function loadUsers() {
    if (!checkAuth()) return;
    loading.value = true;
    try {
      const response = await listUsers(adminStore.token, {
        search: searchQuery.value || undefined,
        limit: pageSize.value,
        offset: (currentPage.value - 1) * pageSize.value,
        include_orgs: showOrgs.value,
      });
      users.value = response.users;
    } catch (error) {
      console.error("加载用户列表失败:", error);
      if (error.response?.status === 401 || error.response?.status === 403) {
        ElMessage.error("管理员令牌无效，请重新登录。");
        adminStore.logout();
        router.push("/login");
      } else {
        ElMessage.error(
          error.response?.data?.detail?.error || "加载用户列表失败",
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
      loadUsers();
    }, 500);
  }
  function clearSearch() {
    searchQuery.value = "";
    loadUsers();
  }
  async function handleViewUser(row) {
    if (!checkAuth()) return;
    try {
      selectedUser.value = await getUserInfo(adminStore.token, row.username);
      userDialogVisible.value = true;
    } catch (error) {
      ElMessage.error(
        error.response?.data?.detail?.error || "加载用户信息失败",
      );
    }
  }
  async function handleCreateUser() {
    if (!checkAuth()) return;
    try {
      await createUser(adminStore.token, createForm.value);
      ElMessage.success("已创建用户");
      dialogVisible.value = false;
      resetForm();
      loadUsers();
    } catch (error) {
      console.error("创建用户失败:", error);
      ElMessage.error(error.response?.data?.detail?.error || "创建用户失败");
    }
  }
  async function handleDeleteUser(row) {
    if (!checkAuth()) return;
    try {
      await ElMessageBox.confirm(
        `确认删除用户「${row.username}」？此操作将移除其会话、令牌及组织成员关系。若该用户拥有仓库，还需再次确认。`,
        "确认删除",
        {
          confirmButtonText: "删除",
          cancelButtonText: "取消",
          type: "warning",
          distinguishCancelAndClose: true,
          confirmButtonClass: "el-button--danger",
        },
      );
      await deleteUser(adminStore.token, row.username, false);
      ElMessage.success("已删除用户");
      loadUsers();
    } catch (error) {
      if (error === "cancel" || error === "close") return;

      // Check if user owns repositories
      if (error.response?.data?.detail?.owned_repositories) {
        const repos = error.response.data.detail.owned_repositories;
        try {
          await ElMessageBox.confirm(
            `该用户拥有以下 ${repos.length} 个仓库。\n${repos.join("\n")}\n确定同时删除用户和所有仓库？此操作无法撤销。`,
            "强制删除用户及仓库",
            {
              confirmButtonText: "删除用户及全部仓库",
              cancelButtonText: "取消",
              type: "error",
              confirmButtonClass: "el-button--danger",
            },
          );
          await deleteUser(adminStore.token, row.username, true);
          ElMessage.success("已删除用户及仓库");
          loadUsers();
        } catch (forceError) {
          if (forceError !== "cancel" && forceError !== "close") {
            ElMessage.error("删除用户失败");
          }
        }
      } else {
        ElMessage.error(error.response?.data?.detail?.error || "删除用户失败");
      }
    }
  }
  function openQuotaDialog() {
    quotaForm.value = {
      username: selectedUser.value.username,
      private_quota_bytes: selectedUser.value.private_quota_bytes,
      public_quota_bytes: selectedUser.value.public_quota_bytes,
    };

    // Set human-readable inputs
    quotaInputPrivate.value =
      selectedUser.value.private_quota_bytes !== null
        ? formatBytesDecimal(selectedUser.value.private_quota_bytes)
        : "unlimited";
    quotaInputPublic.value =
      selectedUser.value.public_quota_bytes !== null
        ? formatBytesDecimal(selectedUser.value.public_quota_bytes)
        : "unlimited";
    quotaDialogVisible.value = true;
  }
  function updateQuotaFromInput(type) {
    const input =
      type === "private" ? quotaInputPrivate.value : quotaInputPublic.value;
    const bytes = parseHumanSize(input);
    if (type === "private") {
      quotaForm.value.private_quota_bytes = bytes;
    } else {
      quotaForm.value.public_quota_bytes = bytes;
    }
  }
  async function saveQuota() {
    if (!checkAuth()) return;
    try {
      loading.value = true;
      await updateUserQuota(
        adminStore.token,
        quotaForm.value.username,
        quotaForm.value.private_quota_bytes,
        quotaForm.value.public_quota_bytes,
      );
      ElMessage.success("已更新存储配额");
      quotaDialogVisible.value = false;
      userDialogVisible.value = false;
      await loadUsers();
    } catch (error) {
      ElMessage.error(error.response?.data?.detail?.error || "更新配额失败");
    } finally {
      loading.value = false;
    }
  }
  async function handleToggleEmailVerification(row) {
    if (!checkAuth()) return;
    const newStatus = !row.email_verified;
    try {
      await setEmailVerification(adminStore.token, row.username, newStatus);
      ElMessage.success(`${newStatus ? "邮箱已验证" : "已取消邮箱验证"}`);
      loadUsers();
    } catch (error) {
      ElMessage.error(
        error.response?.data?.detail?.error || "更新邮箱验证状态失败",
      );
    }
  }
  function resetForm() {
    createForm.value = {
      username: "",
      email: "",
      password: "",
      email_verified: false,
      private_quota_bytes: null,
      public_quota_bytes: null,
    };
  }
  function formatDate(dateStr) {
    return dayjs(dateStr).format("YYYY-MM-DD HH:mm");
  }
  function handleSortChange({ prop, order }) {
    if (!prop || !order) {
      sortBy.value = "id";
      sortOrder.value = "ascending";
      return;
    }
    sortBy.value = prop;
    sortOrder.value = order;
  }
  function isQuotaExceeded(used, quota) {
    if (quota === null || quota === undefined) return false; // Unlimited
    return used > quota;
  }
  __life.onMount(() => {
    loadUsers();
  });
  const _ctx = bindings(
    {
      get router() {
        return router;
      },
      get adminStore() {
        return adminStore;
      },
      get users() {
        return users;
      },
      get loading() {
        return loading;
      },
      get dialogVisible() {
        return dialogVisible;
      },
      get userDialogVisible() {
        return userDialogVisible;
      },
      get quotaDialogVisible() {
        return quotaDialogVisible;
      },
      get selectedUser() {
        return selectedUser;
      },
      get quotaForm() {
        return quotaForm;
      },
      get quotaInputPrivate() {
        return quotaInputPrivate;
      },
      get quotaInputPublic() {
        return quotaInputPublic;
      },
      get parseHumanSize() {
        return parseHumanSize;
      },
      get formatBytesDecimal() {
        return formatBytesDecimal;
      },
      get searchQuery() {
        return searchQuery;
      },
      get searchDebounceTimer() {
        return searchDebounceTimer;
      },
      get showOrgs() {
        return showOrgs;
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
      get sortedUsers() {
        return sortedUsers;
      },
      get createForm() {
        return createForm;
      },
      get checkAuth() {
        return checkAuth;
      },
      get loadUsers() {
        return loadUsers;
      },
      get handleSearchInput() {
        return handleSearchInput;
      },
      get clearSearch() {
        return clearSearch;
      },
      get handleViewUser() {
        return handleViewUser;
      },
      get handleCreateUser() {
        return handleCreateUser;
      },
      get handleDeleteUser() {
        return handleDeleteUser;
      },
      get openQuotaDialog() {
        return openQuotaDialog;
      },
      get updateQuotaFromInput() {
        return updateQuotaFromInput;
      },
      get saveQuota() {
        return saveQuota;
      },
      get handleToggleEmailVerification() {
        return handleToggleEmailVerification;
      },
      get resetForm() {
        return resetForm;
      },
      get formatDate() {
        return formatDate;
      },
      get handleSortChange() {
        return handleSortChange;
      },
      get isQuotaExceeded() {
        return isQuotaExceeded;
      },
      get AdminLayout() {
        return AdminLayout;
      },
      get useAdminStore() {
        return useAdminStore;
      },
      get listUsers() {
        return listUsers;
      },
      get getUserInfo() {
        return getUserInfo;
      },
      get createUser() {
        return createUser;
      },
      get deleteUser() {
        return deleteUser;
      },
      get setEmailVerification() {
        return setEmailVerification;
      },
      get updateUserQuota() {
        return updateUserQuota;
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
      <AdminLayout data-r28cf7d42={""}>
        <div data-r28cf7d42={""} className={classes("page-container")}>
          <div data-r28cf7d42={""} className="admin-page-heading">
            <div className="admin-title">
              <h1>用户</h1>
              <p className="admin-page-description">
                管理账户、验证状态与存储配额。
              </p>
            </div>
            <ElButton
              data-r28cf7d42={""}
              type={"primary"}
              onClick={(_$event) => {
                _ctx.dialogVisible = true;
              }}
              icon={"Plus"}
            >
              {" 创建用户 "}
            </ElButton>
          </div>
          <ElCard data-r28cf7d42={""} className="admin-filter-panel">
            <div
              data-r28cf7d42={""}
              className={classes("flex gap-4 items-center flex-wrap")}
            >
              <ElInput
                data-r28cf7d42={""}
                modelValue={_ctx.searchQuery ?? undefined}
                onUpdateModelValue={($event) => {
                  _ctx.searchQuery = $event;
                }}
                placeholder={"搜索用户名或邮箱…"}
                clearable={true}
                onInput={_ctx.handleSearchInput}
                onClear={_ctx.clearSearch}
                style={styleObject("max-width: 400px")}
                slots={{
                  prefix: (__slot) => (
                    <>
                      <div
                        data-r28cf7d42={""}
                        className={classes("i-carbon-search text-muted")}
                      ></div>
                    </>
                  ),
                }}
              ></ElInput>
              <ElButton onClick={_ctx.loadUsers}>刷新</ElButton>
              <ElSwitch
                data-r28cf7d42={""}
                modelValue={_ctx.showOrgs ?? undefined}
                onUpdateModelValue={($event) => {
                  _ctx.showOrgs = $event;
                }}
                onChange={_ctx.loadUsers}
                activeText={"包含组织"}
                inactiveText={"仅用户"}
              ></ElSwitch>
              {_ctx.searchQuery ? (
                <span
                  data-r28cf7d42={""}
                  className={classes("text-sm text-muted")}
                >
                  {" 正在搜索“"}
                  {display(_ctx.searchQuery)}
                  {"”"}
                </span>
              ) : null}
            </div>
          </ElCard>
          <ElCard data-r28cf7d42={""}>
            {!_ctx.loading && _ctx.users.length === 0 ? (
              <ElEmpty data-r28cf7d42={""} description={"暂无用户"}></ElEmpty>
            ) : (
              <ElTable
                className="admin-users-table admin-records"
                data-r28cf7d42={""}
                data={_ctx.sortedUsers}
                loading={_ctx.loading}
                onSortChange={_ctx.handleSortChange}
                defaultSort={{
                  prop: "id",
                  order: "ascending",
                }}
              >
                <ElTableColumn
                  prop="username"
                  label="用户"
                  sortable="custom"
                  slots={{
                    default: ({ row }) => (
                      <div className="admin-cell-stack">
                        <span className="admin-cell-key">{row.username}</span>
                        <small>{row.email || "—"}</small>
                        <small>
                          ID {row.id}
                          {row.is_org ? " · 组织" : ""}
                        </small>
                      </div>
                    ),
                  }}
                />
                <ElTableColumn
                  prop="total_used"
                  label="存储"
                  align="right"
                  width={240}
                  sortable="custom"
                  slots={{
                    default: ({ row }) => (
                      <div className="admin-cell-stack">
                        <span>
                          共{" "}
                          {_ctx.formatBytes(
                            (row.private_used_bytes || 0) +
                              (row.public_used_bytes || 0),
                          )}
                        </span>
                        <small>
                          私有：{_ctx.formatBytes(row.private_used_bytes)} /{" "}
                          {row.private_quota_bytes == null
                            ? "不限"
                            : _ctx.formatBytes(row.private_quota_bytes)}
                        </small>
                        <small>
                          公开：{_ctx.formatBytes(row.public_used_bytes)} /{" "}
                          {row.public_quota_bytes == null
                            ? "不限"
                            : _ctx.formatBytes(row.public_quota_bytes)}
                        </small>
                      </div>
                    ),
                  }}
                />
                <ElTableColumn
                  label="状态"
                  width={128}
                  slots={{
                    default: ({ row }) => (
                      <div className="admin-cell-stack">
                        <span>{row.email_verified ? "已验证" : "未验证"}</span>
                        <small>{row.is_active ? "已启用" : "已停用"}</small>
                      </div>
                    ),
                  }}
                />
                <ElTableColumn
                  prop="created_at"
                  label="创建时间"
                  width={192}
                  sortable="custom"
                  slots={{
                    default: ({ row }) => (
                      <span>
                        {row.created_at
                          ? _ctx.formatDate(row.created_at).replace(" ", " · ")
                          : "—"}
                      </span>
                    ),
                  }}
                />
                <ElTableColumn
                  label="操作"
                  width={152}
                  slots={{
                    default: ({ row }) => (
                      <div className="admin-row-actions">
                        <ElButton
                          size="small"
                          text
                          onClick={() => _ctx.handleViewUser(row)}
                        >
                          查看
                        </ElButton>
                        <ElDropdown
                          trigger="click"
                          triggerClassName="admin-more"
                          slots={{
                            dropdown: () => (
                              <ElDropdownMenu>
                                <ElDropdownItem
                                  onClick={() =>
                                    _ctx.handleToggleEmailVerification(row)
                                  }
                                >
                                  {row.email_verified
                                    ? "取消邮箱验证"
                                    : "验证邮箱"}
                                </ElDropdownItem>
                                <ElDropdownItem
                                  divided
                                  onClick={() => _ctx.handleDeleteUser(row)}
                                >
                                  <span className="text-danger">删除用户</span>
                                </ElDropdownItem>
                              </ElDropdownMenu>
                            ),
                          }}
                        >
                          <span aria-label={row.username + "的更多操作"}>
                            更多{" "}
                            <span
                              className="i-carbon-chevron-down"
                              aria-hidden="true"
                            />
                          </span>
                        </ElDropdown>
                      </div>
                    ),
                  }}
                />
              </ElTable>
            )}
            {!_ctx.loading && _ctx.users.length > 0 && (
              <p className="admin-users-count">
                本页 {_ctx.users.length} 个账户
              </p>
            )}
          </ElCard>
          <ElDialog
            data-r28cf7d42={""}
            modelValue={_ctx.dialogVisible ?? undefined}
            onUpdateModelValue={($event) => {
              _ctx.dialogVisible = $event;
            }}
            title="创建用户"
            width="736px"
            top="112px"
            showClose={false}
            className="create-user-dialog"
            onClose={_ctx.resetForm}
            slots={{
              footer: (__slot) => (
                <>
                  <ElButton
                    data-r28cf7d42={""}
                    onClick={(_$event) => {
                      _ctx.dialogVisible = false;
                    }}
                  >
                    {"取消"}
                  </ElButton>
                  <ElButton
                    data-r28cf7d42={""}
                    type={"primary"}
                    onClick={_ctx.handleCreateUser}
                  >
                    {"创建用户"}
                  </ElButton>
                </>
              ),
            }}
          >
            <ElForm
              model={_ctx.createForm}
              labelPosition="top"
              className="create-user-form"
            >
              <div className="create-user-identity">
                <ElFormItem label="用户名">
                  <ElInput
                    modelValue={_ctx.createForm.username}
                    onUpdateModelValue={(v) => {
                      _ctx.createForm.username = v;
                    }}
                    placeholder="用户名"
                  />
                </ElFormItem>
                <ElFormItem label="邮箱">
                  <ElInput
                    type="email"
                    modelValue={_ctx.createForm.email}
                    onUpdateModelValue={(v) => {
                      _ctx.createForm.email = v;
                    }}
                    placeholder="user@example.com"
                  />
                </ElFormItem>
              </div>
              <ElFormItem label="密码">
                <ElInput
                  type="password"
                  showPassword
                  modelValue={_ctx.createForm.password}
                  onUpdateModelValue={(v) => {
                    _ctx.createForm.password = v;
                  }}
                  placeholder="请输入密码"
                />
              </ElFormItem>
              <div className="create-user-verified">
                <ElCheckbox
                  modelValue={_ctx.createForm.email_verified}
                  onUpdateModelValue={(v) => {
                    _ctx.createForm.email_verified = v;
                  }}
                >
                  <span>
                    邮箱已验证<small>将此邮箱标记为已验证。</small>
                  </span>
                </ElCheckbox>
              </div>
              <div className="create-user-quotas">
                <ElFormItem label="私有配额（字节）">
                  <ElInput
                    type="number"
                    modelValue={_ctx.createForm.private_quota_bytes}
                    onUpdateModelValue={(v) => {
                      _ctx.createForm.private_quota_bytes = v;
                    }}
                    placeholder="选填"
                  />
                  <p className="field-help">留空表示不限。</p>
                </ElFormItem>
                <ElFormItem label="公开配额（字节）">
                  <ElInput
                    type="number"
                    modelValue={_ctx.createForm.public_quota_bytes}
                    onUpdateModelValue={(v) => {
                      _ctx.createForm.public_quota_bytes = v;
                    }}
                    placeholder="选填"
                  />
                  <p className="field-help">留空表示不限。</p>
                </ElFormItem>
              </div>
            </ElForm>
          </ElDialog>
          <ElDialog
            data-r28cf7d42={""}
            modelValue={_ctx.userDialogVisible ?? undefined}
            onUpdateModelValue={($event) => {
              _ctx.userDialogVisible = $event;
            }}
            title={"用户详情"}
            width={"700px"}
            slots={{
              footer: (__slot) => (
                <>
                  <ElButton
                    data-r28cf7d42={""}
                    onClick={(_$event) => {
                      _ctx.userDialogVisible = false;
                    }}
                  >
                    {"关闭"}
                  </ElButton>
                  <ElButton
                    data-r28cf7d42={""}
                    type={"primary"}
                    onClick={_ctx.openQuotaDialog}
                  >
                    {" 编辑配额 "}
                  </ElButton>
                </>
              ),
            }}
          >
            {_ctx.selectedUser ? (
              <div data-r28cf7d42={""} className={classes("user-details")}>
                <ElDescriptions data-r28cf7d42={""} column={2} border={true}>
                  <ElDescriptionsItem data-r28cf7d42={""} label={"ID"}>
                    {display(_ctx.selectedUser.id)}
                  </ElDescriptionsItem>
                  <ElDescriptionsItem data-r28cf7d42={""} label={"用户名"}>
                    {display(_ctx.selectedUser.username)}
                  </ElDescriptionsItem>
                  <ElDescriptionsItem data-r28cf7d42={""} label={"邮箱"}>
                    {display(_ctx.selectedUser.email)}
                  </ElDescriptionsItem>
                  <ElDescriptionsItem data-r28cf7d42={""} label={"邮箱已验证"}>
                    <ElTag
                      data-r28cf7d42={""}
                      type={
                        _ctx.selectedUser.email_verified ? "success" : "warning"
                      }
                    >
                      {display(_ctx.selectedUser.email_verified ? "是" : "否")}
                    </ElTag>
                  </ElDescriptionsItem>
                  <ElDescriptionsItem data-r28cf7d42={""} label="账户已启用">
                    <ElTag
                      data-r28cf7d42={""}
                      type={_ctx.selectedUser.is_active ? "success" : "danger"}
                    >
                      {display(_ctx.selectedUser.is_active ? "是" : "否")}
                    </ElTag>
                  </ElDescriptionsItem>
                  <ElDescriptionsItem data-r28cf7d42={""} label={"创建时间"}>
                    {display(_ctx.formatDate(_ctx.selectedUser.created_at))}
                  </ElDescriptionsItem>
                </ElDescriptions>
                <ElDivider data-r28cf7d42={""}></ElDivider>
                <h3
                  data-r28cf7d42={""}
                  className={classes("text-lg font-bold mb-3")}
                >
                  {"存储配额"}
                </h3>
                <ElDescriptions data-r28cf7d42={""} column={2} border={true}>
                  <ElDescriptionsItem data-r28cf7d42={""} label={"私有配额"}>
                    {display(
                      _ctx.formatBytes(_ctx.selectedUser.private_quota_bytes),
                    )}
                  </ElDescriptionsItem>
                  <ElDescriptionsItem
                    data-r28cf7d42={""}
                    label={"已用私有存储"}
                  >
                    {display(
                      _ctx.formatBytes(_ctx.selectedUser.private_used_bytes),
                    )}
                  </ElDescriptionsItem>
                  <ElDescriptionsItem data-r28cf7d42={""} label={"公开配额"}>
                    {display(
                      _ctx.formatBytes(_ctx.selectedUser.public_quota_bytes),
                    )}
                  </ElDescriptionsItem>
                  <ElDescriptionsItem
                    data-r28cf7d42={""}
                    label={"已用公开存储"}
                  >
                    {display(
                      _ctx.formatBytes(_ctx.selectedUser.public_used_bytes),
                    )}
                  </ElDescriptionsItem>
                </ElDescriptions>
              </div>
            ) : null}
          </ElDialog>
          <ElDialog
            data-r28cf7d42={""}
            modelValue={_ctx.quotaDialogVisible ?? undefined}
            onUpdateModelValue={($event) => {
              _ctx.quotaDialogVisible = $event;
            }}
            title={"编辑存储配额"}
            width={"600px"}
            slots={{
              footer: (__slot) => (
                <>
                  <ElButton
                    data-r28cf7d42={""}
                    onClick={(_$event) => {
                      _ctx.quotaDialogVisible = false;
                    }}
                  >
                    {"取消"}
                  </ElButton>
                  <ElButton
                    data-r28cf7d42={""}
                    type={"primary"}
                    onClick={_ctx.saveQuota}
                    loading={_ctx.loading}
                  >
                    {" 保存 "}
                  </ElButton>
                </>
              ),
            }}
          >
            <ElForm
              data-r28cf7d42={""}
              model={_ctx.quotaForm}
              labelWidth={"150px"}
            >
              <ElFormItem data-r28cf7d42={""} label={"用户名"}>
                <span data-r28cf7d42={""}>
                  {display(_ctx.quotaForm.username)}
                </span>
              </ElFormItem>
              <ElDivider data-r28cf7d42={""} contentPosition={"left"}>
                {"公开配额"}
              </ElDivider>
              <ElFormItem data-r28cf7d42={""} label={"公开配额"}>
                <ElInput
                  data-r28cf7d42={""}
                  modelValue={_ctx.quotaInputPublic ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.quotaInputPublic = $event;
                  }}
                  onBlur={(_$event) => {
                    _ctx.updateQuotaFromInput("public");
                  }}
                  placeholder={"例如 10G、500MB 或 unlimited"}
                  slots={{
                    append: (__slot) => (
                      <>
                        <span
                          data-r28cf7d42={""}
                          className={classes("text-xs")}
                        >
                          {"= "}
                          {display(
                            _ctx.formatBytesDecimal(
                              _ctx.quotaForm.public_quota_bytes,
                            ),
                          )}
                        </span>
                      </>
                    ),
                  }}
                ></ElInput>
                <div
                  data-r28cf7d42={""}
                  className={classes("text-xs text-muted mt-1")}
                >
                  {
                    " 支持 100G、5TB、500MB 或 unlimited。1 GB 按十亿字节计算。 "
                  }
                </div>
              </ElFormItem>
              <ElFormItem data-r28cf7d42={""} label={"快捷预设"}>
                <div
                  data-r28cf7d42={""}
                  className={classes("flex gap-2 flex-wrap")}
                >
                  <ElButton
                    data-r28cf7d42={""}
                    size={"small"}
                    onClick={(_$event) => {
                      (_$event) => {
                        _ctx.quotaInputPublic = "5G";
                        _ctx.updateQuotaFromInput("public");
                      };
                    }}
                  >
                    {"5GB"}
                  </ElButton>
                  <ElButton
                    data-r28cf7d42={""}
                    size={"small"}
                    onClick={(_$event) => {
                      (_$event) => {
                        _ctx.quotaInputPublic = "10G";
                        _ctx.updateQuotaFromInput("public");
                      };
                    }}
                  >
                    {"10GB"}
                  </ElButton>
                  <ElButton
                    data-r28cf7d42={""}
                    size={"small"}
                    onClick={(_$event) => {
                      (_$event) => {
                        _ctx.quotaInputPublic = "50G";
                        _ctx.updateQuotaFromInput("public");
                      };
                    }}
                  >
                    {"50GB"}
                  </ElButton>
                  <ElButton
                    data-r28cf7d42={""}
                    size={"small"}
                    onClick={(_$event) => {
                      (_$event) => {
                        _ctx.quotaInputPublic = "100G";
                        _ctx.updateQuotaFromInput("public");
                      };
                    }}
                  >
                    {"100GB"}
                  </ElButton>
                  <ElButton
                    data-r28cf7d42={""}
                    size={"small"}
                    onClick={(_$event) => {
                      (_$event) => {
                        _ctx.quotaInputPublic = "unlimited";
                        _ctx.updateQuotaFromInput("public");
                      };
                    }}
                  >
                    {"不限"}
                  </ElButton>
                </div>
              </ElFormItem>
              <ElDivider data-r28cf7d42={""} contentPosition={"left"}>
                {"私有配额"}
              </ElDivider>
              <ElFormItem data-r28cf7d42={""} label={"私有配额"}>
                <ElInput
                  data-r28cf7d42={""}
                  modelValue={_ctx.quotaInputPrivate ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.quotaInputPrivate = $event;
                  }}
                  onBlur={(_$event) => {
                    _ctx.updateQuotaFromInput("private");
                  }}
                  placeholder={"例如 10G、500MB 或 unlimited"}
                  slots={{
                    append: (__slot) => (
                      <>
                        <span
                          data-r28cf7d42={""}
                          className={classes("text-xs")}
                        >
                          {"= "}
                          {display(
                            _ctx.formatBytesDecimal(
                              _ctx.quotaForm.private_quota_bytes,
                            ),
                          )}
                        </span>
                      </>
                    ),
                  }}
                ></ElInput>
                <div
                  data-r28cf7d42={""}
                  className={classes("text-xs text-muted mt-1")}
                >
                  {" 支持 100G、5TB、500MB 或 unlimited。 "}
                </div>
              </ElFormItem>
              <ElFormItem data-r28cf7d42={""} label={"快捷预设"}>
                <div
                  data-r28cf7d42={""}
                  className={classes("flex gap-2 flex-wrap")}
                >
                  <ElButton
                    data-r28cf7d42={""}
                    size={"small"}
                    onClick={(_$event) => {
                      (_$event) => {
                        _ctx.quotaInputPrivate = "5G";
                        _ctx.updateQuotaFromInput("private");
                      };
                    }}
                  >
                    {"5GB"}
                  </ElButton>
                  <ElButton
                    data-r28cf7d42={""}
                    size={"small"}
                    onClick={(_$event) => {
                      (_$event) => {
                        _ctx.quotaInputPrivate = "10G";
                        _ctx.updateQuotaFromInput("private");
                      };
                    }}
                  >
                    {"10GB"}
                  </ElButton>
                  <ElButton
                    data-r28cf7d42={""}
                    size={"small"}
                    onClick={(_$event) => {
                      (_$event) => {
                        _ctx.quotaInputPrivate = "50G";
                        _ctx.updateQuotaFromInput("private");
                      };
                    }}
                  >
                    {"50GB"}
                  </ElButton>
                  <ElButton
                    data-r28cf7d42={""}
                    size={"small"}
                    onClick={(_$event) => {
                      (_$event) => {
                        _ctx.quotaInputPrivate = "100G";
                        _ctx.updateQuotaFromInput("private");
                      };
                    }}
                  >
                    {"100GB"}
                  </ElButton>
                  <ElButton
                    data-r28cf7d42={""}
                    size={"small"}
                    onClick={(_$event) => {
                      (_$event) => {
                        _ctx.quotaInputPrivate = "unlimited";
                        _ctx.updateQuotaFromInput("private");
                      };
                    }}
                  >
                    {"不限"}
                  </ElButton>
                </div>
              </ElFormItem>
            </ElForm>
          </ElDialog>
        </div>
      </AdminLayout>
    </>
  );
});

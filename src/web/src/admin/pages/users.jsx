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
    if (bytes === null || bytes === undefined) return "Unlimited";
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
      console.error("Failed to load users:", error);
      if (error.response?.status === 401 || error.response?.status === 403) {
        ElMessage.error("Invalid admin token. Please login again.");
        adminStore.logout();
        router.push("/login");
      } else {
        ElMessage.error(
          error.response?.data?.detail?.error || "Failed to load users",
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
        error.response?.data?.detail?.error || "Failed to load user info",
      );
    }
  }
  async function handleCreateUser() {
    if (!checkAuth()) return;
    try {
      await createUser(adminStore.token, createForm.value);
      ElMessage.success("User created successfully");
      dialogVisible.value = false;
      resetForm();
      loadUsers();
    } catch (error) {
      console.error("Failed to create user:", error);
      ElMessage.error(
        error.response?.data?.detail?.error || "Failed to create user",
      );
    }
  }
  async function handleDeleteUser(row) {
    if (!checkAuth()) return;
    try {
      await ElMessageBox.confirm(
        `Are you sure you want to delete user "${row.username}"?

This will delete:
- All sessions and tokens
- All organization memberships

Repositories owned by this user will NOT be deleted unless you use force delete.`,
        "Confirm Delete",
        {
          confirmButtonText: "Delete",
          cancelButtonText: "Cancel",
          type: "warning",
          distinguishCancelAndClose: true,
          confirmButtonClass: "el-button--danger",
        },
      );
      await deleteUser(adminStore.token, row.username, false);
      ElMessage.success("User deleted successfully");
      loadUsers();
    } catch (error) {
      if (error === "cancel" || error === "close") return;

      // Check if user owns repositories
      if (error.response?.data?.detail?.owned_repositories) {
        const repos = error.response.data.detail.owned_repositories;
        try {
          await ElMessageBox.confirm(
            `User owns ${repos.length} repository(ies):

${repos.join("\n")}

Do you want to FORCE DELETE the user and ALL their repositories?
This action CANNOT be undone!`,
            "Force Delete Required",
            {
              confirmButtonText: "Force Delete Everything",
              cancelButtonText: "Cancel",
              type: "error",
              confirmButtonClass: "el-button--danger",
            },
          );
          await deleteUser(adminStore.token, row.username, true);
          ElMessage.success("User and repositories deleted successfully");
          loadUsers();
        } catch (forceError) {
          if (forceError !== "cancel" && forceError !== "close") {
            ElMessage.error("Failed to delete user");
          }
        }
      } else {
        ElMessage.error(
          error.response?.data?.detail?.error || "Failed to delete user",
        );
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
      ElMessage.success("Quota updated successfully");
      quotaDialogVisible.value = false;
      userDialogVisible.value = false;
      await loadUsers();
    } catch (error) {
      ElMessage.error(
        error.response?.data?.detail?.error || "Failed to update quota",
      );
    } finally {
      loading.value = false;
    }
  }
  async function handleToggleEmailVerification(row) {
    if (!checkAuth()) return;
    const newStatus = !row.email_verified;
    try {
      await setEmailVerification(adminStore.token, row.username, newStatus);
      ElMessage.success(
        `Email ${newStatus ? "verified" : "unverified"} successfully`,
      );
      loadUsers();
    } catch (error) {
      ElMessage.error(
        error.response?.data?.detail?.error ||
          "Failed to update email verification",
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
          <div
            data-r28cf7d42={""}
            className={classes("flex justify-between items-center mb-6")}
          >
            <h1
              data-r28cf7d42={""}
              className={classes(
                "text-3xl font-bold text-gray-900 dark:text-gray-100",
              )}
            >
              {" User Management "}
            </h1>
            <ElButton
              data-r28cf7d42={""}
              type={"primary"}
              onClick={(_$event) => {
                _ctx.dialogVisible = true;
              }}
              icon={"Plus"}
            >
              {" Create User "}
            </ElButton>
          </div>
          <ElCard data-r28cf7d42={""} className={classes("mb-4")}>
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
                placeholder={"Search users by username or email..."}
                clearable={true}
                onInput={_ctx.handleSearchInput}
                onClear={_ctx.clearSearch}
                style={styleObject("max-width: 500px")}
                slots={{
                  prefix: (__slot) => (
                    <>
                      <div
                        data-r28cf7d42={""}
                        className={classes("i-carbon-search text-gray-400")}
                      ></div>
                    </>
                  ),
                }}
              ></ElInput>
              <ElSwitch
                data-r28cf7d42={""}
                modelValue={_ctx.showOrgs ?? undefined}
                onUpdateModelValue={($event) => {
                  _ctx.showOrgs = $event;
                }}
                onChange={_ctx.loadUsers}
                activeText={"Show Organizations"}
                inactiveText={"Users Only"}
              ></ElSwitch>
              {_ctx.searchQuery ? (
                <span
                  data-r28cf7d42={""}
                  className={classes("text-sm text-gray-500")}
                >
                  {' Searching for: "'}
                  {display(_ctx.searchQuery)}
                  {'" '}
                </span>
              ) : null}
            </div>
          </ElCard>
          <ElCard data-r28cf7d42={""}>
            {!_ctx.loading && _ctx.users.length === 0 ? (
              <ElEmpty
                data-r28cf7d42={""}
                description={"No users found"}
              ></ElEmpty>
            ) : (
              <ElTable
                data-r28cf7d42={""}
                data={_ctx.sortedUsers}
                loading={_ctx.loading}
                stripe={true}
                onSortChange={_ctx.handleSortChange}
                defaultSort={{
                  prop: "id",
                  order: "ascending",
                }}
              >
                <ElTableColumn
                  data-r28cf7d42={""}
                  prop={"id"}
                  label={"ID"}
                  width={"80"}
                  sortable={"custom"}
                ></ElTableColumn>
                <ElTableColumn
                  data-r28cf7d42={""}
                  prop={"username"}
                  label={"Username"}
                  minWidth={"150"}
                  sortable={"custom"}
                  slots={{
                    default: ({ row }) => (
                      <>
                        <div
                          data-r28cf7d42={""}
                          className={classes("flex items-center gap-2")}
                        >
                          <span data-r28cf7d42={""}>
                            {display(row.username)}
                          </span>
                          {row.is_org ? (
                            <ElTag
                              data-r28cf7d42={""}
                              size={"small"}
                              type={"warning"}
                            >
                              {"ORG"}
                            </ElTag>
                          ) : null}
                        </div>
                      </>
                    ),
                  }}
                ></ElTableColumn>
                <ElTableColumn
                  data-r28cf7d42={""}
                  prop={"email"}
                  label={"Email"}
                  minWidth={"200"}
                ></ElTableColumn>
                <ElTableColumn
                  data-r28cf7d42={""}
                  prop={"private_used"}
                  label={"Private Storage"}
                  width={"140"}
                  align={"right"}
                  sortable={"custom"}
                  slots={{
                    default: ({ row }) => (
                      <>
                        <div
                          data-r28cf7d42={""}
                          className={classes("storage-cell")}
                        >
                          <span
                            data-r28cf7d42={""}
                            className={classes({
                              "text-danger": _ctx.isQuotaExceeded(
                                row.private_used_bytes,
                                row.private_quota_bytes,
                              ),
                            })}
                          >
                            {display(_ctx.formatBytes(row.private_used_bytes))}
                          </span>
                          <span
                            data-r28cf7d42={""}
                            className={classes("text-gray-400 text-xs")}
                          >
                            {" / "}
                            {display(_ctx.formatBytes(row.private_quota_bytes))}
                          </span>
                        </div>
                      </>
                    ),
                  }}
                ></ElTableColumn>
                <ElTableColumn
                  data-r28cf7d42={""}
                  prop={"public_used"}
                  label={"Public Storage"}
                  width={"140"}
                  align={"right"}
                  sortable={"custom"}
                  slots={{
                    default: ({ row }) => (
                      <>
                        <div
                          data-r28cf7d42={""}
                          className={classes("storage-cell")}
                        >
                          <span
                            data-r28cf7d42={""}
                            className={classes({
                              "text-danger": _ctx.isQuotaExceeded(
                                row.public_used_bytes,
                                row.public_quota_bytes,
                              ),
                            })}
                          >
                            {display(_ctx.formatBytes(row.public_used_bytes))}
                          </span>
                          <span
                            data-r28cf7d42={""}
                            className={classes("text-gray-400 text-xs")}
                          >
                            {" / "}
                            {display(_ctx.formatBytes(row.public_quota_bytes))}
                          </span>
                        </div>
                      </>
                    ),
                  }}
                ></ElTableColumn>
                <ElTableColumn
                  data-r28cf7d42={""}
                  prop={"total_used"}
                  label={"Total Storage"}
                  width={"140"}
                  align={"right"}
                  sortable={"custom"}
                  slots={{
                    default: ({ row }) => (
                      <>
                        {display(
                          _ctx.formatBytes(
                            (row.private_used_bytes || 0) +
                              (row.public_used_bytes || 0),
                          ),
                        )}
                      </>
                    ),
                  }}
                ></ElTableColumn>
                <ElTableColumn
                  data-r28cf7d42={""}
                  label={"Email Verified"}
                  width={"130"}
                  align={"center"}
                  slots={{
                    default: ({ row }) => (
                      <>
                        <ElTag
                          data-r28cf7d42={""}
                          type={row.email_verified ? "success" : "warning"}
                          size={"small"}
                        >
                          {display(
                            row.email_verified ? "Verified" : "Unverified",
                          )}
                        </ElTag>
                      </>
                    ),
                  }}
                ></ElTableColumn>
                <ElTableColumn
                  data-r28cf7d42={""}
                  label={"Active"}
                  width={"100"}
                  align={"center"}
                  slots={{
                    default: ({ row }) => (
                      <>
                        <ElTag
                          data-r28cf7d42={""}
                          type={row.is_active ? "success" : "danger"}
                          size={"small"}
                        >
                          {display(row.is_active ? "Active" : "Inactive")}
                        </ElTag>
                      </>
                    ),
                  }}
                ></ElTableColumn>
                <ElTableColumn
                  data-r28cf7d42={""}
                  prop={"created_at"}
                  label={"Created"}
                  width={"160"}
                  slots={{
                    default: ({ row }) => (
                      <>{display(_ctx.formatDate(row.created_at))}</>
                    ),
                  }}
                ></ElTableColumn>
                <ElTableColumn
                  data-r28cf7d42={""}
                  label={"Actions"}
                  width={"300"}
                  fixed={"right"}
                  slots={{
                    default: ({ row }) => (
                      <>
                        <ElButton
                          data-r28cf7d42={""}
                          size={"small"}
                          onClick={(_$event) => {
                            _ctx.handleViewUser(row);
                          }}
                          icon={"View"}
                        >
                          {" View "}
                        </ElButton>
                        <ElButton
                          data-r28cf7d42={""}
                          size={"small"}
                          type={row.email_verified ? "warning" : "success"}
                          onClick={(_$event) => {
                            _ctx.handleToggleEmailVerification(row);
                          }}
                        >
                          {display(row.email_verified ? "Unverify" : "Verify")}
                        </ElButton>
                        <ElButton
                          data-r28cf7d42={""}
                          size={"small"}
                          type={"danger"}
                          onClick={(_$event) => {
                            _ctx.handleDeleteUser(row);
                          }}
                          icon={"Delete"}
                        >
                          {" Delete "}
                        </ElButton>
                      </>
                    ),
                  }}
                ></ElTableColumn>
              </ElTable>
            )}
          </ElCard>
          <ElDialog
            data-r28cf7d42={""}
            modelValue={_ctx.dialogVisible ?? undefined}
            onUpdateModelValue={($event) => {
              _ctx.dialogVisible = $event;
            }}
            title={"Create New User"}
            width={"600px"}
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
                    {"Cancel"}
                  </ElButton>
                  <ElButton
                    data-r28cf7d42={""}
                    type={"primary"}
                    onClick={_ctx.handleCreateUser}
                  >
                    {"Create User"}
                  </ElButton>
                </>
              ),
            }}
          >
            <ElForm
              data-r28cf7d42={""}
              model={_ctx.createForm}
              labelWidth={"180px"}
            >
              <ElFormItem
                data-r28cf7d42={""}
                label={"Username"}
                required={true}
              >
                <ElInput
                  data-r28cf7d42={""}
                  modelValue={_ctx.createForm.username ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.createForm.username = $event;
                  }}
                  placeholder={"Enter username"}
                ></ElInput>
              </ElFormItem>
              <ElFormItem data-r28cf7d42={""} label={"Email"} required={true}>
                <ElInput
                  data-r28cf7d42={""}
                  modelValue={_ctx.createForm.email ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.createForm.email = $event;
                  }}
                  type={"email"}
                  placeholder={"Enter email"}
                ></ElInput>
              </ElFormItem>
              <ElFormItem
                data-r28cf7d42={""}
                label={"Password"}
                required={true}
              >
                <ElInput
                  data-r28cf7d42={""}
                  modelValue={_ctx.createForm.password ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.createForm.password = $event;
                  }}
                  type={"password"}
                  placeholder={"Enter password"}
                  showPassword={true}
                ></ElInput>
              </ElFormItem>
              <ElFormItem data-r28cf7d42={""} label={"Email Verified"}>
                <ElSwitch
                  data-r28cf7d42={""}
                  modelValue={_ctx.createForm.email_verified ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.createForm.email_verified = $event;
                  }}
                ></ElSwitch>
              </ElFormItem>
              <ElFormItem data-r28cf7d42={""} label={"Private Quota"}>
                <ElInput
                  data-r28cf7d42={""}
                  modelValue={_ctx.createForm.private_quota_bytes ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.createForm.private_quota_bytes = $event;
                  }}
                  type={"number"}
                  placeholder={"Leave empty for unlimited"}
                  slots={{
                    append: (__slot) => <>{"bytes"}</>,
                  }}
                ></ElInput>
                <div
                  data-r28cf7d42={""}
                  className={classes("text-xs text-gray-500 mt-1")}
                >
                  {
                    " Example: 10GB = 10737418240 bytes (leave empty for unlimited) "
                  }
                </div>
              </ElFormItem>
              <ElFormItem data-r28cf7d42={""} label={"Public Quota"}>
                <ElInput
                  data-r28cf7d42={""}
                  modelValue={_ctx.createForm.public_quota_bytes ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.createForm.public_quota_bytes = $event;
                  }}
                  type={"number"}
                  placeholder={"Leave empty for unlimited"}
                  slots={{
                    append: (__slot) => <>{"bytes"}</>,
                  }}
                ></ElInput>
                <div
                  data-r28cf7d42={""}
                  className={classes("text-xs text-gray-500 mt-1")}
                >
                  {
                    " Example: 50GB = 53687091200 bytes (leave empty for unlimited) "
                  }
                </div>
              </ElFormItem>
            </ElForm>
          </ElDialog>
          <ElDialog
            data-r28cf7d42={""}
            modelValue={_ctx.userDialogVisible ?? undefined}
            onUpdateModelValue={($event) => {
              _ctx.userDialogVisible = $event;
            }}
            title={"User Details"}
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
                    {"Close"}
                  </ElButton>
                  <ElButton
                    data-r28cf7d42={""}
                    type={"primary"}
                    onClick={_ctx.openQuotaDialog}
                  >
                    {" Edit Quota "}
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
                  <ElDescriptionsItem data-r28cf7d42={""} label={"Username"}>
                    {display(_ctx.selectedUser.username)}
                  </ElDescriptionsItem>
                  <ElDescriptionsItem data-r28cf7d42={""} label={"Email"}>
                    {display(_ctx.selectedUser.email)}
                  </ElDescriptionsItem>
                  <ElDescriptionsItem
                    data-r28cf7d42={""}
                    label={"Email Verified"}
                  >
                    <ElTag
                      data-r28cf7d42={""}
                      type={
                        _ctx.selectedUser.email_verified ? "success" : "warning"
                      }
                    >
                      {display(_ctx.selectedUser.email_verified ? "Yes" : "No")}
                    </ElTag>
                  </ElDescriptionsItem>
                  <ElDescriptionsItem data-r28cf7d42={""} label={"Active"}>
                    <ElTag
                      data-r28cf7d42={""}
                      type={_ctx.selectedUser.is_active ? "success" : "danger"}
                    >
                      {display(_ctx.selectedUser.is_active ? "Yes" : "No")}
                    </ElTag>
                  </ElDescriptionsItem>
                  <ElDescriptionsItem data-r28cf7d42={""} label={"Created"}>
                    {display(_ctx.formatDate(_ctx.selectedUser.created_at))}
                  </ElDescriptionsItem>
                </ElDescriptions>
                <ElDivider data-r28cf7d42={""}></ElDivider>
                <h3
                  data-r28cf7d42={""}
                  className={classes("text-lg font-bold mb-3")}
                >
                  {"Storage Quotas"}
                </h3>
                <ElDescriptions data-r28cf7d42={""} column={2} border={true}>
                  <ElDescriptionsItem
                    data-r28cf7d42={""}
                    label={"Private Quota"}
                  >
                    {display(
                      _ctx.formatBytes(_ctx.selectedUser.private_quota_bytes),
                    )}
                  </ElDescriptionsItem>
                  <ElDescriptionsItem
                    data-r28cf7d42={""}
                    label={"Private Used"}
                  >
                    {display(
                      _ctx.formatBytes(_ctx.selectedUser.private_used_bytes),
                    )}
                  </ElDescriptionsItem>
                  <ElDescriptionsItem
                    data-r28cf7d42={""}
                    label={"Public Quota"}
                  >
                    {display(
                      _ctx.formatBytes(_ctx.selectedUser.public_quota_bytes),
                    )}
                  </ElDescriptionsItem>
                  <ElDescriptionsItem data-r28cf7d42={""} label={"Public Used"}>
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
            title={"Edit Storage Quota"}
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
                    {"Cancel"}
                  </ElButton>
                  <ElButton
                    data-r28cf7d42={""}
                    type={"primary"}
                    onClick={_ctx.saveQuota}
                    loading={_ctx.loading}
                  >
                    {" Save "}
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
              <ElFormItem data-r28cf7d42={""} label={"Username"}>
                <span data-r28cf7d42={""}>
                  {display(_ctx.quotaForm.username)}
                </span>
              </ElFormItem>
              <ElDivider data-r28cf7d42={""} contentPosition={"left"}>
                {"Public Quota"}
              </ElDivider>
              <ElFormItem data-r28cf7d42={""} label={"Public Quota"}>
                <ElInput
                  data-r28cf7d42={""}
                  modelValue={_ctx.quotaInputPublic ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.quotaInputPublic = $event;
                  }}
                  onBlur={(_$event) => {
                    _ctx.updateQuotaFromInput("public");
                  }}
                  placeholder={"e.g., 10G, 500MB, unlimited"}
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
                  className={classes("text-xs text-gray-500 mt-1")}
                >
                  {
                    ' Enter: 100G, 5TB, 500MB, or "unlimited" (decimal: 1GB = 1,000,000,000 bytes) '
                  }
                </div>
              </ElFormItem>
              <ElFormItem data-r28cf7d42={""} label={"Quick Presets"}>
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
                    {"Unlimited"}
                  </ElButton>
                </div>
              </ElFormItem>
              <ElDivider data-r28cf7d42={""} contentPosition={"left"}>
                {"Private Quota"}
              </ElDivider>
              <ElFormItem data-r28cf7d42={""} label={"Private Quota"}>
                <ElInput
                  data-r28cf7d42={""}
                  modelValue={_ctx.quotaInputPrivate ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.quotaInputPrivate = $event;
                  }}
                  onBlur={(_$event) => {
                    _ctx.updateQuotaFromInput("private");
                  }}
                  placeholder={"e.g., 10G, 500MB, unlimited"}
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
                  className={classes("text-xs text-gray-500 mt-1")}
                >
                  {' Enter: 100G, 5TB, 500MB, or "unlimited" '}
                </div>
              </ElFormItem>
              <ElFormItem data-r28cf7d42={""} label={"Quick Presets"}>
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
                    {"Unlimited"}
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

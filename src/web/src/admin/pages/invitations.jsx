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
  ElRadioGroup,
  ElRadioButton,
  ElTable,
  ElTableColumn,
  ElTag,
  ElEmpty,
  ElDialog,
  ElForm,
  ElFormItem,
  ElSelect,
  ElOption,
  ElDivider,
  ElInput,
} = UI;
import AdminLayout from "@admin/components/AdminLayout.jsx";
import { useAdminStore } from "@admin/stores/admin";
import {
  createRegisterInvitation,
  listInvitations,
  deleteInvitation,
} from "@admin/utils/api";
import { ElMessage, ElMessageBox } from "@shared/ui";
import { copyToClipboard } from "@admin/utils/clipboard";
import dayjs from "dayjs";
import "./invitations.css";
export default view(function Page_invitations({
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
  const dialogVisible = cell(false);
  const generatedLink = cell("");
  const invitations = cell([]);
  const loading = cell(false);

  // Filter
  const filterAction = cell("all");

  // Create invitation form
  const createForm = cell({
    org_id: null,
    role: "member",
    max_usage: 10,
    expires_days: 7,
  });
  function checkAuth() {
    if (!adminStore.token) {
      router.push("/login");
      return false;
    }
    return true;
  }
  async function handleCreateInvitation() {
    if (!checkAuth()) return;
    try {
      const payload = {
        org_id: createForm.value.org_id || null,
        role: createForm.value.role,
        max_usage: createForm.value.max_usage,
        expires_days: createForm.value.expires_days,
      };
      const response = await createRegisterInvitation(
        adminStore.token,
        payload,
      );
      generatedLink.value = response.invitation_link;
      ElMessage.success("Registration invitation created successfully");
    } catch (error) {
      console.error("Failed to create invitation:", error);
      ElMessage.error(
        error.response?.data?.detail?.error || "Failed to create invitation",
      );
    }
  }
  async function handleCopyLink() {
    const success = await copyToClipboard(generatedLink.value);
    if (success) {
      ElMessage.success("Invitation link copied to clipboard");
    } else {
      ElMessage.error("Failed to copy link");
    }
  }
  function resetForm() {
    createForm.value = {
      org_id: null,
      role: "member",
      max_usage: 10,
      expires_days: 7,
    };
    generatedLink.value = "";
  }
  function closeDialog() {
    dialogVisible.value = false;
    resetForm();
    loadInvitations();
  }
  async function loadInvitations() {
    if (!checkAuth()) return;
    loading.value = true;
    try {
      const actionFilter =
        filterAction.value === "all" ? null : filterAction.value;
      const response = await listInvitations(adminStore.token, {
        action: actionFilter,
        limit: 100,
      });
      invitations.value = response.invitations;
    } catch (error) {
      console.error("Failed to load invitations:", error);
      ElMessage.error("Failed to load invitations");
    } finally {
      loading.value = false;
    }
  }
  async function handleDeleteInvitation(invitation) {
    try {
      await ElMessageBox.confirm(
        `Delete this ${invitation.action === "register_account" ? "注册邀请" : "组织："} invitation?

Usage: ${invitation.usage_count} / ${invitation.max_usage === -1 ? "不限" : invitation.max_usage || 1}
${invitation.email ? `Email: ${invitation.email}` : "通用链接"}

This action cannot be undone.`,
        "确认删除",
        {
          confirmButtonText: "删除",
          cancelButtonText: "取消",
          type: "warning",
        },
      );
      await deleteInvitation(adminStore.token, invitation.token);
      ElMessage.success("Invitation deleted successfully");
      loadInvitations();
    } catch (error) {
      if (error !== "cancel" && error !== "close") {
        console.error("Failed to delete invitation:", error);
        ElMessage.error("Failed to delete invitation");
      }
    }
  }
  async function handleCopyInvitationLink(token, action) {
    const baseUrl = window.location.origin;
    let link;
    if (action === "register_account") {
      link = `${baseUrl}/register?invitation=${token}`;
    } else {
      link = `${baseUrl}/invite/${token}`;
    }
    const success = await copyToClipboard(link);
    if (success) {
      ElMessage.success("Invitation link copied to clipboard");
    } else {
      ElMessage.error("Failed to copy link");
    }
  }
  function formatDate(dateStr) {
    return dayjs(dateStr).format("YYYY-MM-DD HH:mm");
  }
  function getActionLabel(action) {
    switch (action) {
      case "register_account":
        return "Register Account";
      case "join_org":
        return "Join Organization";
      default:
        return action;
    }
  }
  function getStatusType(invitation) {
    if (!invitation.is_available) return "danger";
    if (invitation.usage_count > 0) return "success";
    return "info";
  }
  function getStatusLabel(invitation) {
    if (!invitation.is_available) {
      return invitation.error_message || "Unavailable";
    }
    if (invitation.usage_count === 0) {
      return "Pending";
    }
    return `Used ${invitation.usage_count}x`;
  }
  const filteredInvitations = derived(() => {
    if (!invitations.value) return [];
    if (filterAction.value === "all") return invitations.value;
    return invitations.value.filter((inv) => inv.action === filterAction.value);
  });
  __life.onMount(() => {
    checkAuth();
    loadInvitations();
  });
  const _ctx = bindings(
    {
      get router() {
        return router;
      },
      get adminStore() {
        return adminStore;
      },
      get dialogVisible() {
        return dialogVisible;
      },
      get generatedLink() {
        return generatedLink;
      },
      get invitations() {
        return invitations;
      },
      get loading() {
        return loading;
      },
      get filterAction() {
        return filterAction;
      },
      get createForm() {
        return createForm;
      },
      get checkAuth() {
        return checkAuth;
      },
      get handleCreateInvitation() {
        return handleCreateInvitation;
      },
      get handleCopyLink() {
        return handleCopyLink;
      },
      get resetForm() {
        return resetForm;
      },
      get closeDialog() {
        return closeDialog;
      },
      get loadInvitations() {
        return loadInvitations;
      },
      get handleDeleteInvitation() {
        return handleDeleteInvitation;
      },
      get handleCopyInvitationLink() {
        return handleCopyInvitationLink;
      },
      get formatDate() {
        return formatDate;
      },
      get getActionLabel() {
        return getActionLabel;
      },
      get getStatusType() {
        return getStatusType;
      },
      get getStatusLabel() {
        return getStatusLabel;
      },
      get filteredInvitations() {
        return filteredInvitations;
      },
      get AdminLayout() {
        return AdminLayout;
      },
      get useAdminStore() {
        return useAdminStore;
      },
      get createRegisterInvitation() {
        return createRegisterInvitation;
      },
      get listInvitations() {
        return listInvitations;
      },
      get deleteInvitation() {
        return deleteInvitation;
      },
      get ElMessage() {
        return ElMessage;
      },
      get ElMessageBox() {
        return ElMessageBox;
      },
      get copyToClipboard() {
        return copyToClipboard;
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
      <AdminLayout data-r15f3ecf1={""}>
        <div data-r15f3ecf1={""} className={classes("page-container")}>
          <div data-r15f3ecf1={""} className="admin-page-heading">
            <div className="admin-title">
              <h1>邀请</h1>
              <p className="admin-page-description">创建并管理注册邀请。</p>
            </div>
            <ElButton
              data-r15f3ecf1={""}
              type={"primary"}
              onClick={(_$event) => {
                _ctx.dialogVisible = true;
              }}
              icon={"Plus"}
            >
              {" 生成邀请 "}
            </ElButton>
          </div>
          <ElCard data-r15f3ecf1={""} className={classes("mb-4")}>
            <div
              data-r15f3ecf1={""}
              className={classes("flex items-center gap-4")}
            >
              <span data-r15f3ecf1={""} className={classes("font-semibold")}>
                {"按类型筛选："}
              </span>
              <ElRadioGroup
                data-r15f3ecf1={""}
                modelValue={_ctx.filterAction ?? undefined}
                onUpdateModelValue={($event) => {
                  _ctx.filterAction = $event;
                }}
                onChange={_ctx.loadInvitations}
              >
                <ElRadioButton data-r15f3ecf1={""} label={"all"}>
                  {"全部邀请"}
                </ElRadioButton>
                <ElRadioButton data-r15f3ecf1={""} label={"register_account"}>
                  {"注册邀请"}
                </ElRadioButton>
                <ElRadioButton data-r15f3ecf1={""} label={"join_org"}>
                  {"组织："}
                </ElRadioButton>
              </ElRadioGroup>
            </div>
          </ElCard>
          <ElCard
            data-r15f3ecf1={""}
            className={classes("mb-6")}
            slots={{
              header: (__slot) => (
                <>
                  <div
                    data-r15f3ecf1={""}
                    className={classes("flex items-center justify-between")}
                  >
                    <span
                      data-r15f3ecf1={""}
                      className={classes("font-semibold")}
                    >
                      {"全部邀请"}
                    </span>
                    <ElButton
                      data-r15f3ecf1={""}
                      size={"small"}
                      onClick={_ctx.loadInvitations}
                      icon={"Refresh"}
                      loading={_ctx.loading}
                    >
                      {" 刷新 "}
                    </ElButton>
                  </div>
                </>
              ),
            }}
          >
            <ElTable
              data-r15f3ecf1={""}
              data={_ctx.filteredInvitations}
              loading={_ctx.loading}
              stripe={true}
              style={styleObject("width: 100%")}
            >
              <ElTableColumn
                data-r15f3ecf1={""}
                prop={"action"}
                label={"类型"}
                width={"150"}
                slots={{
                  default: ({ row }) => (
                    <>
                      <ElTag
                        data-r15f3ecf1={""}
                        type={
                          row.action === "register_account"
                            ? "success"
                            : "primary"
                        }
                        size={"small"}
                      >
                        {display(_ctx.getActionLabel(row.action))}
                      </ElTag>
                    </>
                  ),
                }}
              ></ElTableColumn>
              <ElTableColumn
                data-r15f3ecf1={""}
                label={"详情"}
                minWidth={"200"}
                slots={{
                  default: ({ row }) => (
                    <>
                      <div data-r15f3ecf1={""} className={classes("text-sm")}>
                        {row.email ? (
                          <div
                            data-r15f3ecf1={""}
                            className={classes("font-medium")}
                          >
                            {display(row.email)}
                          </div>
                        ) : row.org_name ? (
                          <div
                            data-r15f3ecf1={""}
                            className={classes("font-medium")}
                          >
                            {display(row.org_name)}
                            {" ("}
                            {display(row.role)}
                            {") "}
                          </div>
                        ) : (
                          <div
                            data-r15f3ecf1={""}
                            className={classes("text-muted")}
                          >
                            {"通用链接"}
                          </div>
                        )}
                        {row.is_reusable ? (
                          <div
                            data-r15f3ecf1={""}
                            className={classes("text-xs text-muted mt-1")}
                          >
                            <ElTag
                              data-r15f3ecf1={""}
                              size={"small"}
                              type={"success"}
                            >
                              {"可重复使用"}
                            </ElTag>
                            {" 用量 "}
                            {display(row.usage_count)}
                            {" / "}
                            {display(
                              row.max_usage === -1 ? "∞" : row.max_usage || 1,
                            )}
                          </div>
                        ) : null}
                      </div>
                    </>
                  ),
                }}
              ></ElTableColumn>
              <ElTableColumn
                data-r15f3ecf1={""}
                prop={"creator_username"}
                label={"创建者"}
                width={"120"}
              ></ElTableColumn>
              <ElTableColumn
                data-r15f3ecf1={""}
                prop={"created_at"}
                label={"创建时间"}
                width={"160"}
                slots={{
                  default: ({ row }) => (
                    <>{display(_ctx.formatDate(row.created_at))}</>
                  ),
                }}
              ></ElTableColumn>
              <ElTableColumn
                data-r15f3ecf1={""}
                prop={"expires_at"}
                label={"到期时间"}
                width={"160"}
                slots={{
                  default: ({ row }) => (
                    <>{display(_ctx.formatDate(row.expires_at))}</>
                  ),
                }}
              ></ElTableColumn>
              <ElTableColumn
                data-r15f3ecf1={""}
                label={"状态"}
                width={"150"}
                slots={{
                  default: ({ row }) => (
                    <>
                      <ElTag
                        data-r15f3ecf1={""}
                        type={_ctx.getStatusType(row)}
                        size={"small"}
                      >
                        {display(_ctx.getStatusLabel(row))}
                      </ElTag>
                    </>
                  ),
                }}
              ></ElTableColumn>
              <ElTableColumn
                data-r15f3ecf1={""}
                label={"操作"}
                width={"200"}
                fixed={"right"}
                slots={{
                  default: ({ row }) => (
                    <>
                      <ElButton
                        data-r15f3ecf1={""}
                        size={"small"}
                        onClick={(_$event) => {
                          _ctx.handleCopyInvitationLink(row.token, row.action);
                        }}
                        icon={"CopyDocument"}
                      >
                        {" 复制链接 "}
                      </ElButton>
                      <ElButton
                        data-r15f3ecf1={""}
                        size={"small"}
                        type={"danger"}
                        onClick={(_$event) => {
                          _ctx.handleDeleteInvitation(row);
                        }}
                        icon={"Delete"}
                      >
                        {" 删除 "}
                      </ElButton>
                    </>
                  ),
                }}
              ></ElTableColumn>
            </ElTable>
            {!_ctx.loading && _ctx.filteredInvitations.length === 0 ? (
              <ElEmpty data-r15f3ecf1={""} description={"暂无邀请"}></ElEmpty>
            ) : null}
          </ElCard>
          <ElCard
            data-r15f3ecf1={""}
            className={classes("mb-6")}
            slots={{
              header: (__slot) => (
                <>
                  <div
                    data-r15f3ecf1={""}
                    className={classes("flex items-center gap-2")}
                  >
                    <div
                      data-r15f3ecf1={""}
                      className={classes("i-carbon-information text-xl")}
                    ></div>
                    <span
                      data-r15f3ecf1={""}
                      className={classes("font-semibold")}
                    >
                      {"About Registration Invitations"}
                    </span>
                  </div>
                </>
              ),
            }}
          >
            <div data-r15f3ecf1={""} className={classes("space-y-3 text-sm")}>
              <p data-r15f3ecf1={""}>
                {
                  " Registration invitations allow users to create accounts on this KohakuHub instance. You can optionally add them to an organization automatically upon registration. "
                }
              </p>
              <div
                data-r15f3ecf1={""}
                className={classes(
                  "bg-page dark:bg-page p-3 rounded border border-emphasis dark:border-emphasis",
                )}
              >
                <div
                  data-r15f3ecf1={""}
                  className={classes(
                    "font-semibold text-accent dark:text-accent mb-1",
                  )}
                >
                  {" Invitation-Only Mode "}
                </div>
                <div
                  data-r15f3ecf1={""}
                  className={classes("text-accent dark:text-accent")}
                >
                  {" Set "}
                  <code
                    data-r15f3ecf1={""}
                    className={classes(
                      "px-1 py-0.5 bg-subtle dark:bg-page rounded",
                    )}
                  >
                    {"KOHAKU_HUB_INVITATION_ONLY=true"}
                  </code>
                  {" to disable public registration and require invitations. "}
                </div>
              </div>
              <div data-r15f3ecf1={""} className={classes("pt-2")}>
                <div
                  data-r15f3ecf1={""}
                  className={classes("font-semibold mb-2")}
                >
                  {"Invitation Types:"}
                </div>
                <ul
                  data-r15f3ecf1={""}
                  className={classes(
                    "list-disc list-inside space-y-1 text-ink dark:text-muted",
                  )}
                >
                  <li data-r15f3ecf1={""}>
                    <strong data-r15f3ecf1={""}>{"One-time:"}</strong>
                    {" Can be used once (max_usage not set) "}
                  </li>
                  <li data-r15f3ecf1={""}>
                    <strong data-r15f3ecf1={""}>{"Limited:"}</strong>
                    {" Can be used N times (max_usage = 1-100) "}
                  </li>
                  <li data-r15f3ecf1={""}>
                    <strong data-r15f3ecf1={""}>{"不限"}</strong>
                    {" Can be used infinitely (max_usage = -1) "}
                  </li>
                </ul>
              </div>
            </div>
          </ElCard>
          <ElDialog
            data-r15f3ecf1={""}
            modelValue={_ctx.dialogVisible ?? undefined}
            onUpdateModelValue={($event) => {
              _ctx.dialogVisible = $event;
            }}
            title={"Generate Registration Invitation"}
            width={"600px"}
            onClose={_ctx.resetForm}
            slots={{
              footer: (__slot) => (
                <>
                  <ElButton data-r15f3ecf1={""} onClick={_ctx.closeDialog}>
                    {display(_ctx.generatedLink ? "Done" : "取消")}
                  </ElButton>
                  {!_ctx.generatedLink ? (
                    <ElButton
                      data-r15f3ecf1={""}
                      type={"primary"}
                      onClick={_ctx.handleCreateInvitation}
                    >
                      {" 生成邀请 "}
                    </ElButton>
                  ) : null}
                </>
              ),
            }}
          >
            <ElForm
              data-r15f3ecf1={""}
              model={_ctx.createForm}
              labelWidth={"180px"}
            >
              <ElFormItem data-r15f3ecf1={""} label={"最多使用次数"}>
                <ElSelect
                  data-r15f3ecf1={""}
                  modelValue={_ctx.createForm.max_usage ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.createForm.max_usage = $event;
                  }}
                  style={styleObject("width: 100%")}
                >
                  <ElOption
                    data-r15f3ecf1={""}
                    label={"One-time use"}
                    value={null}
                  ></ElOption>
                  <ElOption
                    data-r15f3ecf1={""}
                    label={"1 use"}
                    value={1}
                  ></ElOption>
                  <ElOption
                    data-r15f3ecf1={""}
                    label={"5 uses"}
                    value={5}
                  ></ElOption>
                  <ElOption
                    data-r15f3ecf1={""}
                    label={"10 uses"}
                    value={10}
                  ></ElOption>
                  <ElOption
                    data-r15f3ecf1={""}
                    label={"25 uses"}
                    value={25}
                  ></ElOption>
                  <ElOption
                    data-r15f3ecf1={""}
                    label={"50 uses"}
                    value={50}
                  ></ElOption>
                  <ElOption
                    data-r15f3ecf1={""}
                    label={"100 uses"}
                    value={100}
                  ></ElOption>
                  <ElOption
                    data-r15f3ecf1={""}
                    label={"不限"}
                    value={-1}
                  ></ElOption>
                </ElSelect>
                <div
                  data-r15f3ecf1={""}
                  className={classes("text-xs text-muted mt-1")}
                >
                  {" How many times this invitation can be used "}
                </div>
              </ElFormItem>
              <ElFormItem data-r15f3ecf1={""} label={"有效期"}>
                <ElSelect
                  data-r15f3ecf1={""}
                  modelValue={_ctx.createForm.expires_days ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.createForm.expires_days = $event;
                  }}
                  style={styleObject("width: 100%")}
                >
                  <ElOption
                    data-r15f3ecf1={""}
                    label={"1 day"}
                    value={1}
                  ></ElOption>
                  <ElOption
                    data-r15f3ecf1={""}
                    label={"3 days"}
                    value={3}
                  ></ElOption>
                  <ElOption
                    data-r15f3ecf1={""}
                    label={"7 days"}
                    value={7}
                  ></ElOption>
                  <ElOption
                    data-r15f3ecf1={""}
                    label={"14 days"}
                    value={14}
                  ></ElOption>
                  <ElOption
                    data-r15f3ecf1={""}
                    label={"30 days"}
                    value={30}
                  ></ElOption>
                  <ElOption
                    data-r15f3ecf1={""}
                    label={"90 days"}
                    value={90}
                  ></ElOption>
                  <ElOption
                    data-r15f3ecf1={""}
                    label={"365 days"}
                    value={365}
                  ></ElOption>
                </ElSelect>
                <div
                  data-r15f3ecf1={""}
                  className={classes("text-xs text-muted mt-1")}
                >
                  {" Days until invitation expires "}
                </div>
              </ElFormItem>
              <ElDivider data-r15f3ecf1={""}></ElDivider>
              <ElFormItem data-r15f3ecf1={""} label={"自动加入组织"}>
                <ElInput
                  data-r15f3ecf1={""}
                  modelValue={_ctx.createForm.org_id ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.createForm.org_id = Number($event);
                  }}
                  type={"number"}
                  placeholder={"Leave empty for no auto-join"}
                ></ElInput>
                <div
                  data-r15f3ecf1={""}
                  className={classes("text-xs text-muted mt-1")}
                >
                  {" Optional: Organization ID to join after registration "}
                </div>
              </ElFormItem>
              {_ctx.createForm.org_id ? (
                <ElFormItem data-r15f3ecf1={""} label={"组织角色"}>
                  <ElSelect
                    data-r15f3ecf1={""}
                    modelValue={_ctx.createForm.role ?? undefined}
                    onUpdateModelValue={($event) => {
                      _ctx.createForm.role = $event;
                    }}
                    style={styleObject("width: 100%")}
                  >
                    <ElOption
                      data-r15f3ecf1={""}
                      label={"访客（只读）"}
                      value={"visitor"}
                    ></ElOption>
                    <ElOption
                      data-r15f3ecf1={""}
                      label={"成员"}
                      value={"member"}
                    ></ElOption>
                    <ElOption
                      data-r15f3ecf1={""}
                      label={"管理员"}
                      value={"admin"}
                    ></ElOption>
                  </ElSelect>
                  <div
                    data-r15f3ecf1={""}
                    className={classes("text-xs text-muted mt-1")}
                  >
                    {" Role assigned when user joins organization "}
                  </div>
                </ElFormItem>
              ) : null}
              {_ctx.generatedLink ? (
                <ElFormItem data-r15f3ecf1={""} label={"邀请链接"}>
                  <ElInput
                    data-r15f3ecf1={""}
                    value={_ctx.generatedLink}
                    readonly={true}
                    className={classes("font-mono text-sm")}
                    slots={{
                      append: (__slot) => (
                        <>
                          <ElButton
                            data-r15f3ecf1={""}
                            onClick={_ctx.handleCopyLink}
                          >
                            <div
                              data-r15f3ecf1={""}
                              className={classes("i-carbon-copy")}
                            ></div>
                          </ElButton>
                        </>
                      ),
                    }}
                  ></ElInput>
                  <div
                    data-r15f3ecf1={""}
                    className={classes("text-xs text-accent mt-1")}
                  >
                    {" ✓ Invitation created! Share this link with users. "}
                  </div>
                </ElFormItem>
              ) : null}
            </ElForm>
          </ElDialog>
        </div>
      </AdminLayout>
    </>
  );
});

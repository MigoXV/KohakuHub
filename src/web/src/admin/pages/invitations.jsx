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
  ElTable,
  ElTableColumn,
  ElTag,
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
      ElMessage.success("注册邀请已创建");
    } catch (error) {
      console.error("创建邀请失败:", error);
      ElMessage.error(error.response?.data?.detail?.error || "创建邀请失败");
    }
  }
  async function handleCopyLink() {
    const success = await copyToClipboard(generatedLink.value);
    if (success) {
      ElMessage.success("已复制邀请链接");
    } else {
      ElMessage.error("复制链接失败");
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
      console.error("加载邀请失败:", error);
      ElMessage.error("加载邀请失败");
    } finally {
      loading.value = false;
    }
  }
  async function handleDeleteInvitation(invitation) {
    try {
      await ElMessageBox.confirm(
        `确定删除此${getActionLabel(invitation.action)}？

已使用 ${invitation.usage_count} / ${invitation.max_usage === -1 ? "不限" : invitation.max_usage || 1}
${invitation.email ? `邮箱 ${invitation.email}` : "通用链接"}

此操作无法撤销。`,
        "确认删除",
        {
          confirmButtonText: "删除",
          cancelButtonText: "取消",
          type: "warning",
        },
      );
      await deleteInvitation(adminStore.token, invitation.token);
      ElMessage.success("邀请已删除");
      loadInvitations();
    } catch (error) {
      if (error !== "cancel" && error !== "close") {
        console.error("删除邀请失败:", error);
        ElMessage.error("删除邀请失败");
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
      ElMessage.success("已复制邀请链接");
    } else {
      ElMessage.error("复制链接失败");
    }
  }
  function formatDate(dateStr) {
    return dayjs(dateStr).format("YYYY-MM-DD HH:mm");
  }
  function getActionLabel(action) {
    switch (action) {
      case "register_account":
        return "注册邀请";
      case "join_org":
        return "组织邀请";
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
      return invitation.error_message || "不可用";
    }
    if (invitation.usage_count === 0) {
      return "待使用";
    }
    return `已使用 ${invitation.usage_count} 次`;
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
    <AdminLayout>
      <div className="page-container invitation-page">
        <div className="admin-page-heading">
          <div>
            <h1>邀请</h1>
            <p className="admin-page-description">管理注册邀请与组织邀请。</p>
          </div>
          <ElButton
            type="primary"
            onClick={() => {
              _ctx.dialogVisible = true;
            }}
          >
            生成邀请
          </ElButton>
        </div>
        <div className="invitation-toolbar">
          <ElSelect
            aria-label="邀请类型"
            modelValue={_ctx.filterAction}
            onUpdateModelValue={(value) => {
              _ctx.filterAction = value;
            }}
            onChange={_ctx.loadInvitations}
          >
            <ElOption value="all" label="全部邀请类型" />
            <ElOption value="register_account" label="注册邀请" />
            <ElOption value="join_org" label="组织邀请" />
          </ElSelect>
          <ElButton onClick={_ctx.loadInvitations} loading={_ctx.loading}>
            刷新
          </ElButton>
        </div>
        <ElTable
          className="admin-invitations-table admin-records"
          data={_ctx.filteredInvitations}
          loading={_ctx.loading}
        >
          <ElTableColumn
            label="邀请"
            minWidth={360}
            slots={{
              default: ({ row }) => (
                <div className="admin-cell-stack">
                  <strong>{row.email || row.org_name || "通用链接"}</strong>
                  <small>
                    {_ctx.getActionLabel(row.action)} ·{" "}
                    {row.creator_username || "创建者信息不可用"}
                  </small>
                  {row.is_reusable && (
                    <small>
                      已使用 {row.usage_count} /{" "}
                      {row.max_usage === -1 ? "不限" : row.max_usage || 1}
                    </small>
                  )}
                </div>
              ),
            }}
          />
          <ElTableColumn
            label="创建时间"
            width={200}
            slots={{
              default: ({ row }) => (
                <span>{_ctx.formatDate(row.created_at)}</span>
              ),
            }}
          />
          <ElTableColumn
            label="到期时间"
            width={200}
            slots={{
              default: ({ row }) => (
                <span>
                  {row.expires_at
                    ? _ctx.formatDate(row.expires_at)
                    : "永不过期"}
                </span>
              ),
            }}
          />
          <ElTableColumn
            label="状态"
            width={140}
            slots={{
              default: ({ row }) => (
                <ElTag type={_ctx.getStatusType(row)}>
                  {_ctx.getStatusLabel(row)}
                </ElTag>
              ),
            }}
          />
          <ElTableColumn
            label="操作"
            width={240}
            slots={{
              default: ({ row }) => (
                <div className="admin-row-actions">
                  <ElButton
                    text
                    onClick={() =>
                      _ctx.handleCopyInvitationLink(row.token, row.action)
                    }
                  >
                    复制链接
                  </ElButton>
                  <ElButton
                    text
                    onClick={() => _ctx.handleDeleteInvitation(row)}
                  >
                    删除
                  </ElButton>
                </div>
              ),
            }}
          />
        </ElTable>
        <section className="invitation-help">
          <h2>邀请设置</h2>
          <p>注册邀请用于创建账户，组织邀请用于添加团队成员。</p>
          <p>
            仅邀请模式：<code>KOHAKU_HUB_INVITATION_ONLY=true</code>
          </p>
          <p>使用次数限制：1–100，-1 表示不限。</p>
        </section>
        <ElDialog
          data-r15f3ecf1={""}
          modelValue={_ctx.dialogVisible ?? undefined}
          onUpdateModelValue={($event) => {
            _ctx.dialogVisible = $event;
          }}
          title="创建注册邀请"
          className="registration-invite-dialog"
          width="736px"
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
            labelPosition="top"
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
                  label={"单次使用"}
                  value={null}
                ></ElOption>
                <ElOption
                  data-r15f3ecf1={""}
                  label={"1 次"}
                  value={1}
                ></ElOption>
                <ElOption
                  data-r15f3ecf1={""}
                  label={"5 次"}
                  value={5}
                ></ElOption>
                <ElOption
                  data-r15f3ecf1={""}
                  label={"10 次"}
                  value={10}
                ></ElOption>
                <ElOption
                  data-r15f3ecf1={""}
                  label={"25 次"}
                  value={25}
                ></ElOption>
                <ElOption
                  data-r15f3ecf1={""}
                  label={"50 次"}
                  value={50}
                ></ElOption>
                <ElOption
                  data-r15f3ecf1={""}
                  label={"100 次"}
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
                {" 达到次数上限后，链接将失效。 "}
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
                  label={"1 天"}
                  value={1}
                ></ElOption>
                <ElOption
                  data-r15f3ecf1={""}
                  label={"3 天"}
                  value={3}
                ></ElOption>
                <ElOption
                  data-r15f3ecf1={""}
                  label={"7 天"}
                  value={7}
                ></ElOption>
                <ElOption
                  data-r15f3ecf1={""}
                  label={"14 天"}
                  value={14}
                ></ElOption>
                <ElOption
                  data-r15f3ecf1={""}
                  label={"30 天"}
                  value={30}
                ></ElOption>
                <ElOption
                  data-r15f3ecf1={""}
                  label={"90 天"}
                  value={90}
                ></ElOption>
                <ElOption
                  data-r15f3ecf1={""}
                  label={"365 天"}
                  value={365}
                ></ElOption>
              </ElSelect>
              <div
                data-r15f3ecf1={""}
                className={classes("text-xs text-muted mt-1")}
              >
                {" 有效期从邀请创建时开始计算。 "}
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
                placeholder={"留空则不自动加入"}
              ></ElInput>
              <div
                data-r15f3ecf1={""}
                className={classes("text-xs text-muted mt-1")}
              >
                {" 填写组织 ID，注册后自动加入该组织。 "}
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
                  {" 新成员加入时分配的角色 "}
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
                  {" 邀请已创建，可以分享此链接。 "}
                </div>
              </ElFormItem>
            ) : null}
          </ElForm>
        </ElDialog>
      </div>
    </AdminLayout>
  );
});

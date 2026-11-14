import {
  view,
  bindings,
  cell,
  derived,
  classes,
  styleObject,
  display,
  each,
} from "@shared/state";
import { RouterLink } from "@shared/router";
import * as UI from "@shared/ui";
const {
  ElTabs,
  ElTabPane,
  ElForm,
  ElFormItem,
  ElInput,
  ElButton,
  ElSkeleton,
  ElTag,
  ElSelect,
  ElOption,
  ElDialog,
  ElRadioGroup,
  ElRadioButton,
} = UI;
import { orgAPI, invitationAPI, settingsAPI } from "@/utils/api";
import { copyToClipboard } from "@/utils/clipboard";
import { ElMessage, ElMessageBox } from "@shared/ui";
import dayjs from "dayjs";
import AvatarUpload from "@/components/profile/AvatarUpload.jsx";
export default view(function Page_settings({
  props: __props,
  lifecycle: __life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  const route = $route;
  const router = $router;
  const orgName = derived(() => route.params.org || route.params.orgname);
  const activeTab = cell(
    route.path.endsWith("/members") ? "members" : "general",
  );
  const saving = cell(false);
  const loadingMembers = cell(false);
  const loadingInvitations = cell(false);
  const inviting = cell(false);
  const showInviteDialog = cell(false);
  const avatarKey = cell(0); // Force re-render avatar

  const originalProfile = cell(null);
  const generalForm = cell({
    description: "",
    bio: "",
    website: "",
    social_media: {
      twitter_x: "",
      threads: "",
      github: "",
      huggingface: "",
    },
  });
  const members = cell([]);
  const invitations = cell([]);
  const inviteForm = cell({
    type: "single",
    // 'single' or 'reusable'
    email: "",
    role: "member",
    max_usage: 10,
    expires_days: 7,
  });
  const generatedLink = cell("");
  const hasGeneralChanges = derived(() => {
    if (!originalProfile.value) return false;
    return (
      JSON.stringify(generalForm.value) !==
      JSON.stringify(originalProfile.value)
    );
  });
  function formatDate(date) {
    return dayjs(date).format("MMM D, YYYY");
  }
  function getRoleType(role) {
    switch (role) {
      case "super-admin":
        return "danger";
      case "admin":
        return "warning";
      case "member":
        return "info";
      case "visitor":
        return "";
      default:
        return "";
    }
  }
  function getInvitationStatus(invite) {
    if (!invite.is_available) {
      if (invite.usage_count >= (invite.max_usage || 1)) {
        return "Maximum usage reached";
      }
      return "Expired or unavailable";
    }
    return "";
  }
  async function loadOrgProfile() {
    try {
      const { data } = await settingsAPI.getOrgProfile(orgName.value);
      const profile = {
        description: data.description || "",
        bio: data.bio || "",
        website: data.website || "",
        social_media: data.social_media || {
          twitter_x: "",
          threads: "",
          github: "",
          huggingface: "",
        },
      };
      generalForm.value = JSON.parse(JSON.stringify(profile));
      originalProfile.value = JSON.parse(JSON.stringify(profile));
    } catch (err) {
      console.error("Failed to load organization profile:", err);
      ElMessage.error("Failed to load organization profile");
    }
  }
  async function saveGeneralSettings() {
    saving.value = true;
    try {
      await orgAPI.updateSettings(orgName.value, {
        description: generalForm.value.description || null,
        bio: generalForm.value.bio || null,
        website: generalForm.value.website || null,
        social_media: generalForm.value.social_media,
      });
      ElMessage.success("Settings saved successfully");
      await loadOrgProfile(); // Reload to sync
    } catch (err) {
      console.error("Failed to save settings:", err);
      ElMessage.error(err.response?.data?.detail || "Failed to save settings");
    } finally {
      saving.value = false;
    }
  }
  async function loadMembers() {
    loadingMembers.value = true;
    try {
      const { data } = await orgAPI.listMembers(orgName.value);
      members.value = data.members || [];
    } catch (err) {
      console.error("Failed to load members:", err);
      ElMessage.error("Failed to load members");
    } finally {
      loadingMembers.value = false;
    }
  }
  async function updateMemberRole(username, newRole) {
    try {
      await orgAPI.updateMemberRole(orgName.value, username, {
        role: newRole,
      });
      ElMessage.success(`Updated ${username}'s role to ${newRole}`);
    } catch (err) {
      console.error("Failed to update role:", err);
      ElMessage.error("Failed to update role");
      // Reload members to revert UI
      await loadMembers();
    }
  }
  async function removeMember(username) {
    try {
      await ElMessageBox.confirm(
        `Remove ${username} from this organization?`,
        "Confirm",
        {
          type: "warning",
        },
      );
      await orgAPI.removeMember(orgName.value, username);
      ElMessage.success(`${username} removed successfully`);
      await loadMembers();
    } catch (err) {
      if (err !== "cancel") {
        console.error("Failed to remove member:", err);
        ElMessage.error("Failed to remove member");
      }
    }
  }
  function closeInviteDialog() {
    showInviteDialog.value = false;
    resetInviteDialog();
  }
  function resetInviteDialog() {
    inviteForm.value = {
      type: "single",
      email: "",
      role: "member",
      max_usage: 10,
      expires_days: 7,
    };
    generatedLink.value = "";
  }
  async function copyGeneratedLink() {
    const success = await copyToClipboard(generatedLink.value);
    if (success) {
      ElMessage.success("Invitation link copied to clipboard");
    } else {
      ElMessage.error("Failed to copy link");
    }
  }
  async function sendInvitation() {
    // Validate based on invitation type
    if (inviteForm.value.type === "single" && !inviteForm.value.email) {
      ElMessage.warning(
        "Please enter an email address for single-use invitation",
      );
      return;
    }
    inviting.value = true;
    try {
      const payload = {
        role: inviteForm.value.role,
      };

      // Add type-specific fields
      if (inviteForm.value.type === "single") {
        payload.email = inviteForm.value.email;
      } else {
        // Reusable invitation
        payload.max_usage = inviteForm.value.max_usage;
        payload.expires_days = inviteForm.value.expires_days;
      }
      const { data } = await invitationAPI.create(orgName.value, payload);
      if (inviteForm.value.type === "reusable") {
        // For reusable links, show in dialog
        generatedLink.value = data.invitation_link;
        ElMessage.success("Invitation link generated successfully");
      } else {
        // For single-use, close dialog and show success
        ElMessage.success("Invitation sent successfully");
        closeInviteDialog();
      }
      await loadInvitations();
    } catch (err) {
      console.error("Failed to send invitation:", err);
      ElMessage.error(
        err.response?.data?.detail || "Failed to send invitation",
      );
    } finally {
      inviting.value = false;
    }
  }
  async function loadInvitations() {
    loadingInvitations.value = true;
    try {
      const { data } = await invitationAPI.list(orgName.value);
      invitations.value = data.invitations || [];
    } catch (err) {
      console.error("Failed to load invitations:", err);
      ElMessage.error("Failed to load invitations");
    } finally {
      loadingInvitations.value = false;
    }
  }
  async function copyInvitationLink(token) {
    const link = `${window.location.origin}/invite/${token}`;
    const success = await copyToClipboard(link);
    if (success) {
      ElMessage.success("Invitation link copied to clipboard");
    } else {
      ElMessage.error("Failed to copy link");
    }
  }
  async function deleteInvitation(token) {
    try {
      await ElMessageBox.confirm("Delete this invitation?", "Confirm", {
        type: "warning",
      });
      await invitationAPI.delete(token);
      ElMessage.success("Invitation deleted");
      await loadInvitations();
    } catch (err) {
      if (err !== "cancel") {
        console.error("Failed to delete invitation:", err);
        ElMessage.error("Failed to delete invitation");
      }
    }
  }

  // Watch tab changes to load data
  __life.observe(activeTab, (newTab) => {
    if (newTab === "members" && members.value.length === 0) {
      loadMembers();
    } else if (newTab === "invitations" && invitations.value.length === 0) {
      loadInvitations();
    }
  });
  __life.onMount(() => {
    loadOrgProfile();
    // Load members by default
    loadMembers();
  });
  const _ctx = bindings(
    {
      get route() {
        return route;
      },
      get router() {
        return router;
      },
      get orgName() {
        return orgName;
      },
      get activeTab() {
        return activeTab;
      },
      get saving() {
        return saving;
      },
      get loadingMembers() {
        return loadingMembers;
      },
      get loadingInvitations() {
        return loadingInvitations;
      },
      get inviting() {
        return inviting;
      },
      get showInviteDialog() {
        return showInviteDialog;
      },
      get avatarKey() {
        return avatarKey;
      },
      get originalProfile() {
        return originalProfile;
      },
      get generalForm() {
        return generalForm;
      },
      get members() {
        return members;
      },
      get invitations() {
        return invitations;
      },
      get inviteForm() {
        return inviteForm;
      },
      get generatedLink() {
        return generatedLink;
      },
      get hasGeneralChanges() {
        return hasGeneralChanges;
      },
      get formatDate() {
        return formatDate;
      },
      get getRoleType() {
        return getRoleType;
      },
      get getInvitationStatus() {
        return getInvitationStatus;
      },
      get loadOrgProfile() {
        return loadOrgProfile;
      },
      get saveGeneralSettings() {
        return saveGeneralSettings;
      },
      get loadMembers() {
        return loadMembers;
      },
      get updateMemberRole() {
        return updateMemberRole;
      },
      get removeMember() {
        return removeMember;
      },
      get closeInviteDialog() {
        return closeInviteDialog;
      },
      get resetInviteDialog() {
        return resetInviteDialog;
      },
      get copyGeneratedLink() {
        return copyGeneratedLink;
      },
      get sendInvitation() {
        return sendInvitation;
      },
      get loadInvitations() {
        return loadInvitations;
      },
      get copyInvitationLink() {
        return copyInvitationLink;
      },
      get deleteInvitation() {
        return deleteInvitation;
      },
      get orgAPI() {
        return orgAPI;
      },
      get invitationAPI() {
        return invitationAPI;
      },
      get settingsAPI() {
        return settingsAPI;
      },
      get copyToClipboard() {
        return copyToClipboard;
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
      get AvatarUpload() {
        return AvatarUpload;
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
      <div
        data-r63093b34={""}
        className={classes("container-main organization-settings")}
      >
        <div data-r63093b34={""} className={classes("mb-6")}>
          <RouterLink
            data-r63093b34={""}
            to={`/organizations/${_ctx.orgName}`}
            className={classes("text-accent hover:underline")}
          >
            {"返回组织："}
            {display(_ctx.orgName)}
          </RouterLink>
        </div>
        <h1 data-r63093b34={""} className={classes("text-3xl font-bold mb-6")}>
          {"组织设置"}
        </h1>
        <ElTabs
          data-r63093b34={""}
          modelValue={_ctx.activeTab ?? undefined}
          onUpdateModelValue={($event) => {
            _ctx.activeTab = $event;
          }}
        >
          <ElTabPane label="常规" name="general">
            <div className="organization-settings-grid">
              <ElForm labelPosition="top" className="organization-profile-form">
                <h2>组织资料</h2>
                <ElFormItem label="组织名称">
                  <ElInput modelValue={_ctx.orgName} readonly />
                  <p className="field-help">组织名称不可更改。</p>
                </ElFormItem>
                <ElFormItem label="说明">
                  <ElInput
                    modelValue={_ctx.generalForm.description}
                    onUpdateModelValue={(value) => {
                      _ctx.generalForm.description = value;
                    }}
                    maxlength={500}
                    placeholder="组织的简短说明"
                  />
                  <p className="field-help">
                    {_ctx.generalForm.description?.length || 0} / 500
                  </p>
                </ElFormItem>
                <ElFormItem label="简介">
                  <ElInput
                    type="textarea"
                    rows={3}
                    modelValue={_ctx.generalForm.bio}
                    onUpdateModelValue={(value) => {
                      _ctx.generalForm.bio = value;
                    }}
                    maxlength={500}
                    placeholder="介绍你的组织"
                  />
                  <p className="field-help">
                    {_ctx.generalForm.bio?.length || 0} / 500
                  </p>
                </ElFormItem>
                <ElFormItem label="网站">
                  <ElInput
                    modelValue={_ctx.generalForm.website}
                    onUpdateModelValue={(value) => {
                      _ctx.generalForm.website = value;
                    }}
                    placeholder="https://example.com"
                  />
                </ElFormItem>
                <div className="organization-social-fields">
                  {[
                    ["twitter_x", "Twitter / X"],
                    ["threads", "Threads"],
                    ["huggingface", "Hugging Face"],
                  ].map(([key, label]) => (
                    <ElFormItem key={key} label={label}>
                      <ElInput
                        modelValue={_ctx.generalForm.social_media[key]}
                        onUpdateModelValue={(value) => {
                          _ctx.generalForm.social_media[key] = value;
                        }}
                        placeholder={label + " 用户名"}
                      />
                    </ElFormItem>
                  ))}
                </div>
                <ElButton
                  type="primary"
                  disabled={!_ctx.hasGeneralChanges}
                  loading={_ctx.saving}
                  onClick={_ctx.saveGeneralSettings}
                >
                  保存更改
                </ElButton>
              </ElForm>
              <aside className="organization-avatar">
                <h2>组织头像</h2>
                <AvatarUpload
                  entityType="org"
                  entityName={_ctx.orgName}
                  uploadFunction={_ctx.settingsAPI.uploadOrgAvatar}
                  deleteFunction={_ctx.settingsAPI.deleteOrgAvatar}
                  onUploaded={() => {
                    _ctx.avatarKey++;
                  }}
                  onDeleted={() => {
                    _ctx.avatarKey++;
                  }}
                />
                <ElForm labelPosition="top">
                  <ElFormItem label="GitHub">
                    <ElInput
                      modelValue={_ctx.generalForm.social_media.github}
                      onUpdateModelValue={(value) => {
                        _ctx.generalForm.social_media.github = value;
                      }}
                      placeholder="GitHub 用户名"
                    />
                  </ElFormItem>
                </ElForm>
              </aside>
            </div>
          </ElTabPane>
          <ElTabPane label="成员" name="members">
            <section className="organization-member-section">
              <div className="profile-section-heading">
                <div>
                  <h2>组织成员</h2>
                  <p>{_ctx.members.length} 位成员</p>
                </div>
                <ElButton
                  type="primary"
                  onClick={() => {
                    _ctx.showInviteDialog = true;
                  }}
                >
                  邀请成员
                </ElButton>
              </div>
              {_ctx.loadingMembers ? (
                <ElSkeleton rows={3} animated />
              ) : (
                <div className="organization-member-table-wrap">
                  <table className="organization-member-table">
                    <thead>
                      <tr>
                        <th>成员</th>
                        <th>角色</th>
                        <th>操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {_ctx.members.map((member) => (
                        <tr key={member.user}>
                          <td>
                            <RouterLink to={"/" + member.user}>
                              {member.user}
                            </RouterLink>
                          </td>
                          <td>
                            <ElSelect
                              aria-label={member.user + " 的角色"}
                              size="small"
                              modelValue={member.role}
                              disabled={member.role === "super-admin"}
                              onUpdateModelValue={(value) => {
                                member.role = value;
                              }}
                              onChange={() =>
                                _ctx.updateMemberRole(member.user, member.role)
                              }
                            >
                              {[
                                ["visitor", "访客"],
                                ["member", "成员"],
                                ["admin", "管理员"],
                                ["super-admin", "超级管理员"],
                              ]
                                .filter(
                                  ([value]) =>
                                    value !== "super-admin" ||
                                    member.role === value,
                                )
                                .map(([value, label]) => (
                                  <ElOption
                                    key={value}
                                    value={value}
                                    label={label}
                                  />
                                ))}
                            </ElSelect>
                          </td>
                          <td>
                            <ElButton
                              text
                              size="small"
                              disabled={member.role === "super-admin"}
                              onClick={() => _ctx.removeMember(member.user)}
                            >
                              移除
                            </ElButton>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!_ctx.members.length && (
                    <p className="organization-no-members">暂无成员</p>
                  )}
                </div>
              )}
            </section>
          </ElTabPane>
          <ElTabPane data-r63093b34={""} label={"邀请"} name={"invitations"}>
            <div data-r63093b34={""} className={classes("max-w-4xl")}>
              <div data-r63093b34={""} className={classes("card")}>
                <h2
                  data-r63093b34={""}
                  className={classes("text-xl font-semibold mb-4")}
                >
                  {"待处理邀请"}
                </h2>
                {_ctx.loadingInvitations ? (
                  <div
                    data-r63093b34={""}
                    className={classes("text-center py-8")}
                  >
                    <ElSkeleton
                      data-r63093b34={""}
                      rows={3}
                      animated={true}
                    ></ElSkeleton>
                  </div>
                ) : _ctx.invitations.length > 0 ? (
                  <div data-r63093b34={""} className={classes("space-y-2")}>
                    <>
                      {each(
                        _ctx.invitations,
                        (invite, ___index) => (
                          <div
                            data-r63093b34={""}
                            key={invite.id}
                            className={classes(
                              "flex items-center justify-between p-4 border rounded",
                            )}
                          >
                            <div data-r63093b34={""}>
                              <div
                                data-r63093b34={""}
                                className={classes("flex items-center gap-2")}
                              >
                                <span
                                  data-r63093b34={""}
                                  className={classes("font-medium")}
                                >
                                  {display(invite.email || "General Link")}
                                </span>
                                {invite.is_reusable ? (
                                  <ElTag
                                    data-r63093b34={""}
                                    size={"small"}
                                    type={"success"}
                                  >
                                    {" Reusable "}
                                  </ElTag>
                                ) : null}
                              </div>
                              <div
                                data-r63093b34={""}
                                className={classes(
                                  "text-sm text-muted dark:text-muted",
                                )}
                              >
                                {" 角色： "}
                                {display(invite.role)}
                                {" • Created by "}
                                {display(invite.created_by)}
                              </div>
                              <div
                                data-r63093b34={""}
                                className={classes("text-sm text-muted")}
                              >
                                {" 到期时间： "}
                                {display(_ctx.formatDate(invite.expires_at))}
                              </div>
                              {invite.is_reusable ? (
                                <div
                                  data-r63093b34={""}
                                  className={classes(
                                    "text-sm text-muted dark:text-muted",
                                  )}
                                >
                                  {" 用量 "}
                                  {display(invite.usage_count)}
                                  {" / "}
                                  {display(
                                    invite.max_usage === -1
                                      ? "不限"
                                      : invite.max_usage || "1",
                                  )}
                                </div>
                              ) : null}
                              {!invite.is_available ? (
                                <div
                                  data-r63093b34={""}
                                  className={classes("text-sm text-accent")}
                                >
                                  {display(_ctx.getInvitationStatus(invite))}
                                </div>
                              ) : invite.usage_count > 0 ? (
                                <div
                                  data-r63093b34={""}
                                  className={classes("text-sm text-accent")}
                                >
                                  {" ✓ Used "}
                                  {display(invite.usage_count)}
                                  {" time"}
                                  {display(invite.usage_count !== 1 ? "s" : "")}
                                </div>
                              ) : null}
                            </div>
                            <div
                              data-r63093b34={""}
                              className={classes("flex items-center gap-2")}
                            >
                              <ElButton
                                data-r63093b34={""}
                                size={"small"}
                                onClick={(_$event) => {
                                  _ctx.copyInvitationLink(invite.token);
                                }}
                              >
                                <div
                                  data-r63093b34={""}
                                  className={classes("i-carbon-copy mr-1")}
                                ></div>
                                {" 复制链接 "}
                              </ElButton>
                              {invite.is_available || invite.is_reusable ? (
                                <ElButton
                                  data-r63093b34={""}
                                  type={"danger"}
                                  text={true}
                                  size={"small"}
                                  onClick={(_$event) => {
                                    _ctx.deleteInvitation(invite.token);
                                  }}
                                >
                                  {" 删除 "}
                                </ElButton>
                              ) : null}
                            </div>
                          </div>
                        ),
                        undefined,
                      )}
                    </>
                  </div>
                ) : (
                  <div
                    data-r63093b34={""}
                    className={classes("text-center py-8 text-muted")}
                  >
                    {" No pending invitations "}
                  </div>
                )}
              </div>
            </div>
          </ElTabPane>
        </ElTabs>
        <ElDialog
          data-r63093b34={""}
          modelValue={_ctx.showInviteDialog ?? undefined}
          onUpdateModelValue={($event) => {
            _ctx.showInviteDialog = $event;
          }}
          title={
            _ctx.inviteForm.type === "reusable"
              ? "Generate Invitation Link"
              : "邀请成员"
          }
          width={"550px"}
          onClose={_ctx.resetInviteDialog}
          slots={{
            footer: (__slot) => (
              <>
                <ElButton data-r63093b34={""} onClick={_ctx.closeInviteDialog}>
                  {display(_ctx.generatedLink ? "Done" : "取消")}
                </ElButton>
                {!_ctx.generatedLink ? (
                  <ElButton
                    data-r63093b34={""}
                    type={"primary"}
                    onClick={_ctx.sendInvitation}
                    loading={_ctx.inviting}
                  >
                    {display(
                      _ctx.inviteForm.type === "reusable"
                        ? "Generate Link"
                        : "Send Invitation",
                    )}
                  </ElButton>
                ) : null}
              </>
            ),
          }}
        >
          <ElForm data-r63093b34={""} labelPosition={"top"}>
            <ElFormItem data-r63093b34={""}>
              <ElRadioGroup
                data-r63093b34={""}
                modelValue={_ctx.inviteForm.type ?? undefined}
                onUpdateModelValue={($event) => {
                  _ctx.inviteForm.type = $event;
                }}
                onChange={(_$event) => {
                  _ctx.generatedLink = "";
                }}
              >
                <ElRadioButton data-r63093b34={""} label={"single"}>
                  {" 单次邀请（邮箱） "}
                </ElRadioButton>
                <ElRadioButton data-r63093b34={""} label={"reusable"}>
                  {" 可重复使用的链接 "}
                </ElRadioButton>
              </ElRadioGroup>
            </ElFormItem>
            {_ctx.inviteForm.type === "single" ? (
              <ElFormItem data-r63093b34={""} label={"邮箱地址"}>
                <ElInput
                  data-r63093b34={""}
                  modelValue={_ctx.inviteForm.email ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.inviteForm.email = $event;
                  }}
                  placeholder={"member@example.com"}
                ></ElInput>
              </ElFormItem>
            ) : null}
            <ElFormItem data-r63093b34={""} label={"角色"}>
              <ElSelect
                data-r63093b34={""}
                modelValue={_ctx.inviteForm.role ?? undefined}
                onUpdateModelValue={($event) => {
                  _ctx.inviteForm.role = $event;
                }}
                style={styleObject("width: 100%")}
              >
                <ElOption
                  data-r63093b34={""}
                  label={"Visitor (Read-only)"}
                  value={"visitor"}
                ></ElOption>
                <ElOption
                  data-r63093b34={""}
                  label={"成员"}
                  value={"member"}
                ></ElOption>
                <ElOption
                  data-r63093b34={""}
                  label={"管理员"}
                  value={"admin"}
                ></ElOption>
              </ElSelect>
            </ElFormItem>
            {_ctx.inviteForm.type === "reusable" ? (
              <div data-r63093b34={""}>
                <ElFormItem data-r63093b34={""} label={"最多使用次数"}>
                  <ElSelect
                    data-r63093b34={""}
                    modelValue={_ctx.inviteForm.max_usage ?? undefined}
                    onUpdateModelValue={($event) => {
                      _ctx.inviteForm.max_usage = $event;
                    }}
                    style={styleObject("width: 100%")}
                  >
                    <ElOption
                      data-r63093b34={""}
                      label={"不限"}
                      value={-1}
                    ></ElOption>
                    <ElOption
                      data-r63093b34={""}
                      label={"1 use"}
                      value={1}
                    ></ElOption>
                    <ElOption
                      data-r63093b34={""}
                      label={"5 uses"}
                      value={5}
                    ></ElOption>
                    <ElOption
                      data-r63093b34={""}
                      label={"10 uses"}
                      value={10}
                    ></ElOption>
                    <ElOption
                      data-r63093b34={""}
                      label={"25 uses"}
                      value={25}
                    ></ElOption>
                    <ElOption
                      data-r63093b34={""}
                      label={"50 uses"}
                      value={50}
                    ></ElOption>
                    <ElOption
                      data-r63093b34={""}
                      label={"100 uses"}
                      value={100}
                    ></ElOption>
                  </ElSelect>
                </ElFormItem>
                <ElFormItem data-r63093b34={""} label={"有效期"}>
                  <ElSelect
                    data-r63093b34={""}
                    modelValue={_ctx.inviteForm.expires_days ?? undefined}
                    onUpdateModelValue={($event) => {
                      _ctx.inviteForm.expires_days = $event;
                    }}
                    style={styleObject("width: 100%")}
                  >
                    <ElOption
                      data-r63093b34={""}
                      label={"1 day"}
                      value={1}
                    ></ElOption>
                    <ElOption
                      data-r63093b34={""}
                      label={"3 days"}
                      value={3}
                    ></ElOption>
                    <ElOption
                      data-r63093b34={""}
                      label={"7 days"}
                      value={7}
                    ></ElOption>
                    <ElOption
                      data-r63093b34={""}
                      label={"14 days"}
                      value={14}
                    ></ElOption>
                    <ElOption
                      data-r63093b34={""}
                      label={"30 days"}
                      value={30}
                    ></ElOption>
                    <ElOption
                      data-r63093b34={""}
                      label={"90 days"}
                      value={90}
                    ></ElOption>
                    <ElOption
                      data-r63093b34={""}
                      label={"365 days"}
                      value={365}
                    ></ElOption>
                  </ElSelect>
                </ElFormItem>
                {_ctx.generatedLink ? (
                  <ElFormItem data-r63093b34={""} label={"邀请链接"}>
                    <ElInput
                      data-r63093b34={""}
                      value={_ctx.generatedLink}
                      readonly={true}
                      className={classes("font-mono text-sm")}
                      slots={{
                        append: (__slot) => (
                          <>
                            <ElButton
                              data-r63093b34={""}
                              onClick={_ctx.copyGeneratedLink}
                            >
                              <div
                                data-r63093b34={""}
                                className={classes("i-carbon-copy")}
                              ></div>
                            </ElButton>
                          </>
                        ),
                      }}
                    ></ElInput>
                    <div
                      data-r63093b34={""}
                      className={classes("text-sm text-muted mt-1")}
                    >
                      {" Share this link anywhere. Usage: 0 / "}
                      {display(
                        _ctx.inviteForm.max_usage === -1
                          ? "不限"
                          : _ctx.inviteForm.max_usage,
                      )}
                    </div>
                  </ElFormItem>
                ) : null}
              </div>
            ) : null}
          </ElForm>
        </ElDialog>
      </div>
    </>
  );
});

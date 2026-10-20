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
  const activeTab = cell("general");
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
      const { data } = await settingsAPI.getOrgProfile(route.params.org);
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
      await orgAPI.updateSettings(route.params.org, {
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
      const { data } = await orgAPI.listMembers(route.params.org);
      members.value = data.members;
    } catch (err) {
      console.error("Failed to load members:", err);
      ElMessage.error("Failed to load members");
    } finally {
      loadingMembers.value = false;
    }
  }
  async function updateMemberRole(username, newRole) {
    try {
      await orgAPI.updateMemberRole(route.params.org, username, {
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
      await orgAPI.removeMember(route.params.org, username);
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
      const { data } = await invitationAPI.create(route.params.org, payload);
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
      const { data } = await invitationAPI.list(route.params.org);
      invitations.value = data.invitations;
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
      <div data-r63093b34={""} className={classes("container-main")}>
        <div data-r63093b34={""} className={classes("mb-6")}>
          <RouterLink
            data-r63093b34={""}
            to={`/organizations/${_ctx.$route.params.org}`}
            className={classes("text-blue-600 hover:underline")}
          >
            {" ← Back to "}
            {display(_ctx.$route.params.org)}
          </RouterLink>
        </div>
        <h1 data-r63093b34={""} className={classes("text-3xl font-bold mb-6")}>
          {"Organization Settings"}
        </h1>
        <ElTabs
          data-r63093b34={""}
          modelValue={_ctx.activeTab ?? undefined}
          onUpdateModelValue={($event) => {
            _ctx.activeTab = $event;
          }}
        >
          <ElTabPane data-r63093b34={""} label={"General"} name={"general"}>
            <div data-r63093b34={""} className={classes("max-w-2xl")}>
              <div data-r63093b34={""} className={classes("card mb-4")}>
                <h2
                  data-r63093b34={""}
                  className={classes("text-xl font-semibold mb-4")}
                >
                  {"Organization Avatar"}
                </h2>
                <AvatarUpload
                  data-r63093b34={""}
                  entityType={"org"}
                  entityName={_ctx.$route.params.org}
                  uploadFunction={_ctx.settingsAPI.uploadOrgAvatar}
                  deleteFunction={_ctx.settingsAPI.deleteOrgAvatar}
                  onUploaded={(_$event) => {
                    _ctx.avatarKey++;
                  }}
                  onDeleted={(_$event) => {
                    _ctx.avatarKey++;
                  }}
                ></AvatarUpload>
              </div>
              <div data-r63093b34={""} className={classes("card")}>
                <h2
                  data-r63093b34={""}
                  className={classes("text-xl font-semibold mb-4")}
                >
                  {"Organization Profile"}
                </h2>
                <ElForm data-r63093b34={""} labelPosition={"top"}>
                  <ElFormItem data-r63093b34={""} label={"Organization Name"}>
                    <ElInput
                      data-r63093b34={""}
                      value={_ctx.$route.params.org}
                      disabled={true}
                    ></ElInput>
                    <div
                      data-r63093b34={""}
                      className={classes("text-sm text-gray-500 mt-1")}
                    >
                      {" Organization name cannot be changed "}
                    </div>
                  </ElFormItem>
                  <ElFormItem data-r63093b34={""} label={"Description"}>
                    <ElInput
                      data-r63093b34={""}
                      modelValue={_ctx.generalForm.description ?? undefined}
                      onUpdateModelValue={($event) => {
                        _ctx.generalForm.description = $event;
                      }}
                      type={"textarea"}
                      rows={3}
                      placeholder={"A short description of your organization"}
                      maxlength={"500"}
                      showWordLimit={true}
                    ></ElInput>
                  </ElFormItem>
                  <ElFormItem data-r63093b34={""} label={"Bio"}>
                    <ElInput
                      data-r63093b34={""}
                      modelValue={_ctx.generalForm.bio ?? undefined}
                      onUpdateModelValue={($event) => {
                        _ctx.generalForm.bio = $event;
                      }}
                      type={"textarea"}
                      rows={3}
                      placeholder={"Additional details about your organization"}
                      maxlength={"500"}
                      showWordLimit={true}
                    ></ElInput>
                  </ElFormItem>
                  <ElFormItem data-r63093b34={""} label={"Website"}>
                    <ElInput
                      data-r63093b34={""}
                      modelValue={_ctx.generalForm.website ?? undefined}
                      onUpdateModelValue={($event) => {
                        _ctx.generalForm.website = $event;
                      }}
                      placeholder={"https://example.com"}
                    ></ElInput>
                  </ElFormItem>
                  <ElFormItem data-r63093b34={""} label={"Social Media"}>
                    <div data-r63093b34={""} className={classes("space-y-2")}>
                      <ElInput
                        data-r63093b34={""}
                        modelValue={
                          _ctx.generalForm.social_media.twitter_x ?? undefined
                        }
                        onUpdateModelValue={($event) => {
                          _ctx.generalForm.social_media.twitter_x = $event;
                        }}
                        placeholder={"Twitter/X username"}
                        slots={{
                          prepend: (__slot) => (
                            <>
                              <div
                                data-r63093b34={""}
                                className={classes("i-carbon-logo-x w-4 h-4")}
                              ></div>
                            </>
                          ),
                        }}
                      ></ElInput>
                      <ElInput
                        data-r63093b34={""}
                        modelValue={
                          _ctx.generalForm.social_media.threads ?? undefined
                        }
                        onUpdateModelValue={($event) => {
                          _ctx.generalForm.social_media.threads = $event;
                        }}
                        placeholder={"Threads username"}
                        slots={{
                          prepend: (__slot) => <>{"Threads"}</>,
                        }}
                      ></ElInput>
                      <ElInput
                        data-r63093b34={""}
                        modelValue={
                          _ctx.generalForm.social_media.github ?? undefined
                        }
                        onUpdateModelValue={($event) => {
                          _ctx.generalForm.social_media.github = $event;
                        }}
                        placeholder={"GitHub username"}
                        slots={{
                          prepend: (__slot) => (
                            <>
                              <div
                                data-r63093b34={""}
                                className={classes(
                                  "i-carbon-logo-github w-4 h-4",
                                )}
                              ></div>
                            </>
                          ),
                        }}
                      ></ElInput>
                      <ElInput
                        data-r63093b34={""}
                        modelValue={
                          _ctx.generalForm.social_media.huggingface ?? undefined
                        }
                        onUpdateModelValue={($event) => {
                          _ctx.generalForm.social_media.huggingface = $event;
                        }}
                        placeholder={"HuggingFace username"}
                        slots={{
                          prepend: (__slot) => <>{"🤗"}</>,
                        }}
                      ></ElInput>
                    </div>
                  </ElFormItem>
                  <ElButton
                    data-r63093b34={""}
                    type={"primary"}
                    onClick={_ctx.saveGeneralSettings}
                    disabled={!_ctx.hasGeneralChanges}
                    loading={_ctx.saving}
                  >
                    {" Save Changes "}
                  </ElButton>
                </ElForm>
              </div>
            </div>
          </ElTabPane>
          <ElTabPane data-r63093b34={""} label={"Members"} name={"members"}>
            <div data-r63093b34={""} className={classes("max-w-4xl")}>
              <div data-r63093b34={""} className={classes("card mb-4")}>
                <div
                  data-r63093b34={""}
                  className={classes("flex items-center justify-between mb-4")}
                >
                  <h2
                    data-r63093b34={""}
                    className={classes("text-xl font-semibold")}
                  >
                    {"Organization Members"}
                  </h2>
                  <ElButton
                    data-r63093b34={""}
                    type={"primary"}
                    onClick={(_$event) => {
                      _ctx.showInviteDialog = true;
                    }}
                  >
                    <div
                      data-r63093b34={""}
                      className={classes("i-carbon-add mr-2")}
                    ></div>
                    {" Invite Member "}
                  </ElButton>
                </div>
                {_ctx.loadingMembers ? (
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
                ) : (
                  <div data-r63093b34={""} className={classes("space-y-2")}>
                    <>
                      {each(
                        _ctx.members,
                        (member, ___index) => (
                          <div
                            data-r63093b34={""}
                            key={member.user}
                            className={classes(
                              "flex items-center justify-between p-4 border rounded hover:bg-gray-50 dark:hover:bg-gray-800",
                            )}
                          >
                            <div
                              data-r63093b34={""}
                              className={classes("flex items-center gap-3")}
                            >
                              <div
                                data-r63093b34={""}
                                className={classes(
                                  "i-carbon-user-avatar text-2xl text-gray-500",
                                )}
                              ></div>
                              <div data-r63093b34={""}>
                                <RouterLink
                                  data-r63093b34={""}
                                  to={`/${member.user}`}
                                  className={classes(
                                    "font-medium text-blue-600 dark:text-blue-400 hover:underline",
                                  )}
                                >
                                  {display(member.user)}
                                </RouterLink>
                                <div data-r63093b34={""}>
                                  <ElTag
                                    data-r63093b34={""}
                                    size={"small"}
                                    type={_ctx.getRoleType(member.role)}
                                  >
                                    {display(member.role)}
                                  </ElTag>
                                </div>
                              </div>
                            </div>
                            <div
                              data-r63093b34={""}
                              className={classes("flex items-center gap-2")}
                            >
                              <ElSelect
                                data-r63093b34={""}
                                modelValue={member.role ?? undefined}
                                onUpdateModelValue={($event) => {
                                  member.role = $event;
                                }}
                                size={"small"}
                                onChange={(_$event) => {
                                  _ctx.updateMemberRole(
                                    member.user,
                                    member.role,
                                  );
                                }}
                                disabled={member.role === "super-admin"}
                              >
                                <ElOption
                                  data-r63093b34={""}
                                  label={"Visitor"}
                                  value={"visitor"}
                                ></ElOption>
                                <ElOption
                                  data-r63093b34={""}
                                  label={"Member"}
                                  value={"member"}
                                ></ElOption>
                                <ElOption
                                  data-r63093b34={""}
                                  label={"Admin"}
                                  value={"admin"}
                                ></ElOption>
                                {member.role === "super-admin" ? (
                                  <ElOption
                                    data-r63093b34={""}
                                    label={"Super Admin"}
                                    value={"super-admin"}
                                    disabled={true}
                                  ></ElOption>
                                ) : null}
                              </ElSelect>
                              <ElButton
                                data-r63093b34={""}
                                type={"danger"}
                                text={true}
                                size={"small"}
                                onClick={(_$event) => {
                                  _ctx.removeMember(member.user);
                                }}
                                disabled={member.role === "super-admin"}
                              >
                                {" Remove "}
                              </ElButton>
                            </div>
                          </div>
                        ),
                        undefined,
                      )}
                    </>
                  </div>
                )}
              </div>
            </div>
          </ElTabPane>
          <ElTabPane
            data-r63093b34={""}
            label={"Invitations"}
            name={"invitations"}
          >
            <div data-r63093b34={""} className={classes("max-w-4xl")}>
              <div data-r63093b34={""} className={classes("card")}>
                <h2
                  data-r63093b34={""}
                  className={classes("text-xl font-semibold mb-4")}
                >
                  {"Pending Invitations"}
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
                                  "text-sm text-gray-600 dark:text-gray-400",
                                )}
                              >
                                {" Role: "}
                                {display(invite.role)}
                                {" • Created by "}
                                {display(invite.created_by)}
                              </div>
                              <div
                                data-r63093b34={""}
                                className={classes("text-sm text-gray-500")}
                              >
                                {" Expires: "}
                                {display(_ctx.formatDate(invite.expires_at))}
                              </div>
                              {invite.is_reusable ? (
                                <div
                                  data-r63093b34={""}
                                  className={classes(
                                    "text-sm text-gray-600 dark:text-gray-400",
                                  )}
                                >
                                  {" Usage: "}
                                  {display(invite.usage_count)}
                                  {" / "}
                                  {display(
                                    invite.max_usage === -1
                                      ? "Unlimited"
                                      : invite.max_usage || "1",
                                  )}
                                </div>
                              ) : null}
                              {!invite.is_available ? (
                                <div
                                  data-r63093b34={""}
                                  className={classes("text-sm text-red-600")}
                                >
                                  {display(_ctx.getInvitationStatus(invite))}
                                </div>
                              ) : invite.usage_count > 0 ? (
                                <div
                                  data-r63093b34={""}
                                  className={classes("text-sm text-green-600")}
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
                                {" Copy Link "}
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
                                  {" Delete "}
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
                    className={classes("text-center py-8 text-gray-500")}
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
              : "Invite Member"
          }
          width={"550px"}
          onClose={_ctx.resetInviteDialog}
          slots={{
            footer: (__slot) => (
              <>
                <ElButton data-r63093b34={""} onClick={_ctx.closeInviteDialog}>
                  {display(_ctx.generatedLink ? "Done" : "Cancel")}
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
                  {" Single-Use (Email) "}
                </ElRadioButton>
                <ElRadioButton data-r63093b34={""} label={"reusable"}>
                  {" Reusable Link "}
                </ElRadioButton>
              </ElRadioGroup>
            </ElFormItem>
            {_ctx.inviteForm.type === "single" ? (
              <ElFormItem data-r63093b34={""} label={"Email Address"}>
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
            <ElFormItem data-r63093b34={""} label={"Role"}>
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
                  label={"Member"}
                  value={"member"}
                ></ElOption>
                <ElOption
                  data-r63093b34={""}
                  label={"Admin"}
                  value={"admin"}
                ></ElOption>
              </ElSelect>
            </ElFormItem>
            {_ctx.inviteForm.type === "reusable" ? (
              <div data-r63093b34={""}>
                <ElFormItem data-r63093b34={""} label={"Maximum Usage"}>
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
                      label={"Unlimited"}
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
                <ElFormItem data-r63093b34={""} label={"Expires In"}>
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
                  <ElFormItem data-r63093b34={""} label={"Invitation Link"}>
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
                      className={classes("text-sm text-gray-500 mt-1")}
                    >
                      {" Share this link anywhere. Usage: 0 / "}
                      {display(
                        _ctx.inviteForm.max_usage === -1
                          ? "Unlimited"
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

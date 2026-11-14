import { view, bindings, cell, classes, display, each } from "@shared/state";
import * as UI from "@shared/ui";
const {
  ElTabs,
  ElTabPane,
  ElForm,
  ElFormItem,
  ElInput,
  ElButton,
  ElSelect,
  ElOption,
  ElDropdown,
  ElDropdownMenu,
  ElDropdownItem,
} = UI;
import { orgAPI } from "@/utils/api";
import { ElMessage, ElMessageBox } from "@shared/ui";
import { useAuthStore } from "@/stores/auth";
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
  const authStore = useAuthStore();
  const activeTab = cell("general");
  const orgSettings = cell({
    description: "",
  });
  const members = cell([]);
  const newMember = cell({
    username: "",
    role: "member",
  });
  async function loadOrgInfo() {
    try {
      const { data } = await orgAPI.get(route.params.orgname);
      orgSettings.value.description = data.description || "";
    } catch (err) {
      console.error("Failed to load org info:", err);
      ElMessage.error("Failed to load organization information");
    }
  }
  async function loadMembers() {
    try {
      const { data } = await orgAPI.listMembers(route.params.orgname);
      members.value = data.members || [];
    } catch (err) {
      console.error("Failed to load members:", err);
      ElMessage.error("Failed to load members");
    }
  }
  async function saveGeneralSettings() {
    try {
      await orgAPI.updateSettings(route.params.orgname, {
        description: orgSettings.value.description,
      });
      ElMessage.success("设置已保存");
    } catch (err) {
      console.error("Failed to update settings:", err);
      ElMessage.error("Failed to update settings");
    }
  }
  async function handleAddMember() {
    if (!newMember.value.username) {
      ElMessage.warning("Please enter a username");
      return;
    }
    try {
      await orgAPI.addMember(route.params.orgname, {
        username: newMember.value.username,
        role: newMember.value.role,
      });
      ElMessage.success(`Added ${newMember.value.username} to organization`);
      newMember.value = {
        username: "",
        role: "member",
      };
      await loadMembers();
    } catch (err) {
      console.error("Failed to add member:", err);
      ElMessage.error("Failed to add member");
    }
  }
  async function handleUpdateRole(member, newRole) {
    if (member.role === newRole) {
      return;
    }
    try {
      await orgAPI.updateMemberRole(route.params.orgname, member.user, {
        role: newRole,
      });
      ElMessage.success(`Updated ${member.user}'s role to ${newRole}`);
      await loadMembers();
    } catch (err) {
      console.error("Failed to update role:", err);
      ElMessage.error("Failed to update role");
    }
  }
  async function handleRemoveMember(member) {
    try {
      await ElMessageBox.confirm(
        `Remove ${member.user} from the organization?`,
        "Remove Member",
        {
          type: "warning",
          confirmButtonText: "移除",
          cancelButtonText: "取消",
        },
      );
      await orgAPI.removeMember(route.params.orgname, member.user);
      ElMessage.success(`Removed ${member.user} from organization`);
      await loadMembers();
    } catch (err) {
      if (err !== "cancel") {
        console.error("Failed to remove member:", err);
        ElMessage.error("Failed to remove member");
      }
    }
  }
  __life.onMount(() => {
    if (!authStore.isAuthenticated) {
      ElMessage.error("You must be logged in to access settings");
      router.push("/login");
      return;
    }
    loadOrgInfo();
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
      get authStore() {
        return authStore;
      },
      get activeTab() {
        return activeTab;
      },
      get orgSettings() {
        return orgSettings;
      },
      get members() {
        return members;
      },
      get newMember() {
        return newMember;
      },
      get loadOrgInfo() {
        return loadOrgInfo;
      },
      get loadMembers() {
        return loadMembers;
      },
      get saveGeneralSettings() {
        return saveGeneralSettings;
      },
      get handleAddMember() {
        return handleAddMember;
      },
      get handleUpdateRole() {
        return handleUpdateRole;
      },
      get handleRemoveMember() {
        return handleRemoveMember;
      },
      get orgAPI() {
        return orgAPI;
      },
      get ElMessage() {
        return ElMessage;
      },
      get ElMessageBox() {
        return ElMessageBox;
      },
      get useAuthStore() {
        return useAuthStore;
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
      <div data-r71ff8968={""} className={classes("container-main")}>
        <h1 data-r71ff8968={""} className={classes("text-3xl font-bold mb-6")}>
          {" 组织设置： "}
          {display(_ctx.route.params.orgname)}
        </h1>
        <ElTabs
          data-r71ff8968={""}
          modelValue={_ctx.activeTab ?? undefined}
          onUpdateModelValue={($event) => {
            _ctx.activeTab = $event;
          }}
        >
          <ElTabPane data-r71ff8968={""} label={"常规"} name={"general"}>
            <div data-r71ff8968={""} className={classes("max-w-2xl")}>
              <div data-r71ff8968={""} className={classes("card")}>
                <h2
                  data-r71ff8968={""}
                  className={classes("text-xl font-semibold mb-4")}
                >
                  {"General Information"}
                </h2>
                <ElForm data-r71ff8968={""} labelPosition={"top"}>
                  <ElFormItem data-r71ff8968={""} label={"组织名称"}>
                    <ElInput
                      data-r71ff8968={""}
                      value={_ctx.route.params.orgname}
                      disabled={true}
                    ></ElInput>
                  </ElFormItem>
                  <ElFormItem data-r71ff8968={""} label={"说明"}>
                    <ElInput
                      data-r71ff8968={""}
                      modelValue={_ctx.orgSettings.description ?? undefined}
                      onUpdateModelValue={($event) => {
                        _ctx.orgSettings.description = $event;
                      }}
                      type={"textarea"}
                      rows={3}
                      placeholder={"介绍一下你的组织…"}
                    ></ElInput>
                  </ElFormItem>
                  <ElButton
                    data-r71ff8968={""}
                    type={"primary"}
                    onClick={_ctx.saveGeneralSettings}
                  >
                    {" 保存更改 "}
                  </ElButton>
                </ElForm>
              </div>
            </div>
          </ElTabPane>
          <ElTabPane data-r71ff8968={""} label={"成员"} name={"members"}>
            <div data-r71ff8968={""} className={classes("max-w-2xl")}>
              <div data-r71ff8968={""} className={classes("card mb-4")}>
                <h2
                  data-r71ff8968={""}
                  className={classes("text-xl font-semibold mb-4")}
                >
                  {"Add Member"}
                </h2>
                <ElForm data-r71ff8968={""} inline={true}>
                  <ElFormItem data-r71ff8968={""} label={"用户名"}>
                    <ElInput
                      data-r71ff8968={""}
                      modelValue={_ctx.newMember.username ?? undefined}
                      onUpdateModelValue={($event) => {
                        _ctx.newMember.username = $event;
                      }}
                      placeholder={"用户名"}
                    ></ElInput>
                  </ElFormItem>
                  <ElFormItem data-r71ff8968={""} label={"角色"}>
                    <ElSelect
                      data-r71ff8968={""}
                      modelValue={_ctx.newMember.role ?? undefined}
                      onUpdateModelValue={($event) => {
                        _ctx.newMember.role = $event;
                      }}
                    >
                      <ElOption
                        data-r71ff8968={""}
                        label={"成员"}
                        value={"member"}
                      ></ElOption>
                      <ElOption
                        data-r71ff8968={""}
                        label={"Admin"}
                        value={"admin"}
                      ></ElOption>
                      <ElOption
                        data-r71ff8968={""}
                        label={"Super Admin"}
                        value={"super-admin"}
                      ></ElOption>
                    </ElSelect>
                  </ElFormItem>
                  <ElButton
                    data-r71ff8968={""}
                    type={"primary"}
                    onClick={_ctx.handleAddMember}
                  >
                    {" Add Member "}
                  </ElButton>
                </ElForm>
              </div>
              <div data-r71ff8968={""} className={classes("card")}>
                <h2
                  data-r71ff8968={""}
                  className={classes("text-xl font-semibold mb-4")}
                >
                  {"Current Members"}
                </h2>
                {_ctx.members.length > 0 ? (
                  <div data-r71ff8968={""} className={classes("space-y-2")}>
                    <>
                      {each(
                        _ctx.members,
                        (member, ___index) => (
                          <div
                            data-r71ff8968={""}
                            key={member.user}
                            className={classes(
                              "flex items-center justify-between p-3 border rounded",
                            )}
                          >
                            <div
                              data-r71ff8968={""}
                              className={classes("flex items-center gap-3")}
                            >
                              <div
                                data-r71ff8968={""}
                                className={classes(
                                  "i-carbon-user-avatar text-2xl text-muted",
                                )}
                              ></div>
                              <div data-r71ff8968={""}>
                                <div
                                  data-r71ff8968={""}
                                  className={classes("font-medium")}
                                >
                                  {display(member.user)}
                                </div>
                                <div
                                  data-r71ff8968={""}
                                  className={classes("text-sm text-muted")}
                                >
                                  {display(member.role)}
                                </div>
                              </div>
                            </div>
                            <div
                              data-r71ff8968={""}
                              className={classes("flex gap-2")}
                            >
                              <ElDropdown
                                data-r71ff8968={""}
                                onCommand={(role) =>
                                  _ctx.handleUpdateRole(member, role)
                                }
                                slots={{
                                  dropdown: (__slot) => (
                                    <>
                                      <ElDropdownMenu data-r71ff8968={""}>
                                        <ElDropdownItem
                                          data-r71ff8968={""}
                                          command={"member"}
                                        >
                                          {" 成员 "}
                                        </ElDropdownItem>
                                        <ElDropdownItem
                                          data-r71ff8968={""}
                                          command={"admin"}
                                        >
                                          {" Admin "}
                                        </ElDropdownItem>
                                        <ElDropdownItem
                                          data-r71ff8968={""}
                                          command={"super-admin"}
                                        >
                                          {" Super Admin "}
                                        </ElDropdownItem>
                                      </ElDropdownMenu>
                                    </>
                                  ),
                                }}
                              >
                                <ElButton
                                  data-r71ff8968={""}
                                  size={"small"}
                                  type={"primary"}
                                >
                                  {" Change Role "}
                                  <div
                                    data-r71ff8968={""}
                                    className={classes(
                                      "i-carbon-chevron-down ml-1",
                                    )}
                                  ></div>
                                </ElButton>
                              </ElDropdown>
                              <ElButton
                                data-r71ff8968={""}
                                size={"small"}
                                type={"danger"}
                                text={true}
                                onClick={(_$event) => {
                                  _ctx.handleRemoveMember(member);
                                }}
                              >
                                {" 移除 "}
                              </ElButton>
                            </div>
                          </div>
                        ),
                        undefined,
                      )}
                    </>
                  </div>
                ) : (
                  <div
                    data-r71ff8968={""}
                    className={classes(
                      "text-center py-8 text-muted dark:text-muted",
                    )}
                  >
                    {" No members yet "}
                  </div>
                )}
              </div>
            </div>
          </ElTabPane>
        </ElTabs>
      </div>
    </>
  );
});

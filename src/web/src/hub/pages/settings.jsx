import {
  view,
  bindings,
  cell,
  derived,
  storeFields,
  classes,
  display,
  each,
} from "@shared/state";
import * as UI from "@shared/ui";
const { ElTabs, ElTabPane, ElForm, ElFormItem, ElInput, ElButton } = UI;
import { useAuthStore } from "@/stores/auth";
import { authAPI, settingsAPI } from "@/utils/api";
import { copyToClipboard } from "@/utils/clipboard";
import {
  getExternalTokens,
  addExternalToken,
  removeExternalToken,
} from "@/utils/externalTokens";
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
  const router = $router;
  const authStore = useAuthStore();
  const { user } = storeFields(authStore);
  const activeTab = cell("profile");
  const newTokenName = cell("");
  const newToken = cell("");
  const tokens = cell([]);
  const userOrgs = cell([]);
  const avatarKey = cell(0); // Force re-render avatar on upload/delete
  const profileForm = cell({
    email: "",
    full_name: "",
    bio: "",
    website: "",
    social_media: {
      twitter_x: "",
      threads: "",
      github: "",
      huggingface: "",
    },
  });

  // External tokens
  const availableSources = cell([]);
  const externalTokens = cell([]);
  const hasProfileChanges = derived(() => {
    if (!user.value) return false;
    return (
      profileForm.value.email !== user.value.email ||
      profileForm.value.full_name !== (user.value.full_name || "") ||
      profileForm.value.bio !== (user.value.bio || "") ||
      profileForm.value.website !== (user.value.website || "") ||
      JSON.stringify(profileForm.value.social_media) !==
        JSON.stringify(user.value.social_media || {})
    );
  });
  function formatDate(date) {
    return dayjs(date).format("MMM D, YYYY");
  }
  async function loadTokens() {
    try {
      const { data } = await authAPI.listTokens();
      tokens.value = data.tokens;
    } catch (err) {
      console.error("Failed to load tokens:", err);
    }
  }
  async function loadUserOrgs() {
    try {
      const { data } = await settingsAPI.whoamiV2();
      userOrgs.value = data.orgs || [];
    } catch (err) {
      console.error("Failed to load organizations:", err);
    }
  }
  async function updateProfile() {
    try {
      await settingsAPI.updateUserSettings(user.value.username, {
        email: profileForm.value.email,
        full_name: profileForm.value.full_name || null,
        bio: profileForm.value.bio || null,
        website: profileForm.value.website || null,
        social_media: profileForm.value.social_media,
      });
      ElMessage.success("Profile updated successfully");
      // Refresh user data
      await authStore.fetchUserInfo();
      // Update form with latest data
      loadUserProfile();
    } catch (err) {
      console.error("Failed to update profile:", err);
      ElMessage.error(err.response?.data?.detail || "Failed to update profile");
    }
  }
  async function loadUserProfile() {
    if (!user.value) return;
    try {
      const { data } = await settingsAPI.getUserProfile(user.value.username);
      profileForm.value.email = user.value.email;
      profileForm.value.full_name = data.full_name || "";
      profileForm.value.bio = data.bio || "";
      profileForm.value.website = data.website || "";
      profileForm.value.social_media = data.social_media || {
        twitter_x: "",
        threads: "",
        github: "",
        huggingface: "",
      };
    } catch (err) {
      console.error("Failed to load user profile:", err);
    }
  }
  function goToOrganization(orgName) {
    router.push(`/organizations/${orgName}`);
  }
  async function handleCreateToken() {
    if (!newTokenName.value) {
      ElMessage.warning("Please enter token name");
      return;
    }
    try {
      const { data } = await authAPI.createToken({
        name: newTokenName.value,
      });
      newToken.value = data.token;
      newTokenName.value = "";
      await loadTokens();
      ElMessage.success("Token created");
    } catch {
      ElMessage.error("Failed to create token");
    }
  }
  async function handleRevokeToken(id) {
    try {
      await ElMessageBox.confirm(
        "This will permanently delete the token. Continue?",
        "Warning",
        {
          type: "warning",
        },
      );
      await authAPI.revokeToken(id);
      await loadTokens();
      ElMessage.success("Token revoked");
    } catch (err) {
      if (err !== "cancel") {
        ElMessage.error("Failed to revoke token");
      }
    }
  }
  async function copyToken() {
    const success = await copyToClipboard(newToken.value);
    if (success) {
      ElMessage.success("Token copied to clipboard");
    } else {
      ElMessage.error("Failed to copy token");
    }
  }

  // External tokens management
  async function loadAvailableSources() {
    try {
      const { data } = await authAPI.getAvailableSources();
      availableSources.value = data || [];
    } catch (err) {
      console.error("Failed to load available sources:", err);
    }
  }
  function loadExternalTokens() {
    externalTokens.value = getExternalTokens();
  }
  function hasTokenForSource(url) {
    return externalTokens.value.some((t) => t.url === url);
  }
  function getSourceName(url) {
    const source = availableSources.value.find((s) => s.url === url);
    return source ? source.name : url;
  }
  function maskToken(token) {
    if (!token || token.length <= 4) return "***";
    return `${token.substring(0, 4)}***`;
  }
  async function startAddToken(source) {
    const { value: token } = await ElMessageBox.prompt(
      `Enter your token for ${source.name}`,
      `Add Token for ${source.name}`,
      {
        confirmButtonText: "Add",
        cancelButtonText: "Cancel",
        inputPlaceholder: "Enter token (e.g., hf_xxx)",
        inputType: "password",
      },
    );
    if (token) {
      try {
        // Save to localStorage (for API token users)
        addExternalToken(source.url, token);

        // Save to database (for session-based auth users)
        if (user.value) {
          await authAPI.addExternalToken(
            user.value.username,
            source.url,
            token,
          );
        }
        loadExternalTokens();
        ElMessage.success(`Token added for ${source.name}`);
      } catch (err) {
        console.error("Failed to add external token:", err);
        ElMessage.error("Failed to add token");
      }
    }
  }
  async function startEditToken(source) {
    const existing = externalTokens.value.find((t) => t.url === source.url);
    const { value: token } = await ElMessageBox.prompt(
      `Update your token for ${getSourceName(source.url)}`,
      `Edit Token`,
      {
        confirmButtonText: "Update",
        cancelButtonText: "Cancel",
        inputPlaceholder: "Enter new token",
        inputType: "password",
        inputValue: existing?.token || "",
      },
    );
    if (token) {
      try {
        // Save to localStorage (for API token users)
        addExternalToken(source.url, token);

        // Save to database (for session-based auth users)
        if (user.value) {
          await authAPI.addExternalToken(
            user.value.username,
            source.url,
            token,
          );
        }
        loadExternalTokens();
        ElMessage.success("Token updated");
      } catch (err) {
        console.error("Failed to update external token:", err);
        ElMessage.error("Failed to update token");
      }
    }
  }
  async function handleDeleteExternalToken(url) {
    try {
      await ElMessageBox.confirm(
        `Remove token for ${getSourceName(url)}?`,
        "Confirm Delete",
        {
          type: "warning",
          confirmButtonText: "Delete",
          cancelButtonText: "Cancel",
        },
      );

      // Remove from localStorage (for API token users)
      removeExternalToken(url);

      // Remove from database (for session-based auth users)
      if (user.value) {
        try {
          await authAPI.deleteExternalToken(user.value.username, url);
        } catch (err) {
          console.error("Failed to delete from database:", err);
          // Continue anyway - localStorage is already cleared
        }
      }
      loadExternalTokens();
      ElMessage.success("Token removed");
    } catch (err) {
      if (err !== "cancel") {
        ElMessage.error("Failed to delete token");
      }
    }
  }
  __life.onMount(() => {
    loadUserProfile();
    loadTokens();
    loadUserOrgs();
    loadAvailableSources();
    loadExternalTokens();
  });
  __life.observe(user, (newUser) => {
    if (newUser) {
      loadUserProfile();
    }
  });
  const _ctx = bindings(
    {
      get router() {
        return router;
      },
      get authStore() {
        return authStore;
      },
      get user() {
        return user;
      },
      get activeTab() {
        return activeTab;
      },
      get newTokenName() {
        return newTokenName;
      },
      get newToken() {
        return newToken;
      },
      get tokens() {
        return tokens;
      },
      get userOrgs() {
        return userOrgs;
      },
      get avatarKey() {
        return avatarKey;
      },
      get profileForm() {
        return profileForm;
      },
      get availableSources() {
        return availableSources;
      },
      get externalTokens() {
        return externalTokens;
      },
      get hasProfileChanges() {
        return hasProfileChanges;
      },
      get formatDate() {
        return formatDate;
      },
      get loadTokens() {
        return loadTokens;
      },
      get loadUserOrgs() {
        return loadUserOrgs;
      },
      get updateProfile() {
        return updateProfile;
      },
      get loadUserProfile() {
        return loadUserProfile;
      },
      get goToOrganization() {
        return goToOrganization;
      },
      get handleCreateToken() {
        return handleCreateToken;
      },
      get handleRevokeToken() {
        return handleRevokeToken;
      },
      get copyToken() {
        return copyToken;
      },
      get loadAvailableSources() {
        return loadAvailableSources;
      },
      get loadExternalTokens() {
        return loadExternalTokens;
      },
      get hasTokenForSource() {
        return hasTokenForSource;
      },
      get getSourceName() {
        return getSourceName;
      },
      get maskToken() {
        return maskToken;
      },
      get startAddToken() {
        return startAddToken;
      },
      get startEditToken() {
        return startEditToken;
      },
      get handleDeleteExternalToken() {
        return handleDeleteExternalToken;
      },
      get useAuthStore() {
        return useAuthStore;
      },
      get authAPI() {
        return authAPI;
      },
      get settingsAPI() {
        return settingsAPI;
      },
      get copyToClipboard() {
        return copyToClipboard;
      },
      get getExternalTokens() {
        return getExternalTokens;
      },
      get addExternalToken() {
        return addExternalToken;
      },
      get removeExternalToken() {
        return removeExternalToken;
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
      <div data-r337ef787={""} className={classes("container-main")}>
        <h1 data-r337ef787={""} className={classes("text-3xl font-bold mb-6")}>
          {"Settings"}
        </h1>
        <ElTabs
          data-r337ef787={""}
          modelValue={_ctx.activeTab ?? undefined}
          onUpdateModelValue={($event) => {
            _ctx.activeTab = $event;
          }}
        >
          <ElTabPane data-r337ef787={""} label={"Profile"} name={"profile"}>
            <div data-r337ef787={""} className={classes("max-w-2xl")}>
              <div data-r337ef787={""} className={classes("card mb-4")}>
                <h2
                  data-r337ef787={""}
                  className={classes("text-xl font-semibold mb-4")}
                >
                  {"Avatar"}
                </h2>
                <AvatarUpload
                  data-r337ef787={""}
                  entityType={"user"}
                  entityName={_ctx.user?.username}
                  uploadFunction={_ctx.settingsAPI.uploadUserAvatar}
                  deleteFunction={_ctx.settingsAPI.deleteUserAvatar}
                  onUploaded={(_$event) => {
                    _ctx.avatarKey++;
                  }}
                  onDeleted={(_$event) => {
                    _ctx.avatarKey++;
                  }}
                ></AvatarUpload>
              </div>
              <div data-r337ef787={""} className={classes("card")}>
                <h2
                  data-r337ef787={""}
                  className={classes("text-xl font-semibold mb-4")}
                >
                  {"Profile Information"}
                </h2>
                <ElForm data-r337ef787={""} labelPosition={"top"}>
                  <ElFormItem data-r337ef787={""} label={"Username"}>
                    <ElInput
                      data-r337ef787={""}
                      value={_ctx.user?.username}
                      disabled={true}
                    ></ElInput>
                  </ElFormItem>
                  <ElFormItem data-r337ef787={""} label={"Email"}>
                    <ElInput
                      data-r337ef787={""}
                      modelValue={_ctx.profileForm.email ?? undefined}
                      onUpdateModelValue={($event) => {
                        _ctx.profileForm.email = $event;
                      }}
                    ></ElInput>
                    {_ctx.user?.email_verified ? (
                      <div
                        data-r337ef787={""}
                        className={classes("text-sm text-green-600 mt-1")}
                      >
                        <div
                          data-r337ef787={""}
                          className={classes(
                            "i-carbon-checkmark-filled inline-block",
                          )}
                        ></div>
                        {" Verified "}
                      </div>
                    ) : (
                      <div
                        data-r337ef787={""}
                        className={classes("text-sm text-yellow-600 mt-1")}
                      >
                        <div
                          data-r337ef787={""}
                          className={classes("i-carbon-warning inline-block")}
                        ></div>
                        {" Not verified "}
                      </div>
                    )}
                  </ElFormItem>
                  <ElFormItem data-r337ef787={""} label={"Full Name"}>
                    <ElInput
                      data-r337ef787={""}
                      modelValue={_ctx.profileForm.full_name ?? undefined}
                      onUpdateModelValue={($event) => {
                        _ctx.profileForm.full_name = $event;
                      }}
                      placeholder={"Your full name"}
                    ></ElInput>
                  </ElFormItem>
                  <ElFormItem data-r337ef787={""} label={"Bio"}>
                    <ElInput
                      data-r337ef787={""}
                      modelValue={_ctx.profileForm.bio ?? undefined}
                      onUpdateModelValue={($event) => {
                        _ctx.profileForm.bio = $event;
                      }}
                      type={"textarea"}
                      rows={3}
                      placeholder={"A short bio about yourself"}
                      maxlength={"500"}
                      showWordLimit={true}
                    ></ElInput>
                  </ElFormItem>
                  <ElFormItem data-r337ef787={""} label={"Website"}>
                    <ElInput
                      data-r337ef787={""}
                      modelValue={_ctx.profileForm.website ?? undefined}
                      onUpdateModelValue={($event) => {
                        _ctx.profileForm.website = $event;
                      }}
                      placeholder={"https://example.com"}
                    ></ElInput>
                  </ElFormItem>
                  <ElFormItem data-r337ef787={""} label={"Social Media"}>
                    <div data-r337ef787={""} className={classes("space-y-2")}>
                      <ElInput
                        data-r337ef787={""}
                        modelValue={
                          _ctx.profileForm.social_media.twitter_x ?? undefined
                        }
                        onUpdateModelValue={($event) => {
                          _ctx.profileForm.social_media.twitter_x = $event;
                        }}
                        placeholder={"Twitter/X username"}
                        slots={{
                          prepend: (__slot) => (
                            <>
                              <div
                                data-r337ef787={""}
                                className={classes("i-carbon-logo-x w-4 h-4")}
                              ></div>
                            </>
                          ),
                        }}
                      ></ElInput>
                      <ElInput
                        data-r337ef787={""}
                        modelValue={
                          _ctx.profileForm.social_media.threads ?? undefined
                        }
                        onUpdateModelValue={($event) => {
                          _ctx.profileForm.social_media.threads = $event;
                        }}
                        placeholder={"Threads username"}
                        slots={{
                          prepend: (__slot) => <>{"Threads"}</>,
                        }}
                      ></ElInput>
                      <ElInput
                        data-r337ef787={""}
                        modelValue={
                          _ctx.profileForm.social_media.github ?? undefined
                        }
                        onUpdateModelValue={($event) => {
                          _ctx.profileForm.social_media.github = $event;
                        }}
                        placeholder={"GitHub username"}
                        slots={{
                          prepend: (__slot) => (
                            <>
                              <div
                                data-r337ef787={""}
                                className={classes(
                                  "i-carbon-logo-github w-4 h-4",
                                )}
                              ></div>
                            </>
                          ),
                        }}
                      ></ElInput>
                      <ElInput
                        data-r337ef787={""}
                        modelValue={
                          _ctx.profileForm.social_media.huggingface ?? undefined
                        }
                        onUpdateModelValue={($event) => {
                          _ctx.profileForm.social_media.huggingface = $event;
                        }}
                        placeholder={"HuggingFace username"}
                        slots={{
                          prepend: (__slot) => <>{"🤗"}</>,
                        }}
                      ></ElInput>
                    </div>
                  </ElFormItem>
                  <ElButton
                    data-r337ef787={""}
                    type={"primary"}
                    onClick={_ctx.updateProfile}
                    disabled={!_ctx.hasProfileChanges}
                  >
                    {" Save Profile "}
                  </ElButton>
                </ElForm>
              </div>
              <div data-r337ef787={""} className={classes("card mt-4")}>
                <h2
                  data-r337ef787={""}
                  className={classes("text-xl font-semibold mb-4")}
                >
                  {"Organizations"}
                </h2>
                {_ctx.userOrgs.length > 0 ? (
                  <div data-r337ef787={""} className={classes("space-y-2")}>
                    <>
                      {each(
                        _ctx.userOrgs,
                        (org, ___index) => (
                          <div
                            data-r337ef787={""}
                            key={org.name}
                            className={classes(
                              "flex items-center justify-between p-3 border rounded hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors cursor-pointer",
                            )}
                            onClick={(_$event) => {
                              _ctx.goToOrganization(org.name);
                            }}
                          >
                            <div
                              data-r337ef787={""}
                              className={classes("flex items-center gap-3")}
                            >
                              <div
                                data-r337ef787={""}
                                className={classes(
                                  "i-carbon-group text-2xl text-gray-500",
                                )}
                              ></div>
                              <div data-r337ef787={""}>
                                <div
                                  data-r337ef787={""}
                                  className={classes("font-medium")}
                                >
                                  {display(org.name)}
                                </div>
                                <div
                                  data-r337ef787={""}
                                  className={classes("text-sm text-gray-600")}
                                >
                                  {display(org.roleInOrg || org.role)}
                                </div>
                              </div>
                            </div>
                            <div
                              data-r337ef787={""}
                              className={classes("i-carbon-arrow-right")}
                            ></div>
                          </div>
                        ),
                        undefined,
                      )}
                    </>
                  </div>
                ) : (
                  <div
                    data-r337ef787={""}
                    className={classes(
                      "text-center py-8 text-gray-500 dark:text-gray-400",
                    )}
                  >
                    {" You're not a member of any organizations "}
                  </div>
                )}
              </div>
            </div>
          </ElTabPane>
          <ElTabPane
            data-r337ef787={""}
            label={"External Tokens"}
            name={"external-tokens"}
          >
            <div data-r337ef787={""} className={classes("max-w-2xl")}>
              <div data-r337ef787={""} className={classes("card mb-4")}>
                <h2
                  data-r337ef787={""}
                  className={classes("text-xl font-semibold mb-4")}
                >
                  {" External Fallback Source Tokens "}
                </h2>
                <p
                  data-r337ef787={""}
                  className={classes(
                    "text-sm text-gray-600 dark:text-gray-400 mb-4",
                  )}
                >
                  {
                    " Configure your own tokens for external fallback sources (e.g., HuggingFace). These tokens allow you to access private repositories from external sources. "
                  }
                </p>
                <div data-r337ef787={""} className={classes("mb-4")}>
                  <h3
                    data-r337ef787={""}
                    className={classes("text-md font-semibold mb-2")}
                  >
                    {"Available Sources"}
                  </h3>
                  {_ctx.availableSources.length === 0 ? (
                    <div
                      data-r337ef787={""}
                      className={classes("text-sm text-gray-500")}
                    >
                      {" No fallback sources configured "}
                    </div>
                  ) : (
                    <div data-r337ef787={""} className={classes("space-y-2")}>
                      <>
                        {each(
                          _ctx.availableSources,
                          (source, ___index) => (
                            <div
                              data-r337ef787={""}
                              key={source.url}
                              className={classes(
                                "p-3 border border-gray-200 dark:border-gray-700 rounded",
                              )}
                            >
                              <div
                                data-r337ef787={""}
                                className={classes(
                                  "flex items-center justify-between",
                                )}
                              >
                                <div data-r337ef787={""}>
                                  <div
                                    data-r337ef787={""}
                                    className={classes("font-medium")}
                                  >
                                    {display(source.name)}
                                  </div>
                                  <div
                                    data-r337ef787={""}
                                    className={classes(
                                      "text-sm text-gray-600 dark:text-gray-400",
                                    )}
                                  >
                                    {display(source.url)}
                                  </div>
                                </div>
                                {!_ctx.hasTokenForSource(source.url) ? (
                                  <ElButton
                                    data-r337ef787={""}
                                    size={"small"}
                                    onClick={(_$event) => {
                                      _ctx.startAddToken(source);
                                    }}
                                  >
                                    {" Add Token "}
                                  </ElButton>
                                ) : (
                                  <ElButton
                                    data-r337ef787={""}
                                    size={"small"}
                                    type={"warning"}
                                    onClick={(_$event) => {
                                      _ctx.startEditToken(source);
                                    }}
                                  >
                                    {" Edit Token "}
                                  </ElButton>
                                )}
                              </div>
                            </div>
                          ),
                          undefined,
                        )}
                      </>
                    </div>
                  )}
                </div>
                {_ctx.externalTokens.length > 0 ? (
                  <div data-r337ef787={""} className={classes("mt-4")}>
                    <h3
                      data-r337ef787={""}
                      className={classes("text-md font-semibold mb-2")}
                    >
                      {"Your Configured Tokens"}
                    </h3>
                    <div data-r337ef787={""} className={classes("space-y-2")}>
                      <>
                        {each(
                          _ctx.externalTokens,
                          (token, index) => (
                            <div
                              data-r337ef787={""}
                              key={index}
                              className={classes(
                                "flex items-center justify-between p-3 border border-gray-200 dark:border-gray-700 rounded",
                              )}
                            >
                              <div
                                data-r337ef787={""}
                                className={classes("flex-1")}
                              >
                                <div
                                  data-r337ef787={""}
                                  className={classes("font-medium")}
                                >
                                  {display(_ctx.getSourceName(token.url))}
                                </div>
                                <div
                                  data-r337ef787={""}
                                  className={classes(
                                    "text-sm text-gray-600 dark:text-gray-400",
                                  )}
                                >
                                  {display(token.url)}
                                </div>
                                <div
                                  data-r337ef787={""}
                                  className={classes(
                                    "text-sm text-gray-500 font-mono mt-1",
                                  )}
                                >
                                  {display(
                                    token.token
                                      ? _ctx.maskToken(token.token)
                                      : "***",
                                  )}
                                </div>
                              </div>
                              <div
                                data-r337ef787={""}
                                className={classes("flex gap-2")}
                              >
                                <ElButton
                                  data-r337ef787={""}
                                  size={"small"}
                                  onClick={(_$event) => {
                                    _ctx.startEditToken({
                                      url: token.url,
                                    });
                                  }}
                                >
                                  {" Edit "}
                                </ElButton>
                                <ElButton
                                  data-r337ef787={""}
                                  size={"small"}
                                  type={"danger"}
                                  onClick={(_$event) => {
                                    _ctx.handleDeleteExternalToken(token.url);
                                  }}
                                >
                                  {" Delete "}
                                </ElButton>
                              </div>
                            </div>
                          ),
                          undefined,
                        )}
                      </>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </ElTabPane>
          <ElTabPane data-r337ef787={""} label={"API Tokens"} name={"tokens"}>
            <div data-r337ef787={""} className={classes("max-w-2xl")}>
              <div data-r337ef787={""} className={classes("card mb-4")}>
                <h2
                  data-r337ef787={""}
                  className={classes("text-xl font-semibold mb-4")}
                >
                  {"Create New Token"}
                </h2>
                <div data-r337ef787={""} className={classes("flex gap-2")}>
                  <ElInput
                    data-r337ef787={""}
                    modelValue={_ctx.newTokenName ?? undefined}
                    onUpdateModelValue={($event) => {
                      _ctx.newTokenName = $event;
                    }}
                    placeholder={"Token name (e.g., my-laptop)"}
                  ></ElInput>
                  <ElButton
                    data-r337ef787={""}
                    type={"primary"}
                    onClick={_ctx.handleCreateToken}
                  >
                    {" Create Token "}
                  </ElButton>
                </div>
              </div>
              {_ctx.newToken ? (
                <div
                  data-r337ef787={""}
                  className={classes("card mb-4 bg-yellow-50")}
                >
                  <h3
                    data-r337ef787={""}
                    className={classes("font-semibold mb-2")}
                  >
                    {"New Token Created"}
                  </h3>
                  <p
                    data-r337ef787={""}
                    className={classes("text-sm text-gray-600 mb-2")}
                  >
                    {
                      " Make sure to copy your token now. You won't be able to see it again! "
                    }
                  </p>
                  <ElInput
                    data-r337ef787={""}
                    value={_ctx.newToken}
                    readonly={true}
                    className={classes("font-mono")}
                    slots={{
                      append: (__slot) => (
                        <>
                          <ElButton
                            data-r337ef787={""}
                            onClick={_ctx.copyToken}
                          >
                            <div
                              data-r337ef787={""}
                              className={classes("i-carbon-copy")}
                            ></div>
                          </ElButton>
                        </>
                      ),
                    }}
                  ></ElInput>
                </div>
              ) : null}
              <div data-r337ef787={""} className={classes("card")}>
                <h2
                  data-r337ef787={""}
                  className={classes("text-xl font-semibold mb-4")}
                >
                  {"Active Tokens"}
                </h2>
                <div data-r337ef787={""} className={classes("space-y-2")}>
                  <>
                    {each(
                      _ctx.tokens,
                      (token, ___index) => (
                        <div
                          data-r337ef787={""}
                          key={token.id}
                          className={classes(
                            "flex items-center justify-between p-3 border border-gray-200 rounded",
                          )}
                        >
                          <div data-r337ef787={""}>
                            <div
                              data-r337ef787={""}
                              className={classes("font-medium")}
                            >
                              {display(token.name)}
                            </div>
                            <div
                              data-r337ef787={""}
                              className={classes("text-sm text-gray-600")}
                            >
                              {" Created "}
                              {display(_ctx.formatDate(token.created_at))}
                            </div>
                          </div>
                          <ElButton
                            data-r337ef787={""}
                            type={"danger"}
                            text={true}
                            onClick={(_$event) => {
                              _ctx.handleRevokeToken(token.id);
                            }}
                          >
                            {" Revoke "}
                          </ElButton>
                        </div>
                      ),
                      undefined,
                    )}
                  </>
                  {!_ctx.tokens || _ctx.tokens.length === 0 ? (
                    <div
                      data-r337ef787={""}
                      className={classes("text-center py-8 text-gray-500")}
                    >
                      {" No active tokens "}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </ElTabPane>
        </ElTabs>
      </div>
    </>
  );
});

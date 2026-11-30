import {
  view,
  bindings,
  cell,
  derived,
  storeFields,
  classes,
} from "@shared/state";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import * as UI from "@shared/ui";
const { ElTabs, ElTabPane, ElForm, ElFormItem, ElInput, ElButton, ElSwitch } = UI;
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

function PlaybackPreferences({ user }) {
  const authStore = useAuthStore();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(enabled) {
    setSaving(true);
    setError("");
    try {
      await settingsAPI.updateUserSettings(user.username, {
        dataset_audio_opus: enabled,
      });
      if (authStore.user?.username === user.username) {
        authStore.user = { ...authStore.user, dataset_audio_opus: enabled };
      }
    } catch {
      setError("播放偏好保存失败，请重试。");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="account-playback-preferences" aria-label="数据集音频预览">
      <div className="account-playback-option">
        <div>
          <strong id="dataset-opus-label">优先使用 Opus</strong>
          <p id="dataset-opus-help">压缩支持的预览音频以节省流量，从下一次播放生效。</p>
        </div>
        <ElSwitch
          aria-labelledby="dataset-opus-label"
          aria-describedby="dataset-opus-help"
          modelValue={user?.dataset_audio_opus !== false}
          disabled={!user || saving}
          onChange={save}
        />
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

function OrganizationSettingsFocus({ activeTab, tabName, enabled }) {
  const { key, search } = useLocation();
  const requested =
    new URLSearchParams(search).get("focus") === "organizations";
  const pending = useRef(false);

  useEffect(() => {
    pending.current = requested && enabled;
    if (pending.current) activeTab.value = "profile";
  }, [activeTab, enabled, key, requested]);

  useEffect(() => {
    if (!pending.current || tabName !== "profile") return;
    const frame = requestAnimationFrame(() => {
      const heading = document.getElementById("my-organizations");
      if (!heading) return;
      pending.current = false;
      heading.scrollIntoView({ block: "start" });
      heading.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [enabled, key, requested, tabName]);

  return null;
}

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
  const newToken = cell(null);
  const creatingToken = cell(false);
  const revokingToken = cell(null);
  const loadingTokens = cell(true);
  const tokenLoadError = cell(false);
  const tokens = cell([]);
  let tokenListRequest = 0;
  const userOrgs = cell([]);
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
    return dayjs(date).format("YYYY年M月D日");
  }
  async function loadTokens() {
    const request = ++tokenListRequest;
    loadingTokens.value = true;
    tokenLoadError.value = false;
    try {
      const { data } = await authAPI.listTokens();
      if (!Array.isArray(data.tokens)) throw new Error("Invalid token list");
      if (request === tokenListRequest) tokens.value = data.tokens;
    } catch {
      if (request === tokenListRequest) tokenLoadError.value = true;
    } finally {
      if (request === tokenListRequest) loadingTokens.value = false;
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
      ElMessage.success("资料已保存");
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
  async function handleCreateToken(event) {
    event.preventDefault();
    if (creatingToken.value || newToken.value) return;
    const name = newTokenName.value.trim();
    if (!name) {
      ElMessage.warning("请输入令牌名称");
      return;
    }
    creatingToken.value = true;
    try {
      const { data } = await authAPI.createToken({ name });
      if (typeof data.token !== "string" || !data.token)
        throw new Error("Missing token");
      newToken.value = { id: data.token_id, value: data.token };
      newTokenName.value = "";
      await loadTokens();
    } catch {
      ElMessage.error("令牌创建失败，请重试");
    } finally {
      creatingToken.value = false;
    }
  }
  async function handleRevokeToken(id) {
    if (revokingToken.value !== null) return;
    revokingToken.value = id;
    try {
      await ElMessageBox.confirm(
        "撤销后，使用此令牌的客户端将无法继续访问。",
        "撤销 API 令牌",
        {
          type: "warning",
          confirmButtonText: "撤销",
        },
      );
      await authAPI.revokeToken(id);
      tokens.value = tokens.value.filter((token) => token.id !== id);
      if (newToken.value?.id === id) newToken.value = null;
      await loadTokens();
      ElMessage.success("令牌已撤销");
    } catch (err) {
      if (err !== "cancel") {
        ElMessage.error("令牌撤销失败，请重试");
      }
    } finally {
      revokingToken.value = null;
    }
  }
  async function copyToken() {
    if (!newToken.value) return;
    const success = await copyToClipboard(newToken.value.value);
    if (success) {
      ElMessage.success("令牌已复制");
    } else {
      ElMessage.error("复制失败，请选中令牌手动复制");
    }
  }
  function focusTokenHeading(node) {
    node?.focus({ preventScroll: true });
  }
  function finishTokenCreation() {
    newToken.value = null;
    requestAnimationFrame(() =>
      document.getElementById("api-token-name")?.focus(),
    );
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
        confirmButtonText: "添加",
        cancelButtonText: "取消",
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
        confirmButtonText: "更新",
        cancelButtonText: "取消",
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
          confirmButtonText: "删除",
          cancelButtonText: "取消",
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
      get creatingToken() {
        return creatingToken;
      },
      get revokingToken() {
        return revokingToken;
      },
      get loadingTokens() {
        return loadingTokens;
      },
      get tokenLoadError() {
        return tokenLoadError;
      },
      get tokens() {
        return tokens;
      },
      get userOrgs() {
        return userOrgs;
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
      <div
        data-r337ef787={""}
        className={classes("container-main account-settings")}
      >
        <h1 data-r337ef787={""} className={classes("text-3xl font-bold mb-6")}>
          {"账户设置"}
        </h1>
        <OrganizationSettingsFocus
          activeTab={activeTab}
          tabName={_ctx.activeTab}
          enabled={Boolean(_ctx.user)}
        />
        <ElTabs
          data-r337ef787={""}
          modelValue={_ctx.activeTab ?? undefined}
          onUpdateModelValue={($event) => {
            _ctx.activeTab = $event;
          }}
        >
          <ElTabPane data-r337ef787={""} label={"个人资料"} name={"profile"}>
            <div className="account-profile-grid">
              <ElForm labelPosition="top" className="account-profile-form">
                <div className="account-identity-fields">
                  <ElFormItem label="用户名">
                    <ElInput modelValue={_ctx.user?.username || ""} readonly />
                  </ElFormItem>
                  <ElFormItem
                    label={
                      "邮箱 · " +
                      (_ctx.user?.email_verified ? "已验证" : "未验证")
                    }
                  >
                    <ElInput
                      modelValue={_ctx.profileForm.email}
                      onUpdateModelValue={(v) => {
                        _ctx.profileForm.email = v;
                      }}
                    />
                  </ElFormItem>
                </div>
                <ElFormItem label="姓名">
                  <ElInput
                    modelValue={_ctx.profileForm.full_name}
                    onUpdateModelValue={(v) => {
                      _ctx.profileForm.full_name = v;
                    }}
                  />
                </ElFormItem>
                <ElFormItem label="简介">
                  <ElInput
                    type="textarea"
                    rows={3}
                    maxlength="500"
                    modelValue={_ctx.profileForm.bio}
                    onUpdateModelValue={(v) => {
                      _ctx.profileForm.bio = v;
                    }}
                  />
                  <p className="field-help">
                    {_ctx.profileForm.bio?.length || 0} / 500
                  </p>
                </ElFormItem>
                <ElFormItem label="网站">
                  <ElInput
                    modelValue={_ctx.profileForm.website}
                    onUpdateModelValue={(v) => {
                      _ctx.profileForm.website = v;
                    }}
                    placeholder="https://example.com"
                  />
                </ElFormItem>
                <div className="account-social-fields">
                  {[
                    ["twitter_x", "Twitter / X"],
                    ["threads", "Threads"],
                    ["huggingface", "Hugging Face"],
                  ].map(([key, label]) => (
                    <ElFormItem key={key} label={label}>
                      <ElInput
                        modelValue={_ctx.profileForm.social_media[key]}
                        onUpdateModelValue={(v) => {
                          _ctx.profileForm.social_media[key] = v;
                        }}
                        placeholder={label + " 用户名"}
                      />
                    </ElFormItem>
                  ))}
                </div>
                <ElButton
                  type="primary"
                  onClick={_ctx.updateProfile}
                  disabled={!_ctx.hasProfileChanges}
                >
                  保存资料
                </ElButton>
              </ElForm>
              <aside className="account-profile-aside">
                <section>
                  <h2>头像</h2>
                  <AvatarUpload
                    entityType="user"
                    entityName={_ctx.user?.username}
                    uploadFunction={_ctx.settingsAPI.uploadUserAvatar}
                    deleteFunction={_ctx.settingsAPI.deleteUserAvatar}
                    onUploaded={() => _ctx.authStore.refreshAvatar()}
                    onDeleted={() => _ctx.authStore.refreshAvatar()}
                  />
                </section>
                <section>
                  <h2 id="my-organizations" tabIndex={-1}>
                    我的组织
                  </h2>
                  {_ctx.userOrgs.length ? (
                    _ctx.userOrgs.map((org) => (
                      <div className="account-organization" key={org.name}>
                        <a href={"/organizations/" + org.name}>{org.name}</a>
                        <span>
                          {{
                            "super-admin": "超级管理员",
                            admin: "管理员",
                            member: "成员",
                          }[org.role || org.roleInOrg] ||
                            org.role ||
                            org.roleInOrg}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="field-help">暂无组织</p>
                  )}
                </section>
                <section className="account-github">
                  <ElForm labelPosition="top">
                    <ElFormItem label="GitHub">
                      <ElInput
                        modelValue={_ctx.profileForm.social_media.github}
                        onUpdateModelValue={(v) => {
                          _ctx.profileForm.social_media.github = v;
                        }}
                        placeholder="GitHub 用户名"
                      />
                    </ElFormItem>
                  </ElForm>
                </section>
              </aside>
            </div>
          </ElTabPane>
          <ElTabPane label="外部令牌" name="external-tokens">
            <section className="account-external-tokens">
              <h2>外部回退源令牌</h2>
              <p className="account-token-help">
                使用你自己的令牌访问外部来源的私有仓库。
              </p>
              {!_ctx.availableSources.length && (
                <p className="account-token-help">暂无可用的回退源。</p>
              )}
              {_ctx.availableSources.map((source) => (
                <div key={source.url} className="account-token-row">
                  <div>
                    <strong>{source.name}</strong>
                    <small>{source.url}</small>
                  </div>
                  <ElButton
                    onClick={() =>
                      _ctx.hasTokenForSource(source.url)
                        ? _ctx.startEditToken(source)
                        : _ctx.startAddToken(source)
                    }
                  >
                    {_ctx.hasTokenForSource(source.url)
                      ? "编辑令牌"
                      : "添加令牌"}
                  </ElButton>
                </div>
              ))}
              {!!_ctx.externalTokens.length && (
                <section className="account-active-tokens">
                  <h2>已配置的令牌</h2>
                  {_ctx.externalTokens.map((token, index) => (
                    <div key={index} className="account-token-row">
                      <div>
                        <strong>{_ctx.getSourceName(token.url)}</strong>
                        <small>{token.url}</small>
                        <code>
                          {token.token ? _ctx.maskToken(token.token) : "***"}
                        </code>
                      </div>
                      <div className="account-token-actions">
                        <ElButton
                          text
                          onClick={() =>
                            _ctx.startEditToken({ url: token.url })
                          }
                        >
                          编辑
                        </ElButton>
                        <ElButton
                          text
                          onClick={() =>
                            _ctx.handleDeleteExternalToken(token.url)
                          }
                        >
                          删除
                        </ElButton>
                      </div>
                    </div>
                  ))}
                </section>
              )}
            </section>
          </ElTabPane>
          <ElTabPane label="API 令牌" name="tokens">
            <section className="account-api-tokens">
              {_ctx.newToken ? (
                <div className="account-created-token">
                  <div className="account-created-token-heading">
                    <h2 tabIndex={-1} ref={focusTokenHeading}>
                      新令牌已创建
                    </h2>
                    <ElButton size="small" text onClick={finishTokenCreation}>
                      完成
                    </ElButton>
                  </div>
                  <p>请立即复制并保存令牌，此后将无法再次查看。</p>
                  <div className="account-token-credential">
                    <ElInput
                      aria-label="新 API 令牌"
                      value={_ctx.newToken.value}
                      readonly
                      onFocus={(event) => event.target.select()}
                    />
                    <ElButton type="primary" onClick={_ctx.copyToken}>
                      复制令牌
                    </ElButton>
                  </div>
                </div>
              ) : (
                <>
                  <h2>新建令牌</h2>
                  <form
                    className="account-token-create"
                    onSubmit={_ctx.handleCreateToken}
                  >
                    <div className="account-token-name">
                      <label htmlFor="api-token-name">令牌名称</label>
                      <ElInput
                        id="api-token-name"
                        modelValue={_ctx.newTokenName}
                        onUpdateModelValue={(value) => {
                          _ctx.newTokenName = value;
                        }}
                        placeholder="例如：my-laptop"
                      />
                    </div>
                    <ElButton
                      type="primary"
                      nativeType="submit"
                      loading={_ctx.creatingToken}
                    >
                      创建令牌
                    </ElButton>
                  </form>
                </>
              )}
              <section
                className="account-active-tokens"
                aria-busy={_ctx.loadingTokens}
              >
                <h2>有效令牌</h2>
                {_ctx.tokenLoadError && (
                  <p className="account-token-help" role="alert">
                    无法加载令牌列表。
                    <ElButton text size="small" onClick={_ctx.loadTokens}>
                      重试
                    </ElButton>
                  </p>
                )}
                {_ctx.tokens.map((token) => (
                  <div key={token.id} className="account-token-row">
                    <div>
                      <strong>{token.name}</strong>
                      <small>创建于 {_ctx.formatDate(token.created_at)}</small>
                    </div>
                    <ElButton
                      type="danger"
                      size="small"
                      disabled={_ctx.revokingToken !== null}
                      aria-label={`撤销 ${token.name}`}
                      onClick={() => _ctx.handleRevokeToken(token.id)}
                    >
                      撤销
                    </ElButton>
                  </div>
                ))}
                {_ctx.loadingTokens && !_ctx.tokens.length && (
                  <p className="account-token-help" role="status">
                    正在加载令牌…
                  </p>
                )}
                {!_ctx.loadingTokens &&
                  !_ctx.tokenLoadError &&
                  !_ctx.tokens.length && (
                    <p className="account-token-help">暂无有效令牌</p>
                  )}
              </section>
            </section>
          </ElTabPane>
          <ElTabPane label="播放偏好" name="playback">
            <PlaybackPreferences user={_ctx.user} />
          </ElTabPane>
        </ElTabs>
      </div>
    </>
  );
});

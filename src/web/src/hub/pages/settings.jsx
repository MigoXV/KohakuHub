import { Button, ListRow, Loading, Tabs } from "@eacsu/mina-ui";

import { showMessage, dialogs, FormField, ModelInput } from "@shared/ui";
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
const { ElForm, ElSwitch } = UI;
import { useAuthStore } from "@/stores/auth";
import { authAPI, settingsAPI } from "@/utils/api";
import { copyToClipboard } from "@/utils/clipboard";
import {
  getExternalTokens,
  addExternalToken,
  removeExternalToken,
} from "@/utils/externalTokens";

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
    <section
      className="account-playback-preferences"
      aria-label="数据集音频预览"
    >
      <div className="account-playback-option">
        <div>
          <strong id="dataset-opus-label">优先使用 Opus</strong>
          <p id="dataset-opus-help">
            压缩支持的预览音频以节省流量，从下一次播放生效。
          </p>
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
    // Wait until the closing mobile drawer has restored its own trigger.
    let frame;
    function focusSection() {
      if (document.querySelector('.mi-drawer[data-state="closed"]')) {
        frame = requestAnimationFrame(focusSection);
        return;
      }
      frame = requestAnimationFrame(() => {
        const heading = document.getElementById("my-organizations");
        if (!heading) return;
        pending.current = false;
        heading.scrollIntoView({ block: "start" });
        heading.focus({ preventScroll: true });
      });
    }
    frame = requestAnimationFrame(focusSection);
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
      showMessage.success("资料已保存");
      // Refresh user data
      await authStore.fetchUserInfo();
      // Update form with latest data
      loadUserProfile();
    } catch (err) {
      console.error("Failed to update profile:", err);
      showMessage.error(
        err.response?.data?.detail || "Failed to update profile",
      );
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
      showMessage.warning("请输入令牌名称");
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
      showMessage.error("令牌创建失败，请重试");
    } finally {
      creatingToken.value = false;
    }
  }
  async function handleRevokeToken(id) {
    if (revokingToken.value !== null) return;
    revokingToken.value = id;
    try {
      await dialogs.confirm(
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
      showMessage.success("令牌已撤销");
    } catch (err) {
      if (err !== "cancel") {
        showMessage.error("令牌撤销失败，请重试");
      }
    } finally {
      revokingToken.value = null;
    }
  }
  async function copyToken() {
    if (!newToken.value) return;
    const success = await copyToClipboard(newToken.value.value);
    if (success) {
      showMessage.success("令牌已复制");
    } else {
      showMessage.error("复制失败，请选中令牌手动复制");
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
    const { value: token } = await dialogs.prompt(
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
        showMessage.success(`Token added for ${source.name}`);
      } catch (err) {
        console.error("Failed to add external token:", err);
        showMessage.error("Failed to add token");
      }
    }
  }
  async function startEditToken(source) {
    const existing = externalTokens.value.find((t) => t.url === source.url);
    const { value: token } = await dialogs.prompt(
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
        showMessage.success("Token updated");
      } catch (err) {
        console.error("Failed to update external token:", err);
        showMessage.error("Failed to update token");
      }
    }
  }
  async function handleDeleteExternalToken(url) {
    try {
      await dialogs.confirm(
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
      showMessage.success("Token removed");
    } catch (err) {
      if (err !== "cancel") {
        showMessage.error("Failed to delete token");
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
      get showMessage() {
        return showMessage;
      },
      get dialogs() {
        return dialogs;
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
        <Tabs
          label="账户设置"
          value={_ctx.activeTab}
          onValueChange={($event) => {
            _ctx.activeTab = $event;
          }}
          items={[
            {
              label: "个人资料",
              value: "profile",
              content: (
                <>
                  <div className="account-profile-grid">
                    <ElForm
                      labelPosition="top"
                      className="account-profile-form"
                    >
                      <div className="account-identity-fields">
                        <FormField label="用户名">
                          <ModelInput
                            value={_ctx.user?.username || ""}
                            readonly
                          />
                        </FormField>
                        <FormField
                          label={
                            "邮箱 · " +
                            (_ctx.user?.email_verified ? "已验证" : "未验证")
                          }
                        >
                          <ModelInput
                            value={_ctx.profileForm.email}
                            onValueChange={(v) => {
                              _ctx.profileForm.email = v;
                            }}
                          />
                        </FormField>
                      </div>
                      <FormField label="姓名">
                        <ModelInput
                          value={_ctx.profileForm.full_name}
                          onValueChange={(v) => {
                            _ctx.profileForm.full_name = v;
                          }}
                        />
                      </FormField>
                      <FormField label="简介">
                        <ModelInput
                          type="textarea"
                          rows={3}
                          maxlength="500"
                          value={_ctx.profileForm.bio}
                          onValueChange={(v) => {
                            _ctx.profileForm.bio = v;
                          }}
                        />
                        <p className="field-help">
                          {_ctx.profileForm.bio?.length || 0} / 500
                        </p>
                      </FormField>
                      <FormField label="网站">
                        <ModelInput
                          value={_ctx.profileForm.website}
                          onValueChange={(v) => {
                            _ctx.profileForm.website = v;
                          }}
                          placeholder="https://example.com"
                        />
                      </FormField>
                      <div className="account-social-fields">
                        {[
                          ["twitter_x", "Twitter / X"],
                          ["threads", "Threads"],
                          ["huggingface", "Hugging Face"],
                        ].map(([key, label]) => (
                          <FormField key={key} label={label}>
                            <ModelInput
                              value={_ctx.profileForm.social_media[key]}
                              onValueChange={(v) => {
                                _ctx.profileForm.social_media[key] = v;
                              }}
                              placeholder={label + " 用户名"}
                            />
                          </FormField>
                        ))}
                      </div>
                      <Button
                        variant="primary"
                        disabled={!_ctx.hasProfileChanges}
                        onClick={_ctx.updateProfile}
                      >
                        保存资料
                      </Button>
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
                            <ListRow
                              className="account-organization"
                              key={org.name}
                            >
                              <a href={"/organizations/" + org.name}>
                                {org.name}
                              </a>
                              <span>
                                {{
                                  "super-admin": "超级管理员",
                                  admin: "管理员",
                                  member: "成员",
                                }[org.role || org.roleInOrg] ||
                                  org.role ||
                                  org.roleInOrg}
                              </span>
                            </ListRow>
                          ))
                        ) : (
                          <p className="field-help">暂无组织</p>
                        )}
                      </section>
                      <section className="account-github">
                        <ElForm labelPosition="top">
                          <FormField label="GitHub">
                            <ModelInput
                              value={_ctx.profileForm.social_media.github}
                              onValueChange={(v) => {
                                _ctx.profileForm.social_media.github = v;
                              }}
                              placeholder="GitHub 用户名"
                            />
                          </FormField>
                        </ElForm>
                      </section>
                    </aside>
                  </div>
                </>
              ),
            },
            {
              label: "外部令牌",
              value: "external-tokens",
              content: (
                <>
                  <section className="account-external-tokens">
                    <h2>外部回退源令牌</h2>
                    <p className="account-token-help">
                      使用你自己的令牌访问外部来源的私有仓库。
                    </p>
                    {!_ctx.availableSources.length && (
                      <p className="account-token-help">暂无可用的回退源。</p>
                    )}
                    {_ctx.availableSources.map((source) => (
                      <ListRow key={source.url} className="account-token-row">
                        <div>
                          <strong>{source.name}</strong>
                          <small>{source.url}</small>
                        </div>
                        <Button
                          onClick={() =>
                            _ctx.hasTokenForSource(source.url)
                              ? _ctx.startEditToken(source)
                              : _ctx.startAddToken(source)
                          }
                        >
                          {_ctx.hasTokenForSource(source.url)
                            ? "编辑令牌"
                            : "添加令牌"}
                        </Button>
                      </ListRow>
                    ))}
                    {!!_ctx.externalTokens.length && (
                      <section className="account-active-tokens">
                        <h2>已配置的令牌</h2>
                        {_ctx.externalTokens.map((token, index) => (
                          <ListRow key={index} className="account-token-row">
                            <div>
                              <strong>{_ctx.getSourceName(token.url)}</strong>
                              <small>{token.url}</small>
                              <code>
                                {token.token
                                  ? _ctx.maskToken(token.token)
                                  : "***"}
                              </code>
                            </div>
                            <div className="account-token-actions">
                              <Button
                                variant="ghost"
                                onClick={() =>
                                  _ctx.startEditToken({ url: token.url })
                                }
                              >
                                编辑
                              </Button>
                              <Button
                                variant="ghost"
                                onClick={() =>
                                  _ctx.handleDeleteExternalToken(token.url)
                                }
                              >
                                删除
                              </Button>
                            </div>
                          </ListRow>
                        ))}
                      </section>
                    )}
                  </section>
                </>
              ),
            },
            {
              label: "API 令牌",
              value: "tokens",
              content: (
                <>
                  <section className="account-api-tokens">
                    {_ctx.newToken ? (
                      <div className="account-created-token">
                        <div className="account-created-token-heading">
                          <h2 tabIndex={-1} ref={focusTokenHeading}>
                            新令牌已创建
                          </h2>
                          <Button
                            variant="ghost"
                            data-size={"small"}
                            onClick={finishTokenCreation}
                          >
                            完成
                          </Button>
                        </div>
                        <p>请立即复制并保存令牌，此后将无法再次查看。</p>
                        <div className="account-token-credential">
                          <ModelInput
                            aria-label="新 API 令牌"
                            value={_ctx.newToken.value}
                            readonly
                            onFocus={(event) => event.target.select()}
                          />
                          <Button variant="primary" onClick={_ctx.copyToken}>
                            复制令牌
                          </Button>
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
                            <ModelInput
                              id="api-token-name"
                              value={_ctx.newTokenName}
                              onValueChange={(value) => {
                                _ctx.newTokenName = value;
                              }}
                              placeholder="例如：my-laptop"
                            />
                          </div>
                          <Button
                            variant="primary"
                            type={"submit"}
                            aria-busy={!!_ctx.creatingToken}
                            disabled={_ctx.creatingToken}
                          >
                            {_ctx.creatingToken && <Loading label="" />}
                            创建令牌
                          </Button>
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
                          <Button
                            variant="ghost"
                            data-size={"small"}
                            onClick={_ctx.loadTokens}
                          >
                            重试
                          </Button>
                        </p>
                      )}
                      {_ctx.tokens.map((token) => (
                        <ListRow key={token.id} className="account-token-row">
                          <div>
                            <strong>{token.name}</strong>
                            <small>
                              创建于 {_ctx.formatDate(token.created_at)}
                            </small>
                          </div>
                          <Button
                            data-tone="danger"
                            data-size={"small"}
                            disabled={_ctx.revokingToken !== null}
                            aria-label={`撤销 ${token.name}`}
                            onClick={() => _ctx.handleRevokeToken(token.id)}
                          >
                            撤销
                          </Button>
                        </ListRow>
                      ))}
                      {_ctx.loadingTokens && !_ctx.tokens.length && (
                        <p className={"account-token-help"}>
                          <Loading label="正在加载令牌…" />
                        </p>
                      )}
                      {!_ctx.loadingTokens &&
                        !_ctx.tokenLoadError &&
                        !_ctx.tokens.length && (
                          <p className="account-token-help">暂无有效令牌</p>
                        )}
                    </section>
                  </section>
                </>
              ),
            },
            {
              label: "播放偏好",
              value: "playback",
              content: (
                <>
                  <PlaybackPreferences user={_ctx.user} />
                </>
              ),
            },
          ]}
        />
      </div>
    </>
  );
});

import { Button, Loading, Tabs } from "@eacsu/mina-ui";

import {
  showMessage,
  dialogs,
  FormField,
  ModelInput,
  NumericField,
} from "@shared/ui";
import { RepositorySubpageHeader } from "@/components/repo/RepositoryHeader";
import {
  view,
  bindings,
  cell,
  derived,
  classes,
  display,
  each,
} from "@shared/state";
import * as UI from "@shared/ui";
const { ElForm, ElIcon, ElRadioGroup, ElRadio, ElProgress } = UI;
import { repoAPI, settingsAPI, validationAPI, quotaAPI } from "@/utils/api";

import { useAuthStore } from "@/stores/auth";
import "./settings.css";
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
  const repoInfo = cell(null);
  const settings = cell({
    private: false,
  });
  const moveToRepo = cell("");
  const moveToRepoValidation = cell({
    checking: false,
    available: null,
    message: "",
  });
  const newBranch = cell({
    name: "",
    revision: "",
  });
  const newTag = cell({
    name: "",
    revision: "",
    message: "",
  });
  const quotaInfo = cell(null);
  const quotaSettings = cell({
    mode: "inherit",
    // "inherit" or "custom"
    quota_gb: 0,
  });
  const recalculating = cell(false);
  const savingQuota = cell(false);
  const lfsSettings = cell(null);
  const savingLfs = cell(false);
  const repoId = derived(
    () => `${route.params.namespace}/${route.params.name}`,
  );
  const repoType = derived(() => route.params.type);
  const maxQuotaBytes = derived(() => {
    if (!quotaInfo.value) return 0;
    // If namespace has unlimited quota, allow any value
    if (quotaInfo.value.namespace_available_bytes === null) {
      return Number.MAX_SAFE_INTEGER / 1000 ** 3; // Very large GB value
    }
    // Add back current repo quota if it exists (we're replacing it)
    let available = quotaInfo.value.namespace_available_bytes;
    if (quotaInfo.value.quota_bytes !== null) {
      available += quotaInfo.value.quota_bytes;
    }
    return available;
  });
  const maxQuotaGB = derived(() => {
    return Math.floor((maxQuotaBytes.value / 1000 ** 3) * 100) / 100;
  });
  async function loadRepoInfo() {
    try {
      const { data } = await repoAPI.getInfo(
        repoType.value,
        route.params.namespace,
        route.params.name,
      );
      repoInfo.value = data;
      settings.value.private = data.private || false;
      moveToRepo.value = repoId.value;
    } catch (err) {
      console.error("Failed to load repo info:", err);
      showMessage.error("Failed to load repository information");
    }
  }
  async function saveGeneralSettings() {
    try {
      await settingsAPI.updateRepoSettings(
        repoType.value,
        route.params.namespace,
        route.params.name,
        {
          private: settings.value.private,
        },
      );
      repoInfo.value = { ...repoInfo.value, private: settings.value.private };
      showMessage.success("设置已保存");
    } catch (err) {
      console.error("Failed to update settings:", err);
      showMessage.error("Failed to update settings");
    }
  }
  let validateTimeout = null;
  async function handleMoveToRepoChange() {
    // Clear previous timeout
    if (validateTimeout) {
      clearTimeout(validateTimeout);
    }
    const newRepoId = moveToRepo.value.trim();

    // Reset validation state
    moveToRepoValidation.value = {
      checking: false,
      available: null,
      message: "",
    };
    if (!newRepoId) {
      return;
    }

    // Normalize and check if same as current
    const normalizedCurrent = repoId.value.toLowerCase();
    const normalizedNew = newRepoId.toLowerCase();
    if (normalizedCurrent === normalizedNew) {
      moveToRepoValidation.value = {
        checking: false,
        available: false,
        message: "New repository ID is the same as current ID",
      };
      return;
    }

    // Check format
    if (!newRepoId.includes("/")) {
      moveToRepoValidation.value = {
        checking: false,
        available: false,
        message: "Repository ID must be in format: namespace/name",
      };
      return;
    }

    // Debounce validation API call
    validateTimeout = setTimeout(async () => {
      moveToRepoValidation.value.checking = true;
      try {
        const [namespace, name] = newRepoId.split("/");
        const { data } = await validationAPI.checkName({
          name: name,
          namespace: namespace,
          type: repoType.value,
        });
        moveToRepoValidation.value = {
          checking: false,
          available: data.available,
          message: data.message,
        };
      } catch (err) {
        console.error("Name validation failed:", err);
        moveToRepoValidation.value = {
          checking: false,
          available: false,
          message: "Failed to validate name",
        };
      }
    }, 500); // 500ms debounce
  }
  async function handleMoveRepo() {
    if (!moveToRepo.value) {
      showMessage.warning("Please enter a new repository ID");
      return;
    }

    // Normalize repository IDs for comparison (lowercase, trim)
    const normalizedCurrent = repoId.value.toLowerCase().trim();
    const normalizedNew = moveToRepo.value.toLowerCase().trim();
    if (normalizedCurrent === normalizedNew) {
      showMessage.warning("New repository ID is the same as current ID");
      return;
    }
    try {
      await dialogs.confirm(
        `This will move the repository to ${moveToRepo.value}. Old links will redirect to the new location. Continue?`,
        "移动仓库",
        {
          type: "warning",
          confirmButtonText: "Move",
          cancelButtonText: "取消",
        },
      );
      await settingsAPI.moveRepo({
        fromRepo: repoId.value,
        toRepo: moveToRepo.value,
        type: repoType.value,
      });
      showMessage.success("Repository moved successfully");

      // Redirect to new location
      const [newNamespace, newName] = moveToRepo.value.split("/");
      router.push(`/${repoType.value}s/${newNamespace}/${newName}`);
    } catch (err) {
      if (err !== "cancel") {
        console.error("Failed to move repository:", err);
        const errorMsg =
          err.response?.data?.detail?.error || "Failed to move repository";
        showMessage.error(errorMsg);
      }
    }
  }
  async function handleSquashRepo() {
    try {
      await dialogs.confirm(
        `This will clear all commit history for ${repoId.value} and optimize storage. Only the current state will be preserved. This action cannot be undone!`,
        "清除历史",
        {
          type: "warning",
          confirmButtonText: "Squash",
          cancelButtonText: "取消",
        },
      );

      // Second confirmation
      await dialogs.prompt(
        `Please type the repository name "${route.params.name}" to confirm`,
        "Confirm Squash",
        {
          confirmButtonText: "Squash",
          cancelButtonText: "取消",
          inputPattern: new RegExp(`^${route.params.name}$`),
          inputErrorMessage: "Repository name does not match",
        },
      );
      const loading = showMessage({
        message: "Squashing repository... This may take a few minutes.",
        type: "info",
        duration: 0,
      });
      try {
        await settingsAPI.squashRepo({
          repo: repoId.value,
          type: repoType.value,
        });
        loading.close();
        showMessage.success("Repository squashed successfully");

        // Reload page to show updated state
        setTimeout(() => {
          window.location.reload();
        }, 1000);
      } catch (err) {
        loading.close();
        throw err;
      }
    } catch (err) {
      if (err !== "cancel" && err !== "close") {
        console.error("Failed to squash repository:", err);
        const errorMsg =
          err.response?.data?.detail?.error || "Failed to squash repository";
        showMessage.error(errorMsg);
      }
    }
  }
  async function handleDeleteRepo() {
    try {
      await dialogs.confirm(
        `Are you sure you want to delete ${repoId.value}? This action cannot be undone!`,
        "删除仓库",
        {
          type: "error",
          confirmButtonText: "删除",
          cancelButtonText: "取消",
        },
      );

      // Second confirmation
      await dialogs.prompt(
        `Please type the repository name "${route.params.name}" to confirm`,
        "Confirm Deletion",
        {
          confirmButtonText: "删除",
          cancelButtonText: "取消",
          inputPattern: new RegExp(`^${route.params.name}$`),
          inputErrorMessage: "Repository name does not match",
        },
      );
      await repoAPI.delete({
        type: repoType.value,
        name: route.params.name,
        organization: route.params.namespace,
      });
      showMessage.success("Repository deleted successfully");
      router.push("/");
    } catch (err) {
      if (err !== "cancel" && err !== "close") {
        console.error("Failed to delete repository:", err);
        showMessage.error("Failed to delete repository");
      }
    }
  }
  async function handleCreateBranch() {
    if (!newBranch.value.name) {
      showMessage.warning("Please enter a branch name");
      return;
    }
    try {
      await settingsAPI.createBranch(
        repoType.value,
        route.params.namespace,
        route.params.name,
        {
          branch: newBranch.value.name,
          revision: newBranch.value.revision || undefined,
        },
      );
      showMessage.success(
        `Branch '${newBranch.value.name}' created successfully`,
      );
      newBranch.value = {
        name: "",
        revision: "",
      };
    } catch (err) {
      console.error("Failed to create branch:", err);
      showMessage.error("Failed to create branch");
    }
  }
  async function handleCreateTag() {
    if (!newTag.value.name) {
      showMessage.warning("Please enter a tag name");
      return;
    }
    try {
      await settingsAPI.createTag(
        repoType.value,
        route.params.namespace,
        route.params.name,
        {
          tag: newTag.value.name,
          revision: newTag.value.revision || undefined,
          message: newTag.value.message || undefined,
        },
      );
      showMessage.success(`Tag '${newTag.value.name}' created successfully`);
      newTag.value = {
        name: "",
        revision: "",
        message: "",
      };
    } catch (err) {
      console.error("Failed to create tag:", err);
      showMessage.error("Failed to create tag");
    }
  }
  async function loadQuotaInfo() {
    try {
      const { data } = await quotaAPI.getRepoQuota(
        repoType.value,
        route.params.namespace,
        route.params.name,
      );
      quotaInfo.value = data;

      // Set initial quota settings based on current quota
      if (data.quota_bytes === null) {
        quotaSettings.value.mode = "inherit";
        quotaSettings.value.quota_gb = 0;
      } else {
        quotaSettings.value.mode = "custom";
        quotaSettings.value.quota_gb =
          Math.round((data.quota_bytes / 1000 ** 3) * 100) / 100;
      }
    } catch (err) {
      console.error("Failed to load quota info:", err);
      showMessage.error("Failed to load quota information");
    }
  }
  async function handleRecalculateStorage() {
    recalculating.value = true;
    try {
      const { data } = await quotaAPI.recalculateRepoStorage(
        repoType.value,
        route.params.namespace,
        route.params.name,
      );
      quotaInfo.value = data;
      showMessage.success("Storage recalculated successfully");
    } catch (err) {
      console.error("Failed to recalculate storage:", err);
      const errorMsg =
        err.response?.data?.detail?.error || "Failed to recalculate storage";
      showMessage.error(errorMsg);
    } finally {
      recalculating.value = false;
    }
  }
  async function saveQuotaSettings() {
    savingQuota.value = true;
    try {
      const quota_bytes =
        quotaSettings.value.mode === "inherit"
          ? null
          : Math.floor(quotaSettings.value.quota_gb * 1000 ** 3);
      const { data } = await quotaAPI.setRepoQuota(
        repoType.value,
        route.params.namespace,
        route.params.name,
        {
          quota_bytes,
        },
      );
      quotaInfo.value = data;
      showMessage.success("Quota settings saved successfully");
    } catch (err) {
      console.error("Failed to save quota settings:", err);
      const errorMsg =
        err.response?.data?.detail?.error || "Failed to save quota settings";
      showMessage.error(errorMsg);
    } finally {
      savingQuota.value = false;
    }
  }
  function formatSize(bytes) {
    if (!bytes || bytes === 0) return "0 B";
    if (bytes < 1000) return bytes + " B";
    if (bytes < 1000 * 1000) return (bytes / 1000).toFixed(1) + " KB";
    if (bytes < 1000 * 1000 * 1000)
      return (bytes / (1000 * 1000)).toFixed(1) + " MB";
    return (bytes / (1000 * 1000 * 1000)).toFixed(2) + " GB";
  }
  function getProgressColor(percentage) {
    if (percentage >= 90) return "var(--av-danger)";
    if (percentage >= 75) return "var(--av-warning)";
    return "var(--av-success)";
  }
  async function loadLfsSettings() {
    try {
      const { data } = await settingsAPI.getLfsSettings(
        repoType.value,
        route.params.namespace,
        route.params.name,
      );

      // Initialize local state from API response
      lfsSettings.value = {
        // Server defaults
        server_defaults: data.server_defaults,
        // Configured values
        lfs_threshold_bytes: data.lfs_threshold_bytes,
        lfs_keep_versions: data.lfs_keep_versions,
        lfs_suffix_rules: data.lfs_suffix_rules,
        // Effective values (for display)
        lfs_threshold_bytes_effective: data.lfs_threshold_bytes_effective,
        lfs_threshold_bytes_source: data.lfs_threshold_bytes_source,
        lfs_keep_versions_effective: data.lfs_keep_versions_effective,
        lfs_keep_versions_source: data.lfs_keep_versions_source,
        lfs_suffix_rules_effective: data.lfs_suffix_rules_effective,
        lfs_suffix_rules_source: data.lfs_suffix_rules_source,
        // UI state
        threshold_mode:
          data.lfs_threshold_bytes === null ? "server_default" : "custom",
        threshold_mb: data.lfs_threshold_bytes
          ? Math.round(data.lfs_threshold_bytes / (1000 * 1000))
          : 5,
        versions_mode:
          data.lfs_keep_versions === null ? "server_default" : "custom",
        keep_versions: data.lfs_keep_versions || 5,
        suffix_rules: data.lfs_suffix_rules || [],
      };
    } catch (err) {
      console.error("Failed to load LFS settings:", err);
      showMessage.error("Failed to load LFS settings");
    }
  }
  async function saveLfsSettings() {
    savingLfs.value = true;
    try {
      const payload = {};

      // Threshold
      if (lfsSettings.value.threshold_mode === "custom") {
        payload.lfs_threshold_bytes =
          lfsSettings.value.threshold_mb * 1000 * 1000;
      } else {
        payload.lfs_threshold_bytes = null; // Use server default
      }

      // Keep versions
      if (lfsSettings.value.versions_mode === "custom") {
        payload.lfs_keep_versions = lfsSettings.value.keep_versions;
      } else {
        payload.lfs_keep_versions = null; // Use server default
      }

      // Suffix rules (filter out empty strings)
      const cleanedRules = lfsSettings.value.suffix_rules.filter(
        (r) => r && r.trim(),
      );
      payload.lfs_suffix_rules = cleanedRules.length > 0 ? cleanedRules : null;
      await settingsAPI.updateRepoSettings(
        repoType.value,
        route.params.namespace,
        route.params.name,
        payload,
      );
      showMessage.success("LFS settings saved successfully");

      // Reload to show updated effective values
      await loadLfsSettings();
    } catch (err) {
      console.error("Failed to save LFS settings:", err);
      const errorMsg =
        err.response?.data?.detail?.error || "Failed to save LFS settings";
      showMessage.error(errorMsg);
    } finally {
      savingLfs.value = false;
    }
  }
  function addSuffixRule() {
    lfsSettings.value.suffix_rules.push("");
  }
  function removeSuffixRule(index) {
    lfsSettings.value.suffix_rules.splice(index, 1);
  }
  __life.observe(
    () => activeTab.value,
    (newTab) => {
      if (newTab === "quota" && !quotaInfo.value) {
        loadQuotaInfo();
      }
      if (newTab === "lfs" && !lfsSettings.value) {
        loadLfsSettings();
      }
    },
  );
  __life.onMount(() => {
    if (!authStore.isAuthenticated) {
      showMessage.error("You must be logged in to access settings");
      router.push("/login");
      return;
    }
    loadRepoInfo();
    // Load quota info if starting on quota tab
    if (activeTab.value === "quota") {
      loadQuotaInfo();
    }
    // Load LFS settings if starting on LFS tab
    if (activeTab.value === "lfs") {
      loadLfsSettings();
    }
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
      get repoInfo() {
        return repoInfo;
      },
      get settings() {
        return settings;
      },
      get moveToRepo() {
        return moveToRepo;
      },
      get moveToRepoValidation() {
        return moveToRepoValidation;
      },
      get newBranch() {
        return newBranch;
      },
      get newTag() {
        return newTag;
      },
      get quotaInfo() {
        return quotaInfo;
      },
      get quotaSettings() {
        return quotaSettings;
      },
      get recalculating() {
        return recalculating;
      },
      get savingQuota() {
        return savingQuota;
      },
      get lfsSettings() {
        return lfsSettings;
      },
      get savingLfs() {
        return savingLfs;
      },
      get repoId() {
        return repoId;
      },
      get repoType() {
        return repoType;
      },
      get maxQuotaBytes() {
        return maxQuotaBytes;
      },
      get maxQuotaGB() {
        return maxQuotaGB;
      },
      get loadRepoInfo() {
        return loadRepoInfo;
      },
      get saveGeneralSettings() {
        return saveGeneralSettings;
      },
      get validateTimeout() {
        return validateTimeout;
      },
      set validateTimeout(value) {
        validateTimeout = value;
      },
      get handleMoveToRepoChange() {
        return handleMoveToRepoChange;
      },
      get handleMoveRepo() {
        return handleMoveRepo;
      },
      get handleSquashRepo() {
        return handleSquashRepo;
      },
      get handleDeleteRepo() {
        return handleDeleteRepo;
      },
      get handleCreateBranch() {
        return handleCreateBranch;
      },
      get handleCreateTag() {
        return handleCreateTag;
      },
      get loadQuotaInfo() {
        return loadQuotaInfo;
      },
      get handleRecalculateStorage() {
        return handleRecalculateStorage;
      },
      get saveQuotaSettings() {
        return saveQuotaSettings;
      },
      get formatSize() {
        return formatSize;
      },
      get getProgressColor() {
        return getProgressColor;
      },
      get loadLfsSettings() {
        return loadLfsSettings;
      },
      get saveLfsSettings() {
        return saveLfsSettings;
      },
      get addSuffixRule() {
        return addSuffixRule;
      },
      get removeSuffixRule() {
        return removeSuffixRule;
      },
      get repoAPI() {
        return repoAPI;
      },
      get settingsAPI() {
        return settingsAPI;
      },
      get validationAPI() {
        return validationAPI;
      },
      get quotaAPI() {
        return quotaAPI;
      },
      get showMessage() {
        return showMessage;
      },
      get dialogs() {
        return dialogs;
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
      <div
        data-rabf00068={""}
        className={classes("container-main repo-page-reading repo-settings")}
      >
        <RepositorySubpageHeader
          type={_ctx.repoType}
          namespace={_ctx.route.params.namespace}
          name={_ctx.route.params.name}
          info={_ctx.repoInfo}
          tab="settings"
        />
        <h1 className="sr-only">仓库设置</h1>
        <Tabs
          label="仓库设置"
          value={_ctx.activeTab}
          onValueChange={($event) => {
            _ctx.activeTab = $event;
          }}
          items={[
            {
              label: "常规",
              value: "general",
              content: (
                <>
                  <div className="repo-general-settings">
                    <section>
                      <h2>仓库可见性</h2>
                      <ElRadioGroup
                        className="settings-visibility"
                        modelValue={_ctx.settings.private}
                        onUpdateModelValue={(v) => {
                          _ctx.settings.private = v;
                        }}
                      >
                        <ElRadio value={false}>
                          <span>
                            公开<small>任何人都可以查看此仓库。</small>
                          </span>
                        </ElRadio>
                        <ElRadio value={true}>
                          <span>
                            私有<small>仅你和协作者可以查看此仓库。</small>
                          </span>
                        </ElRadio>
                      </ElRadioGroup>
                      <Button
                        variant="primary"
                        onClick={_ctx.saveGeneralSettings}
                      >
                        保存更改
                      </Button>
                    </section>
                    <section>
                      <h2>移动或重命名仓库</h2>
                      <p>移动仓库后，旧 URL 会重定向至新地址。</p>
                      <ElForm labelPosition="top">
                        <FormField
                          label="新仓库 ID（命名空间/名称）"
                          error={
                            _ctx.moveToRepoValidation.available === false
                              ? _ctx.moveToRepoValidation.message
                              : undefined
                          }
                        >
                          <ModelInput
                            value={_ctx.moveToRepo}
                            onValueChange={(v) => {
                              _ctx.moveToRepo = v;
                            }}
                            onInput={_ctx.handleMoveToRepoChange}
                            aria-label="新仓库 ID"
                          />
                        </FormField>
                        <Button
                          disabled={
                            _ctx.moveToRepoValidation.available !== true
                          }
                          onClick={_ctx.handleMoveRepo}
                        >
                          移动仓库
                        </Button>
                      </ElForm>
                    </section>
                    <section className="repo-danger-section">
                      <h2>危险操作</h2>
                      <div className="repo-danger-grid">
                        <div>
                          <h3>清除仓库历史</h3>
                          <p>
                            清除全部提交历史和旧版本，仅保留当前状态。此操作不可撤销。
                          </p>
                          <Button
                            data-tone="danger"
                            onClick={_ctx.handleSquashRepo}
                          >
                            清除历史
                          </Button>
                        </div>
                        <div>
                          <h3>删除此仓库</h3>
                          <p>永久删除此仓库。此操作不可撤销。</p>
                          <Button
                            data-tone="danger"
                            onClick={_ctx.handleDeleteRepo}
                          >
                            删除仓库
                          </Button>
                        </div>
                      </div>
                    </section>
                  </div>
                </>
              ),
            },
            {
              label: "分支与标签",
              value: "branches",
              content: (
                <>
                  <div
                    data-rabf00068={""}
                    className={classes("max-w-2xl space-y-6")}
                  >
                    <div data-rabf00068={""} className={classes("card")}>
                      <h2
                        data-rabf00068={""}
                        className={classes("text-xl font-semibold mb-4")}
                      >
                        {"Branches"}
                      </h2>
                      <div data-rabf00068={""} className={classes("mb-6")}>
                        <h3
                          data-rabf00068={""}
                          className={classes("font-medium mb-3")}
                        >
                          {"新建分支"}
                        </h3>
                        <ElForm data-rabf00068={""} inline={true}>
                          <FormField data-rabf00068={""} label={"分支名称"}>
                            <ModelInput
                              data-rabf00068={""}
                              value={_ctx.newBranch.name ?? undefined}
                              onValueChange={($event) => {
                                _ctx.newBranch.name = $event;
                              }}
                              placeholder={"my-feature-branch"}
                            />
                          </FormField>
                          <FormField data-rabf00068={""} label={"起始版本"}>
                            <ModelInput
                              data-rabf00068={""}
                              value={_ctx.newBranch.revision ?? undefined}
                              onValueChange={($event) => {
                                _ctx.newBranch.revision = $event;
                              }}
                              placeholder={"main (default)"}
                            />
                          </FormField>
                          <Button
                            variant="primary"
                            data-rabf00068={""}
                            onClick={_ctx.handleCreateBranch}
                          >
                            {" 创建分支 "}
                          </Button>
                        </ElForm>
                      </div>
                    </div>
                    <div data-rabf00068={""} className={classes("card")}>
                      <h2
                        data-rabf00068={""}
                        className={classes("text-xl font-semibold mb-4")}
                      >
                        {"Tags"}
                      </h2>
                      <div data-rabf00068={""} className={classes("mb-6")}>
                        <h3
                          data-rabf00068={""}
                          className={classes("font-medium mb-3")}
                        >
                          {"新建标签"}
                        </h3>
                        <ElForm data-rabf00068={""} labelPosition={"top"}>
                          <FormField data-rabf00068={""} label={"标签名称"}>
                            <ModelInput
                              data-rabf00068={""}
                              value={_ctx.newTag.name ?? undefined}
                              onValueChange={($event) => {
                                _ctx.newTag.name = $event;
                              }}
                              placeholder={"v1.0.0"}
                            />
                          </FormField>
                          <FormField
                            data-rabf00068={""}
                            label={"起始版本（选填）"}
                          >
                            <ModelInput
                              data-rabf00068={""}
                              value={_ctx.newTag.revision ?? undefined}
                              onValueChange={($event) => {
                                _ctx.newTag.revision = $event;
                              }}
                              placeholder={"main (default)"}
                            />
                          </FormField>
                          <FormField data-rabf00068={""} label={"说明（选填）"}>
                            <ModelInput
                              data-rabf00068={""}
                              value={_ctx.newTag.message ?? undefined}
                              onValueChange={($event) => {
                                _ctx.newTag.message = $event;
                              }}
                              type={"textarea"}
                              placeholder={"Release notes..."}
                            />
                          </FormField>
                          <Button
                            variant="primary"
                            data-rabf00068={""}
                            onClick={_ctx.handleCreateTag}
                          >
                            {" 创建标签 "}
                          </Button>
                        </ElForm>
                      </div>
                    </div>
                  </div>
                </>
              ),
            },
            {
              label: "LFS 设置",
              value: "lfs",
              content: (
                <>
                  <div
                    data-rabf00068={""}
                    className={classes("max-w-2xl space-y-6")}
                  >
                    <div data-rabf00068={""} className={classes("card")}>
                      <h2
                        data-rabf00068={""}
                        className={classes("text-xl font-semibold mb-4")}
                      >
                        {"LFS 阈值"}
                      </h2>
                      <p
                        data-rabf00068={""}
                        className={classes(
                          "text-sm text-muted dark:text-muted mb-4",
                        )}
                      >
                        {
                          " Files larger than this size will be stored using Git LFS (Large File Storage). This setting affects upload performance and storage deduplication. "
                        }
                      </p>
                      {_ctx.lfsSettings ? (
                        <div
                          data-rabf00068={""}
                          className={classes("space-y-4")}
                        >
                          <ElForm data-rabf00068={""} labelPosition={"top"}>
                            <FormField
                              data-rabf00068={""}
                              label={"Threshold Mode"}
                            >
                              <ElRadioGroup
                                data-rabf00068={""}
                                modelValue={
                                  _ctx.lfsSettings.threshold_mode ?? undefined
                                }
                                onUpdateModelValue={($event) => {
                                  _ctx.lfsSettings.threshold_mode = $event;
                                }}
                              >
                                <div
                                  data-rabf00068={""}
                                  className={classes("space-y-2")}
                                >
                                  <ElRadio
                                    data-rabf00068={""}
                                    label={"server_default"}
                                  >
                                    {" 使用服务器默认值 "}
                                    <span
                                      data-rabf00068={""}
                                      className={classes(
                                        "text-sm text-muted dark:text-muted",
                                      )}
                                    >
                                      {" ("}
                                      {display(
                                        _ctx.formatSize(
                                          _ctx.lfsSettings.server_defaults
                                            .lfs_threshold_bytes,
                                        ),
                                      )}
                                      {") "}
                                    </span>
                                  </ElRadio>
                                  <ElRadio data-rabf00068={""} label={"custom"}>
                                    {"自定义阈值"}
                                  </ElRadio>
                                </div>
                              </ElRadioGroup>
                            </FormField>
                            {_ctx.lfsSettings.threshold_mode === "custom" ? (
                              <FormField
                                data-rabf00068={""}
                                label={"Custom Threshold (MB)"}
                              >
                                <NumericField
                                  data-rabf00068={""}
                                  value={
                                    _ctx.lfsSettings.threshold_mb ?? undefined
                                  }
                                  onValueChange={($event) => {
                                    _ctx.lfsSettings.threshold_mb = $event;
                                  }}
                                  min={1}
                                  max={10000}
                                  step={1}
                                />
                                <div
                                  data-rabf00068={""}
                                  className={classes(
                                    "text-sm text-muted dark:text-muted mt-1",
                                  )}
                                >
                                  {
                                    " Minimum: 1 MB (recommended: 5-10 MB for ML models) "
                                  }
                                </div>
                              </FormField>
                            ) : null}
                            {_ctx.lfsSettings.lfs_threshold_bytes_effective ? (
                              <div
                                data-rabf00068={""}
                                className={classes(
                                  "text-sm text-muted dark:text-muted",
                                )}
                              >
                                <strong data-rabf00068={""}>
                                  {"Currently using:"}
                                </strong>

                                {display(
                                  _ctx.formatSize(
                                    _ctx.lfsSettings
                                      .lfs_threshold_bytes_effective,
                                  ),
                                )}
                                {" ("}
                                {display(
                                  _ctx.lfsSettings
                                    .lfs_threshold_bytes_source === "repository"
                                    ? "custom"
                                    : "server default",
                                )}
                                {") "}
                              </div>
                            ) : null}
                          </ElForm>
                        </div>
                      ) : null}
                    </div>
                    <div data-rabf00068={""} className={classes("card")}>
                      <h2
                        data-rabf00068={""}
                        className={classes("text-xl font-semibold mb-4")}
                      >
                        {"LFS 版本历史"}
                      </h2>
                      <p
                        data-rabf00068={""}
                        className={classes(
                          "text-sm text-muted dark:text-muted mb-4",
                        )}
                      >
                        {
                          " Number of historical versions to keep for each LFS file. Older versions are garbage collected. Higher values allow more git reset/revert operations. "
                        }
                      </p>
                      {_ctx.lfsSettings ? (
                        <div
                          data-rabf00068={""}
                          className={classes("space-y-4")}
                        >
                          <ElForm data-rabf00068={""} labelPosition={"top"}>
                            <FormField
                              data-rabf00068={""}
                              label={"Version History Mode"}
                            >
                              <ElRadioGroup
                                data-rabf00068={""}
                                modelValue={
                                  _ctx.lfsSettings.versions_mode ?? undefined
                                }
                                onUpdateModelValue={($event) => {
                                  _ctx.lfsSettings.versions_mode = $event;
                                }}
                              >
                                <div
                                  data-rabf00068={""}
                                  className={classes("space-y-2")}
                                >
                                  <ElRadio
                                    data-rabf00068={""}
                                    label={"server_default"}
                                  >
                                    {" 使用服务器默认值 "}
                                    <span
                                      data-rabf00068={""}
                                      className={classes(
                                        "text-sm text-muted dark:text-muted",
                                      )}
                                    >
                                      {" ("}
                                      {display(
                                        _ctx.lfsSettings.server_defaults
                                          .lfs_keep_versions,
                                      )}
                                      {" versions) "}
                                    </span>
                                  </ElRadio>
                                  <ElRadio data-rabf00068={""} label={"custom"}>
                                    {"自定义版本数"}
                                  </ElRadio>
                                </div>
                              </ElRadioGroup>
                            </FormField>
                            {_ctx.lfsSettings.versions_mode === "custom" ? (
                              <FormField
                                data-rabf00068={""}
                                label={"Keep Versions"}
                              >
                                <NumericField
                                  data-rabf00068={""}
                                  value={
                                    _ctx.lfsSettings.keep_versions ?? undefined
                                  }
                                  onValueChange={($event) => {
                                    _ctx.lfsSettings.keep_versions = $event;
                                  }}
                                  min={2}
                                  max={100}
                                  step={1}
                                />
                                <div
                                  data-rabf00068={""}
                                  className={classes(
                                    "text-sm text-muted dark:text-muted mt-1",
                                  )}
                                >
                                  {
                                    " Minimum: 2 versions (recommended: 5-10 for production) "
                                  }
                                </div>
                              </FormField>
                            ) : null}
                            {_ctx.lfsSettings.lfs_keep_versions_effective ? (
                              <div
                                data-rabf00068={""}
                                className={classes(
                                  "text-sm text-muted dark:text-muted",
                                )}
                              >
                                <strong data-rabf00068={""}>
                                  {"Currently using:"}
                                </strong>

                                {display(
                                  _ctx.lfsSettings.lfs_keep_versions_effective,
                                )}
                                {" versions ("}
                                {display(
                                  _ctx.lfsSettings.lfs_keep_versions_source ===
                                    "repository"
                                    ? "custom"
                                    : "server default",
                                )}
                                {") "}
                              </div>
                            ) : null}
                          </ElForm>
                        </div>
                      ) : null}
                    </div>
                    <div data-rabf00068={""} className={classes("card")}>
                      <h2
                        data-rabf00068={""}
                        className={classes("text-xl font-semibold mb-4")}
                      >
                        {"LFS 后缀规则"}
                      </h2>
                      <p
                        data-rabf00068={""}
                        className={classes(
                          "text-sm text-muted dark:text-muted mb-4",
                        )}
                      >
                        {
                          " File extensions that should ALWAYS use LFS, regardless of file size. Useful for model formats that should always be treated as large files. "
                        }
                      </p>
                      {_ctx.lfsSettings ? (
                        <div
                          data-rabf00068={""}
                          className={classes("space-y-4")}
                        >
                          <ElForm data-rabf00068={""} labelPosition={"top"}>
                            <FormField
                              data-rabf00068={""}
                              label={"Suffix Rules"}
                            >
                              <div
                                data-rabf00068={""}
                                className={classes("space-y-2")}
                              >
                                <>
                                  {each(
                                    _ctx.lfsSettings.suffix_rules,
                                    (_suffix, index) => (
                                      <div
                                        data-rabf00068={""}
                                        key={index}
                                        className={classes(
                                          "flex items-center gap-2",
                                        )}
                                      >
                                        <ModelInput
                                          data-rabf00068={""}
                                          value={
                                            _ctx.lfsSettings.suffix_rules[
                                              index
                                            ] ?? undefined
                                          }
                                          onValueChange={($event) => {
                                            _ctx.lfsSettings.suffix_rules[
                                              index
                                            ] = $event;
                                          }}
                                          placeholder={".safetensors"}
                                          className={classes("flex-1")}
                                        />
                                        <Button
                                          data-tone="danger"
                                          data-size={"small"}
                                          data-rabf00068={""}
                                          onClick={(_$event) => {
                                            _ctx.removeSuffixRule(index);
                                          }}
                                        >
                                          <div
                                            data-rabf00068={""}
                                            className={classes(
                                              "i-carbon-trash-can",
                                            )}
                                          ></div>
                                        </Button>
                                      </div>
                                    ),
                                    undefined,
                                  )}
                                </>
                                <Button
                                  variant="primary"
                                  data-size={"small"}
                                  data-rabf00068={""}
                                  onClick={_ctx.addSuffixRule}
                                >
                                  <div
                                    data-rabf00068={""}
                                    className={classes(
                                      "i-carbon-add inline-block mr-1",
                                    )}
                                  ></div>
                                  {" 添加后缀规则 "}
                                </Button>
                              </div>
                              <div
                                data-rabf00068={""}
                                className={classes(
                                  "text-sm text-muted dark:text-muted mt-2",
                                )}
                              >
                                <strong data-rabf00068={""}>
                                  {"Common ML formats:"}
                                </strong>
                                {
                                  " .safetensors, .bin, .gguf, .pt, .pth, .onnx, .msgpack "
                                }
                              </div>
                            </FormField>
                            {_ctx.lfsSettings.lfs_suffix_rules_effective &&
                            _ctx.lfsSettings.lfs_suffix_rules_effective.length >
                              0 ? (
                              <div
                                data-rabf00068={""}
                                className={classes(
                                  "text-sm text-muted dark:text-muted",
                                )}
                              >
                                <strong data-rabf00068={""}>
                                  {"Currently active:"}
                                </strong>

                                {display(
                                  _ctx.lfsSettings.lfs_suffix_rules_effective.join(
                                    ", ",
                                  ),
                                )}
                              </div>
                            ) : null}
                          </ElForm>
                        </div>
                      ) : null}
                    </div>
                    <div data-rabf00068={""} className={classes("card")}>
                      <Button
                        variant="primary"
                        data-size={"large"}
                        aria-busy={!!_ctx.savingLfs}
                        disabled={_ctx.savingLfs}
                        data-rabf00068={""}
                        onClick={_ctx.saveLfsSettings}
                      >
                        {_ctx.savingLfs && <Loading label="" />}
                        {" 保存 LFS 设置 "}
                      </Button>
                    </div>
                  </div>
                </>
              ),
            },
            {
              label: "存储与配额",
              value: "quota",
              content: (
                <>
                  <div
                    data-rabf00068={""}
                    className={classes("max-w-2xl space-y-6")}
                  >
                    <div data-rabf00068={""} className={classes("card")}>
                      <h2
                        data-rabf00068={""}
                        className={classes("text-xl font-semibold mb-4")}
                      >
                        {"存储用量"}
                      </h2>
                      {_ctx.quotaInfo ? (
                        <div
                          data-rabf00068={""}
                          className={classes("space-y-4")}
                        >
                          <div data-rabf00068={""}>
                            <div
                              data-rabf00068={""}
                              className={classes(
                                "text-sm text-muted dark:text-muted mb-1",
                              )}
                            >
                              {" Current Usage "}
                            </div>
                            <div
                              data-rabf00068={""}
                              className={classes("text-3xl font-bold")}
                            >
                              {display(
                                _ctx.formatSize(_ctx.quotaInfo.used_bytes),
                              )}
                            </div>
                            {_ctx.quotaInfo.effective_quota_bytes ? (
                              <div
                                data-rabf00068={""}
                                className={classes(
                                  "text-sm text-muted dark:text-muted mt-1",
                                )}
                              >
                                {" of "}
                                {display(
                                  _ctx.formatSize(
                                    _ctx.quotaInfo.effective_quota_bytes,
                                  ),
                                )}
                              </div>
                            ) : null}
                          </div>
                          {_ctx.quotaInfo.percentage_used !== null &&
                          _ctx.quotaInfo.percentage_used !== undefined ? (
                            <div data-rabf00068={""}>
                              <ElProgress
                                data-rabf00068={""}
                                percentage={Math.min(
                                  100,
                                  Math.round(
                                    _ctx.quotaInfo.percentage_used * 100,
                                  ) / 100,
                                )}
                                color={_ctx.getProgressColor(
                                  _ctx.quotaInfo.percentage_used,
                                )}
                                strokeWidth={8}
                                format={(percentage) =>
                                  `${percentage.toFixed(2)}%`
                                }
                              ></ElProgress>
                            </div>
                          ) : null}
                          <Button
                            aria-busy={!!_ctx.recalculating}
                            disabled={_ctx.recalculating}
                            data-rabf00068={""}
                            onClick={_ctx.handleRecalculateStorage}
                          >
                            {_ctx.recalculating && <Loading label="" />}
                            <div
                              data-rabf00068={""}
                              className={classes(
                                "i-carbon-renew inline-block mr-1",
                              )}
                            ></div>
                            {" 重新计算存储 "}
                          </Button>
                        </div>
                      ) : (
                        <div
                          data-rabf00068={""}
                          className={classes("text-center py-8")}
                        >
                          <ElIcon
                            data-rabf00068={""}
                            className={classes("is-loading")}
                            size={40}
                          >
                            <div
                              data-rabf00068={""}
                              className={classes("i-carbon-loading")}
                            ></div>
                          </ElIcon>
                          <p
                            data-rabf00068={""}
                            className={classes(
                              "mt-4 text-muted dark:text-muted",
                            )}
                          >
                            {" Loading storage info... "}
                          </p>
                        </div>
                      )}
                    </div>
                    <div data-rabf00068={""} className={classes("card")}>
                      <h2
                        data-rabf00068={""}
                        className={classes("text-xl font-semibold mb-4")}
                      >
                        {"仓库配额"}
                      </h2>
                      {_ctx.quotaInfo ? (
                        <div
                          data-rabf00068={""}
                          className={classes("space-y-4")}
                        >
                          <ElForm data-rabf00068={""} labelPosition={"top"}>
                            <FormField
                              data-rabf00068={""}
                              label={"Storage Limit"}
                            >
                              <ElRadioGroup
                                data-rabf00068={""}
                                modelValue={
                                  _ctx.quotaSettings.mode ?? undefined
                                }
                                onUpdateModelValue={($event) => {
                                  _ctx.quotaSettings.mode = $event;
                                }}
                              >
                                <div
                                  data-rabf00068={""}
                                  className={classes("space-y-2")}
                                >
                                  <ElRadio data-rabf00068={""} label={"继承"}>
                                    {" Inherit from "}
                                    {display(_ctx.route.params.namespace)}

                                    {_ctx.quotaInfo.namespace_quota_bytes ? (
                                      <span
                                        data-rabf00068={""}
                                        className={classes(
                                          "text-sm text-muted",
                                        )}
                                      >
                                        {" ("}
                                        {display(
                                          _ctx.formatSize(
                                            _ctx.quotaInfo
                                              .namespace_quota_bytes,
                                          ),
                                        )}
                                        {") "}
                                      </span>
                                    ) : (
                                      <span
                                        data-rabf00068={""}
                                        className={classes(
                                          "text-sm text-muted",
                                        )}
                                      >
                                        {" (unlimited) "}
                                      </span>
                                    )}
                                  </ElRadio>
                                  <ElRadio data-rabf00068={""} label={"custom"}>
                                    {"自定义上限"}
                                  </ElRadio>
                                </div>
                              </ElRadioGroup>
                            </FormField>
                            {_ctx.quotaSettings.mode === "custom" ? (
                              <FormField
                                data-rabf00068={""}
                                label={"自定义上限"}
                              >
                                <NumericField
                                  data-rabf00068={""}
                                  value={
                                    _ctx.quotaSettings.quota_gb ?? undefined
                                  }
                                  onValueChange={($event) => {
                                    _ctx.quotaSettings.quota_gb = $event;
                                  }}
                                  min={0}
                                  max={_ctx.maxQuotaGB}
                                  step={0.1}
                                />
                                {_ctx.quotaInfo.namespace_available_bytes !==
                                null ? (
                                  <div
                                    data-rabf00068={""}
                                    className={classes(
                                      "text-sm text-muted dark:text-muted mt-1",
                                    )}
                                  >
                                    {" Maximum available: "}
                                    {display(
                                      _ctx.formatSize(_ctx.maxQuotaBytes),
                                    )}
                                    {" (from namespace) "}
                                  </div>
                                ) : (
                                  <div
                                    data-rabf00068={""}
                                    className={classes(
                                      "text-sm text-muted dark:text-muted mt-1",
                                    )}
                                  >
                                    {" Namespace has unlimited quota "}
                                  </div>
                                )}
                              </FormField>
                            ) : null}
                            <Button
                              variant="primary"
                              aria-busy={!!_ctx.savingQuota}
                              disabled={_ctx.savingQuota}
                              data-rabf00068={""}
                              onClick={_ctx.saveQuotaSettings}
                            >
                              {_ctx.savingQuota && <Loading label="" />}
                              {" 保存配额设置 "}
                            </Button>
                          </ElForm>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </>
              ),
            },
          ]}
        />
      </div>
    </>
  );
});

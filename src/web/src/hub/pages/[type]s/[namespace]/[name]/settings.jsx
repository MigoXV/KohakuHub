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
import * as UI from "@shared/ui";
const {
  ElBreadcrumb,
  ElBreadcrumbItem,
  ElTabs,
  ElTabPane,
  ElForm,
  ElFormItem,
  ElButton,
  ElInput,
  ElIcon,
  ElRadioGroup,
  ElRadio,
  ElInputNumber,
  ElProgress,
} = UI;
import { repoAPI, settingsAPI, validationAPI, quotaAPI } from "@/utils/api";
import { ElMessage, ElMessageBox } from "@shared/ui";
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
      settings.value.private = data.private || false;
      moveToRepo.value = repoId.value;
    } catch (err) {
      console.error("Failed to load repo info:", err);
      ElMessage.error("Failed to load repository information");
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
      ElMessage.success("Settings updated successfully");
    } catch (err) {
      console.error("Failed to update settings:", err);
      ElMessage.error("Failed to update settings");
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
      ElMessage.warning("Please enter a new repository ID");
      return;
    }

    // Normalize repository IDs for comparison (lowercase, trim)
    const normalizedCurrent = repoId.value.toLowerCase().trim();
    const normalizedNew = moveToRepo.value.toLowerCase().trim();
    if (normalizedCurrent === normalizedNew) {
      ElMessage.warning("New repository ID is the same as current ID");
      return;
    }
    try {
      await ElMessageBox.confirm(
        `This will move the repository to ${moveToRepo.value}. Old links will redirect to the new location. Continue?`,
        "Move Repository",
        {
          type: "warning",
          confirmButtonText: "Move",
          cancelButtonText: "Cancel",
        },
      );
      await settingsAPI.moveRepo({
        fromRepo: repoId.value,
        toRepo: moveToRepo.value,
        type: repoType.value,
      });
      ElMessage.success("Repository moved successfully");

      // Redirect to new location
      const [newNamespace, newName] = moveToRepo.value.split("/");
      router.push(`/${repoType.value}s/${newNamespace}/${newName}`);
    } catch (err) {
      if (err !== "cancel") {
        console.error("Failed to move repository:", err);
        const errorMsg =
          err.response?.data?.detail?.error || "Failed to move repository";
        ElMessage.error(errorMsg);
      }
    }
  }
  async function handleSquashRepo() {
    try {
      await ElMessageBox.confirm(
        `This will clear all commit history for ${repoId.value} and optimize storage. Only the current state will be preserved. This action cannot be undone!`,
        "Squash Repository",
        {
          type: "warning",
          confirmButtonText: "Squash",
          cancelButtonText: "Cancel",
        },
      );

      // Second confirmation
      await ElMessageBox.prompt(
        `Please type the repository name "${route.params.name}" to confirm`,
        "Confirm Squash",
        {
          confirmButtonText: "Squash",
          cancelButtonText: "Cancel",
          inputPattern: new RegExp(`^${route.params.name}$`),
          inputErrorMessage: "Repository name does not match",
        },
      );
      const loading = ElMessage({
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
        ElMessage.success("Repository squashed successfully");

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
        ElMessage.error(errorMsg);
      }
    }
  }
  async function handleDeleteRepo() {
    try {
      await ElMessageBox.confirm(
        `Are you sure you want to delete ${repoId.value}? This action cannot be undone!`,
        "Delete Repository",
        {
          type: "error",
          confirmButtonText: "Delete",
          cancelButtonText: "Cancel",
          confirmButtonClass: "el-button--danger",
        },
      );

      // Second confirmation
      await ElMessageBox.prompt(
        `Please type the repository name "${route.params.name}" to confirm`,
        "Confirm Deletion",
        {
          confirmButtonText: "Delete",
          cancelButtonText: "Cancel",
          inputPattern: new RegExp(`^${route.params.name}$`),
          inputErrorMessage: "Repository name does not match",
        },
      );
      await repoAPI.delete({
        type: repoType.value,
        name: route.params.name,
        organization: route.params.namespace,
      });
      ElMessage.success("Repository deleted successfully");
      router.push("/");
    } catch (err) {
      if (err !== "cancel" && err !== "close") {
        console.error("Failed to delete repository:", err);
        ElMessage.error("Failed to delete repository");
      }
    }
  }
  async function handleCreateBranch() {
    if (!newBranch.value.name) {
      ElMessage.warning("Please enter a branch name");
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
      ElMessage.success(
        `Branch '${newBranch.value.name}' created successfully`,
      );
      newBranch.value = {
        name: "",
        revision: "",
      };
    } catch (err) {
      console.error("Failed to create branch:", err);
      ElMessage.error("Failed to create branch");
    }
  }
  async function handleCreateTag() {
    if (!newTag.value.name) {
      ElMessage.warning("Please enter a tag name");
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
      ElMessage.success(`Tag '${newTag.value.name}' created successfully`);
      newTag.value = {
        name: "",
        revision: "",
        message: "",
      };
    } catch (err) {
      console.error("Failed to create tag:", err);
      ElMessage.error("Failed to create tag");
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
      ElMessage.error("Failed to load quota information");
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
      ElMessage.success("Storage recalculated successfully");
    } catch (err) {
      console.error("Failed to recalculate storage:", err);
      const errorMsg =
        err.response?.data?.detail?.error || "Failed to recalculate storage";
      ElMessage.error(errorMsg);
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
      ElMessage.success("Quota settings saved successfully");
    } catch (err) {
      console.error("Failed to save quota settings:", err);
      const errorMsg =
        err.response?.data?.detail?.error || "Failed to save quota settings";
      ElMessage.error(errorMsg);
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
    if (percentage >= 90) return "#f56c6c"; // Red
    if (percentage >= 75) return "#e6a23c"; // Orange
    return "#67c23a"; // Green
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
      ElMessage.error("Failed to load LFS settings");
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
      ElMessage.success("LFS settings saved successfully");

      // Reload to show updated effective values
      await loadLfsSettings();
    } catch (err) {
      console.error("Failed to save LFS settings:", err);
      const errorMsg =
        err.response?.data?.detail?.error || "Failed to save LFS settings";
      ElMessage.error(errorMsg);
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
      ElMessage.error("You must be logged in to access settings");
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
      <div data-rabf00068={""} className={classes("container-main")}>
        <ElBreadcrumb
          data-rabf00068={""}
          separator={"/"}
          className={classes("mb-6 text-gray-700 dark:text-gray-300")}
        >
          <ElBreadcrumbItem
            data-rabf00068={""}
            to={{
              path: "/",
            }}
          >
            {"Home"}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem
            data-rabf00068={""}
            to={{
              path: `/${_ctx.repoType}s`,
            }}
          >
            {display(
              _ctx.repoType === "model"
                ? "Models"
                : _ctx.repoType === "dataset"
                  ? "Datasets"
                  : "Spaces",
            )}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem
            data-rabf00068={""}
            to={{
              path: `/${_ctx.route.params.namespace}`,
            }}
          >
            {display(_ctx.route.params.namespace)}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem
            data-rabf00068={""}
            to={{
              path: `/${_ctx.repoType}s/${_ctx.route.params.namespace}/${_ctx.route.params.name}`,
            }}
          >
            {display(_ctx.route.params.name)}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem data-rabf00068={""}>{"Settings"}</ElBreadcrumbItem>
        </ElBreadcrumb>
        <h1 data-rabf00068={""} className={classes("text-3xl font-bold mb-6")}>
          {" Repository Settings: "}
          {display(_ctx.route.params.name)}
        </h1>
        <ElTabs
          data-rabf00068={""}
          modelValue={_ctx.activeTab ?? undefined}
          onUpdateModelValue={($event) => {
            _ctx.activeTab = $event;
          }}
        >
          <ElTabPane data-rabf00068={""} label={"General"} name={"general"}>
            <div data-rabf00068={""} className={classes("max-w-2xl space-y-6")}>
              <div data-rabf00068={""} className={classes("card")}>
                <h2
                  data-rabf00068={""}
                  className={classes("text-xl font-semibold mb-4")}
                >
                  {"Visibility"}
                </h2>
                <ElForm data-rabf00068={""} labelPosition={"top"}>
                  <ElFormItem
                    data-rabf00068={""}
                    label={"Repository Visibility"}
                  >
                    <div
                      data-rabf00068={""}
                      className={classes("visibility-options")}
                    >
                      <div
                        data-rabf00068={""}
                        className={classes([
                          "visibility-option",
                          {
                            selected: !_ctx.settings.private,
                          },
                        ])}
                        onClick={(_$event) => {
                          _ctx.settings.private = false;
                        }}
                      >
                        <div
                          data-rabf00068={""}
                          className={classes("option-radio")}
                        >
                          <div
                            data-rabf00068={""}
                            className={classes([
                              "radio-circle",
                              {
                                checked: !_ctx.settings.private,
                              },
                            ])}
                          >
                            {!_ctx.settings.private ? (
                              <div
                                data-rabf00068={""}
                                className={classes("radio-dot")}
                              ></div>
                            ) : null}
                          </div>
                        </div>
                        <div
                          data-rabf00068={""}
                          className={classes("option-icon")}
                        >
                          <div
                            data-rabf00068={""}
                            className={classes("i-carbon-unlock text-xl")}
                          ></div>
                        </div>
                        <div
                          data-rabf00068={""}
                          className={classes("option-content")}
                        >
                          <div
                            data-rabf00068={""}
                            className={classes("option-title")}
                          >
                            {"Public"}
                          </div>
                          <div
                            data-rabf00068={""}
                            className={classes("option-description")}
                          >
                            {" Anyone can see this repository "}
                          </div>
                        </div>
                      </div>
                      <div
                        data-rabf00068={""}
                        className={classes([
                          "visibility-option",
                          {
                            selected: _ctx.settings.private,
                          },
                        ])}
                        onClick={(_$event) => {
                          _ctx.settings.private = true;
                        }}
                      >
                        <div
                          data-rabf00068={""}
                          className={classes("option-radio")}
                        >
                          <div
                            data-rabf00068={""}
                            className={classes([
                              "radio-circle",
                              {
                                checked: _ctx.settings.private,
                              },
                            ])}
                          >
                            {_ctx.settings.private ? (
                              <div
                                data-rabf00068={""}
                                className={classes("radio-dot")}
                              ></div>
                            ) : null}
                          </div>
                        </div>
                        <div
                          data-rabf00068={""}
                          className={classes("option-icon")}
                        >
                          <div
                            data-rabf00068={""}
                            className={classes("i-carbon-locked text-xl")}
                          ></div>
                        </div>
                        <div
                          data-rabf00068={""}
                          className={classes("option-content")}
                        >
                          <div
                            data-rabf00068={""}
                            className={classes("option-title")}
                          >
                            {"Private"}
                          </div>
                          <div
                            data-rabf00068={""}
                            className={classes("option-description")}
                          >
                            {
                              " Only you and collaborators can see this repository "
                            }
                          </div>
                        </div>
                      </div>
                    </div>
                  </ElFormItem>
                  <ElButton
                    data-rabf00068={""}
                    type={"primary"}
                    onClick={_ctx.saveGeneralSettings}
                  >
                    {" Save Changes "}
                  </ElButton>
                </ElForm>
              </div>
              <div data-rabf00068={""} className={classes("card")}>
                <h2
                  data-rabf00068={""}
                  className={classes("text-xl font-semibold mb-4 text-warning")}
                >
                  {" Move/Rename Repository "}
                </h2>
                <p
                  data-rabf00068={""}
                  className={classes("text-sm text-gray-600 mb-4")}
                >
                  {
                    " Moving a repository will redirect the old URL to the new one. "
                  }
                </p>
                <ElForm data-rabf00068={""} labelPosition={"top"}>
                  <ElFormItem
                    data-rabf00068={""}
                    label={"New Repository ID (namespace/name)"}
                    error={
                      _ctx.moveToRepoValidation.available === false
                        ? _ctx.moveToRepoValidation.message
                        : undefined
                    }
                  >
                    <ElInput
                      data-rabf00068={""}
                      modelValue={_ctx.moveToRepo ?? undefined}
                      onUpdateModelValue={($event) => {
                        _ctx.moveToRepo = $event;
                      }}
                      placeholder={"e.g., my-org/my-new-repo"}
                      onInput={_ctx.handleMoveToRepoChange}
                      slots={{
                        suffix: (__slot) => (
                          <>
                            {_ctx.moveToRepoValidation.checking ? (
                              <ElIcon
                                data-rabf00068={""}
                                className={classes("is-loading")}
                              >
                                <div
                                  data-rabf00068={""}
                                  className={classes("i-carbon-circle-dash")}
                                ></div>
                              </ElIcon>
                            ) : _ctx.moveToRepoValidation.available === true ? (
                              <ElIcon
                                data-rabf00068={""}
                                style={styleObject("color: #67c23a")}
                              >
                                <div
                                  data-rabf00068={""}
                                  className={classes("i-carbon-checkmark")}
                                ></div>
                              </ElIcon>
                            ) : _ctx.moveToRepoValidation.available ===
                              false ? (
                              <ElIcon
                                data-rabf00068={""}
                                style={styleObject("color: #f56c6c")}
                              >
                                <div
                                  data-rabf00068={""}
                                  className={classes("i-carbon-warning")}
                                ></div>
                              </ElIcon>
                            ) : null}
                          </>
                        ),
                      }}
                    ></ElInput>
                  </ElFormItem>
                  <ElButton
                    data-rabf00068={""}
                    type={"warning"}
                    onClick={_ctx.handleMoveRepo}
                    disabled={_ctx.moveToRepoValidation.available !== true}
                  >
                    {" Move Repository "}
                  </ElButton>
                </ElForm>
              </div>
              <div
                data-rabf00068={""}
                className={classes("card border-2 border-red-500")}
              >
                <h2
                  data-rabf00068={""}
                  className={classes("text-xl font-semibold mb-4 text-red-600")}
                >
                  {"Danger Zone"}
                </h2>
                <div data-rabf00068={""} className={classes("space-y-4")}>
                  <div data-rabf00068={""}>
                    <h3
                      data-rabf00068={""}
                      className={classes("font-medium text-orange-600 mb-2")}
                    >
                      {" Squash repository history "}
                    </h3>
                    <p
                      data-rabf00068={""}
                      className={classes("text-sm text-gray-600 mb-3")}
                    >
                      {
                        " This will clear all commit history and optimize storage by removing old versions. Only the current state will be preserved. This action cannot be undone. "
                      }
                    </p>
                    <ElButton
                      data-rabf00068={""}
                      type={"warning"}
                      onClick={_ctx.handleSquashRepo}
                    >
                      {" Squash Repository "}
                    </ElButton>
                  </div>
                  <div
                    data-rabf00068={""}
                    className={classes("pt-4 border-t border-red-300")}
                  >
                    <h3
                      data-rabf00068={""}
                      className={classes("font-medium text-red-600 mb-2")}
                    >
                      {" Delete this repository "}
                    </h3>
                    <p
                      data-rabf00068={""}
                      className={classes("text-sm text-gray-600 mb-3")}
                    >
                      {
                        " Once you delete a repository, there is no going back. Please be certain. "
                      }
                    </p>
                    <ElButton
                      data-rabf00068={""}
                      type={"danger"}
                      onClick={_ctx.handleDeleteRepo}
                    >
                      {" Delete Repository "}
                    </ElButton>
                  </div>
                </div>
              </div>
            </div>
          </ElTabPane>
          <ElTabPane
            data-rabf00068={""}
            label={"Branches & Tags"}
            name={"branches"}
          >
            <div data-rabf00068={""} className={classes("max-w-2xl space-y-6")}>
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
                    {"Create New Branch"}
                  </h3>
                  <ElForm data-rabf00068={""} inline={true}>
                    <ElFormItem data-rabf00068={""} label={"Branch Name"}>
                      <ElInput
                        data-rabf00068={""}
                        modelValue={_ctx.newBranch.name ?? undefined}
                        onUpdateModelValue={($event) => {
                          _ctx.newBranch.name = $event;
                        }}
                        placeholder={"my-feature-branch"}
                      ></ElInput>
                    </ElFormItem>
                    <ElFormItem data-rabf00068={""} label={"From Revision"}>
                      <ElInput
                        data-rabf00068={""}
                        modelValue={_ctx.newBranch.revision ?? undefined}
                        onUpdateModelValue={($event) => {
                          _ctx.newBranch.revision = $event;
                        }}
                        placeholder={"main (default)"}
                      ></ElInput>
                    </ElFormItem>
                    <ElButton
                      data-rabf00068={""}
                      type={"primary"}
                      onClick={_ctx.handleCreateBranch}
                    >
                      {" Create Branch "}
                    </ElButton>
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
                    {"Create New Tag"}
                  </h3>
                  <ElForm data-rabf00068={""} labelPosition={"top"}>
                    <ElFormItem data-rabf00068={""} label={"Tag Name"}>
                      <ElInput
                        data-rabf00068={""}
                        modelValue={_ctx.newTag.name ?? undefined}
                        onUpdateModelValue={($event) => {
                          _ctx.newTag.name = $event;
                        }}
                        placeholder={"v1.0.0"}
                      ></ElInput>
                    </ElFormItem>
                    <ElFormItem
                      data-rabf00068={""}
                      label={"From Revision (optional)"}
                    >
                      <ElInput
                        data-rabf00068={""}
                        modelValue={_ctx.newTag.revision ?? undefined}
                        onUpdateModelValue={($event) => {
                          _ctx.newTag.revision = $event;
                        }}
                        placeholder={"main (default)"}
                      ></ElInput>
                    </ElFormItem>
                    <ElFormItem
                      data-rabf00068={""}
                      label={"Message (optional)"}
                    >
                      <ElInput
                        data-rabf00068={""}
                        modelValue={_ctx.newTag.message ?? undefined}
                        onUpdateModelValue={($event) => {
                          _ctx.newTag.message = $event;
                        }}
                        type={"textarea"}
                        placeholder={"Release notes..."}
                      ></ElInput>
                    </ElFormItem>
                    <ElButton
                      data-rabf00068={""}
                      type={"primary"}
                      onClick={_ctx.handleCreateTag}
                    >
                      {" Create Tag "}
                    </ElButton>
                  </ElForm>
                </div>
              </div>
            </div>
          </ElTabPane>
          <ElTabPane data-rabf00068={""} label={"LFS Settings"} name={"lfs"}>
            <div data-rabf00068={""} className={classes("max-w-2xl space-y-6")}>
              <div data-rabf00068={""} className={classes("card")}>
                <h2
                  data-rabf00068={""}
                  className={classes("text-xl font-semibold mb-4")}
                >
                  {"LFS Threshold"}
                </h2>
                <p
                  data-rabf00068={""}
                  className={classes(
                    "text-sm text-gray-600 dark:text-gray-400 mb-4",
                  )}
                >
                  {
                    " Files larger than this size will be stored using Git LFS (Large File Storage). This setting affects upload performance and storage deduplication. "
                  }
                </p>
                {_ctx.lfsSettings ? (
                  <div data-rabf00068={""} className={classes("space-y-4")}>
                    <ElForm data-rabf00068={""} labelPosition={"top"}>
                      <ElFormItem data-rabf00068={""} label={"Threshold Mode"}>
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
                              {" Use server default "}
                              <span
                                data-rabf00068={""}
                                className={classes(
                                  "text-sm text-gray-500 dark:text-gray-400",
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
                              {"Custom threshold"}
                            </ElRadio>
                          </div>
                        </ElRadioGroup>
                      </ElFormItem>
                      {_ctx.lfsSettings.threshold_mode === "custom" ? (
                        <ElFormItem
                          data-rabf00068={""}
                          label={"Custom Threshold (MB)"}
                        >
                          <ElInputNumber
                            data-rabf00068={""}
                            modelValue={
                              _ctx.lfsSettings.threshold_mb ?? undefined
                            }
                            onUpdateModelValue={($event) => {
                              _ctx.lfsSettings.threshold_mb = $event;
                            }}
                            min={1}
                            max={10000}
                            step={1}
                            precision={0}
                          ></ElInputNumber>
                          <div
                            data-rabf00068={""}
                            className={classes(
                              "text-sm text-gray-500 dark:text-gray-400 mt-1",
                            )}
                          >
                            {
                              " Minimum: 1 MB (recommended: 5-10 MB for ML models) "
                            }
                          </div>
                        </ElFormItem>
                      ) : null}
                      {_ctx.lfsSettings.lfs_threshold_bytes_effective ? (
                        <div
                          data-rabf00068={""}
                          className={classes(
                            "text-sm text-gray-600 dark:text-gray-400",
                          )}
                        >
                          <strong data-rabf00068={""}>
                            {"Currently using:"}
                          </strong>

                          {display(
                            _ctx.formatSize(
                              _ctx.lfsSettings.lfs_threshold_bytes_effective,
                            ),
                          )}
                          {" ("}
                          {display(
                            _ctx.lfsSettings.lfs_threshold_bytes_source ===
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
                  {"LFS Version History"}
                </h2>
                <p
                  data-rabf00068={""}
                  className={classes(
                    "text-sm text-gray-600 dark:text-gray-400 mb-4",
                  )}
                >
                  {
                    " Number of historical versions to keep for each LFS file. Older versions are garbage collected. Higher values allow more git reset/revert operations. "
                  }
                </p>
                {_ctx.lfsSettings ? (
                  <div data-rabf00068={""} className={classes("space-y-4")}>
                    <ElForm data-rabf00068={""} labelPosition={"top"}>
                      <ElFormItem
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
                              {" Use server default "}
                              <span
                                data-rabf00068={""}
                                className={classes(
                                  "text-sm text-gray-500 dark:text-gray-400",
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
                              {"Custom version count"}
                            </ElRadio>
                          </div>
                        </ElRadioGroup>
                      </ElFormItem>
                      {_ctx.lfsSettings.versions_mode === "custom" ? (
                        <ElFormItem data-rabf00068={""} label={"Keep Versions"}>
                          <ElInputNumber
                            data-rabf00068={""}
                            modelValue={
                              _ctx.lfsSettings.keep_versions ?? undefined
                            }
                            onUpdateModelValue={($event) => {
                              _ctx.lfsSettings.keep_versions = $event;
                            }}
                            min={2}
                            max={100}
                            step={1}
                          ></ElInputNumber>
                          <div
                            data-rabf00068={""}
                            className={classes(
                              "text-sm text-gray-500 dark:text-gray-400 mt-1",
                            )}
                          >
                            {
                              " Minimum: 2 versions (recommended: 5-10 for production) "
                            }
                          </div>
                        </ElFormItem>
                      ) : null}
                      {_ctx.lfsSettings.lfs_keep_versions_effective ? (
                        <div
                          data-rabf00068={""}
                          className={classes(
                            "text-sm text-gray-600 dark:text-gray-400",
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
                  {"LFS Suffix Rules"}
                </h2>
                <p
                  data-rabf00068={""}
                  className={classes(
                    "text-sm text-gray-600 dark:text-gray-400 mb-4",
                  )}
                >
                  {
                    " File extensions that should ALWAYS use LFS, regardless of file size. Useful for model formats that should always be treated as large files. "
                  }
                </p>
                {_ctx.lfsSettings ? (
                  <div data-rabf00068={""} className={classes("space-y-4")}>
                    <ElForm data-rabf00068={""} labelPosition={"top"}>
                      <ElFormItem data-rabf00068={""} label={"Suffix Rules"}>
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
                                  className={classes("flex items-center gap-2")}
                                >
                                  <ElInput
                                    data-rabf00068={""}
                                    modelValue={
                                      _ctx.lfsSettings.suffix_rules[index] ??
                                      undefined
                                    }
                                    onUpdateModelValue={($event) => {
                                      _ctx.lfsSettings.suffix_rules[index] =
                                        $event;
                                    }}
                                    placeholder={".safetensors"}
                                    className={classes("flex-1")}
                                  ></ElInput>
                                  <ElButton
                                    data-rabf00068={""}
                                    type={"danger"}
                                    size={"small"}
                                    onClick={(_$event) => {
                                      _ctx.removeSuffixRule(index);
                                    }}
                                  >
                                    <div
                                      data-rabf00068={""}
                                      className={classes("i-carbon-trash-can")}
                                    ></div>
                                  </ElButton>
                                </div>
                              ),
                              undefined,
                            )}
                          </>
                          <ElButton
                            data-rabf00068={""}
                            type={"primary"}
                            size={"small"}
                            onClick={_ctx.addSuffixRule}
                          >
                            <div
                              data-rabf00068={""}
                              className={classes(
                                "i-carbon-add inline-block mr-1",
                              )}
                            ></div>
                            {" Add Suffix Rule "}
                          </ElButton>
                        </div>
                        <div
                          data-rabf00068={""}
                          className={classes(
                            "text-sm text-gray-500 dark:text-gray-400 mt-2",
                          )}
                        >
                          <strong data-rabf00068={""}>
                            {"Common ML formats:"}
                          </strong>
                          {
                            " .safetensors, .bin, .gguf, .pt, .pth, .onnx, .msgpack "
                          }
                        </div>
                      </ElFormItem>
                      {_ctx.lfsSettings.lfs_suffix_rules_effective &&
                      _ctx.lfsSettings.lfs_suffix_rules_effective.length > 0 ? (
                        <div
                          data-rabf00068={""}
                          className={classes(
                            "text-sm text-gray-600 dark:text-gray-400",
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
                <ElButton
                  data-rabf00068={""}
                  type={"primary"}
                  onClick={_ctx.saveLfsSettings}
                  loading={_ctx.savingLfs}
                  size={"large"}
                >
                  {" Save LFS Settings "}
                </ElButton>
              </div>
            </div>
          </ElTabPane>
          <ElTabPane
            data-rabf00068={""}
            label={"Storage & Quota"}
            name={"quota"}
          >
            <div data-rabf00068={""} className={classes("max-w-2xl space-y-6")}>
              <div data-rabf00068={""} className={classes("card")}>
                <h2
                  data-rabf00068={""}
                  className={classes("text-xl font-semibold mb-4")}
                >
                  {"Storage Usage"}
                </h2>
                {_ctx.quotaInfo ? (
                  <div data-rabf00068={""} className={classes("space-y-4")}>
                    <div data-rabf00068={""}>
                      <div
                        data-rabf00068={""}
                        className={classes(
                          "text-sm text-gray-600 dark:text-gray-400 mb-1",
                        )}
                      >
                        {" Current Usage "}
                      </div>
                      <div
                        data-rabf00068={""}
                        className={classes("text-3xl font-bold")}
                      >
                        {display(_ctx.formatSize(_ctx.quotaInfo.used_bytes))}
                      </div>
                      {_ctx.quotaInfo.effective_quota_bytes ? (
                        <div
                          data-rabf00068={""}
                          className={classes(
                            "text-sm text-gray-500 dark:text-gray-400 mt-1",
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
                            Math.round(_ctx.quotaInfo.percentage_used * 100) /
                              100,
                          )}
                          color={_ctx.getProgressColor(
                            _ctx.quotaInfo.percentage_used,
                          )}
                          strokeWidth={8}
                          format={(percentage) => `${percentage.toFixed(2)}%`}
                        ></ElProgress>
                      </div>
                    ) : null}
                    <ElButton
                      data-rabf00068={""}
                      onClick={_ctx.handleRecalculateStorage}
                      loading={_ctx.recalculating}
                    >
                      <div
                        data-rabf00068={""}
                        className={classes("i-carbon-renew inline-block mr-1")}
                      ></div>
                      {" Recalculate Storage "}
                    </ElButton>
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
                        "mt-4 text-gray-500 dark:text-gray-400",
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
                  {"Repository Quota"}
                </h2>
                {_ctx.quotaInfo ? (
                  <div data-rabf00068={""} className={classes("space-y-4")}>
                    <ElForm data-rabf00068={""} labelPosition={"top"}>
                      <ElFormItem data-rabf00068={""} label={"Storage Limit"}>
                        <ElRadioGroup
                          data-rabf00068={""}
                          modelValue={_ctx.quotaSettings.mode ?? undefined}
                          onUpdateModelValue={($event) => {
                            _ctx.quotaSettings.mode = $event;
                          }}
                        >
                          <div
                            data-rabf00068={""}
                            className={classes("space-y-2")}
                          >
                            <ElRadio data-rabf00068={""} label={"inherit"}>
                              {" Inherit from "}
                              {display(_ctx.route.params.namespace)}

                              {_ctx.quotaInfo.namespace_quota_bytes ? (
                                <span
                                  data-rabf00068={""}
                                  className={classes("text-sm text-gray-500")}
                                >
                                  {" ("}
                                  {display(
                                    _ctx.formatSize(
                                      _ctx.quotaInfo.namespace_quota_bytes,
                                    ),
                                  )}
                                  {") "}
                                </span>
                              ) : (
                                <span
                                  data-rabf00068={""}
                                  className={classes("text-sm text-gray-500")}
                                >
                                  {" (unlimited) "}
                                </span>
                              )}
                            </ElRadio>
                            <ElRadio data-rabf00068={""} label={"custom"}>
                              {"Custom Limit"}
                            </ElRadio>
                          </div>
                        </ElRadioGroup>
                      </ElFormItem>
                      {_ctx.quotaSettings.mode === "custom" ? (
                        <ElFormItem
                          data-rabf00068={""}
                          label={"Custom Limit (GB)"}
                        >
                          <ElInputNumber
                            data-rabf00068={""}
                            modelValue={
                              _ctx.quotaSettings.quota_gb ?? undefined
                            }
                            onUpdateModelValue={($event) => {
                              _ctx.quotaSettings.quota_gb = $event;
                            }}
                            min={0}
                            max={_ctx.maxQuotaGB}
                            step={0.1}
                            precision={2}
                          ></ElInputNumber>
                          {_ctx.quotaInfo.namespace_available_bytes !== null ? (
                            <div
                              data-rabf00068={""}
                              className={classes(
                                "text-sm text-gray-500 dark:text-gray-400 mt-1",
                              )}
                            >
                              {" Maximum available: "}
                              {display(_ctx.formatSize(_ctx.maxQuotaBytes))}
                              {" (from namespace) "}
                            </div>
                          ) : (
                            <div
                              data-rabf00068={""}
                              className={classes(
                                "text-sm text-gray-500 dark:text-gray-400 mt-1",
                              )}
                            >
                              {" Namespace has unlimited quota "}
                            </div>
                          )}
                        </ElFormItem>
                      ) : null}
                      <ElButton
                        data-rabf00068={""}
                        type={"primary"}
                        onClick={_ctx.saveQuotaSettings}
                        loading={_ctx.savingQuota}
                      >
                        {" Save Quota Settings "}
                      </ElButton>
                    </ElForm>
                  </div>
                ) : null}
              </div>
            </div>
          </ElTabPane>
        </ElTabs>
      </div>
    </>
  );
});

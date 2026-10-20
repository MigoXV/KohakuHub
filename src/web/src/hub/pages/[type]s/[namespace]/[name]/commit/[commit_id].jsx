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
  ElBreadcrumb,
  ElBreadcrumbItem,
  ElIcon,
  ElButton,
  ElDialog,
  ElAlert,
  ElSelect,
  ElOption,
  ElCheckbox,
  ElInput,
  ElTag,
  ElCollapse,
  ElCollapseItem,
} = UI;
import axios from "axios";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { ElMessage } from "@shared/ui";
import "./[commit_id].css";
export default view(function Page__commit_id_({
  props: __props,
  lifecycle: __life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  dayjs.extend(relativeTime);
  const route = $route;
  const router = $router;
  const type = derived(() => route.params.type);
  const namespace = derived(() => route.params.namespace);
  const name = derived(() => route.params.name);
  const commitId = derived(() => route.params.commit_id);
  const repoId = derived(() => `${namespace.value}/${name.value}`);
  const loading = cell(true);
  const error = cell(null);
  const commitData = cell(null);

  // Revert state
  const revertDialogVisible = cell(false);
  const reverting = cell(false);
  const revertForce = cell(false);

  // Reset state
  const resetDialogVisible = cell(false);
  const resetting = cell(false);
  const resetForce = cell(false);
  const resetMessage = cell("");

  // Selected branch for operations
  const selectedBranch = cell("main");
  async function loadCommitDetails() {
    loading.value = true;
    error.value = null;
    try {
      // Fetch commit detail
      const detailResponse = await axios.get(
        `/api/${type.value}s/${namespace.value}/${name.value}/commit/${commitId.value}`,
      );

      // Fetch commit diff
      const diffResponse = await axios.get(
        `/api/${type.value}s/${namespace.value}/${name.value}/commit/${commitId.value}/diff`,
      );
      commitData.value = {
        ...detailResponse.data,
        ...diffResponse.data,
      };
    } catch (err) {
      console.error("Failed to load commit:", err);
      error.value =
        err.response?.data?.detail?.error || "Failed to load commit details";
    } finally {
      loading.value = false;
    }
  }
  function showRevertDialog() {
    selectedBranch.value = "main";
    revertForce.value = false;
    revertDialogVisible.value = true;
  }
  function showResetDialog() {
    selectedBranch.value = "main";
    resetForce.value = false;
    resetMessage.value = "";
    resetDialogVisible.value = true;
  }
  async function doRevert() {
    reverting.value = true;
    try {
      await axios.post(
        `/api/${type.value}s/${repoId.value}/branch/${selectedBranch.value}/revert`,
        {
          ref: commitId.value,
          parent_number: 1,
          force: revertForce.value,
          allow_empty: false,
        },
      );
      ElMessage.success("Commit reverted successfully!");
      revertDialogVisible.value = false;

      // Redirect to commits page
      router.push(
        `/${type.value}s/${namespace.value}/${name.value}/commits/${selectedBranch.value}`,
      );
    } catch (err) {
      console.error("Revert failed:", err);
      const errorMsg =
        err.response?.data?.detail?.error || "Failed to revert commit";
      if (err.response?.status === 409) {
        ElMessage.error("Revert conflict: " + errorMsg);
      } else {
        ElMessage.error(errorMsg);
      }
    } finally {
      reverting.value = false;
    }
  }
  async function doReset() {
    resetting.value = true;
    try {
      const payload = {
        ref: commitId.value,
        force: resetForce.value,
      };

      // Add custom message if provided
      if (resetMessage.value.trim()) {
        payload.message = resetMessage.value.trim();
      }
      await axios.post(
        `/api/${type.value}s/${repoId.value}/branch/${selectedBranch.value}/reset`,
        payload,
      );
      ElMessage.success("Reset commit created successfully!");
      resetDialogVisible.value = false;

      // Redirect to commits page to see the new commit
      router.push(
        `/${type.value}s/${namespace.value}/${name.value}/commits/${selectedBranch.value}`,
      );
    } catch (err) {
      console.error("Reset failed:", err);
      const errorMsg =
        err.response?.data?.detail?.error || "Failed to reset branch";
      if (err.response?.status === 400 && errorMsg.includes("LFS")) {
        ElMessage.error("LFS files missing: " + errorMsg);
      } else {
        ElMessage.error(errorMsg);
      }
    } finally {
      resetting.value = false;
    }
  }
  function formatDate(timestamp) {
    if (!timestamp) return "Unknown";
    return dayjs.unix(timestamp).format("YYYY-MM-DD HH:mm:ss");
  }
  function formatBytes(bytes) {
    if (!bytes) return "0 B";
    const k = 1000;
    const sizes = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  }
  function getChangeType(type) {
    switch (type) {
      case "added":
        return {
          label: "Added",
          type: "success",
        };
      case "removed":
        return {
          label: "Removed",
          type: "danger",
        };
      case "changed":
        return {
          label: "Modified",
          type: "warning",
        };
      default:
        return {
          label: type,
          type: "info",
        };
    }
  }
  function viewFile(path) {
    router.push(
      `/${type.value}s/${namespace.value}/${name.value}/blob/main/${path}`,
    );
  }
  function isBinaryFile(path) {
    // Check file extension to determine if it's a binary file
    const ext = path.split(".").pop()?.toLowerCase();
    const binaryExtensions = new Set([
      // Images
      "png",
      "jpg",
      "jpeg",
      "gif",
      "bmp",
      "webp",
      "ico",
      "svg",
      "tiff",
      "tif",
      // Videos
      "mp4",
      "avi",
      "mov",
      "wmv",
      "flv",
      "webm",
      "mkv",
      "m4v",
      // Audio
      "mp3",
      "wav",
      "flac",
      "aac",
      "m4a",
      "ogg",
      "wma",
      // Archives
      "zip",
      "tar",
      "gz",
      "bz2",
      "7z",
      "rar",
      "xz",
      // Executables
      "exe",
      "dll",
      "so",
      "dylib",
      "bin",
      // Documents
      "pdf",
      "doc",
      "docx",
      "xls",
      "xlsx",
      "ppt",
      "pptx",
      // Models & Data
      "safetensors",
      "pt",
      "pth",
      "ckpt",
      "pkl",
      "bin",
      "h5",
      "pb",
      // Fonts
      "ttf",
      "otf",
      "woff",
      "woff2",
      "eot",
    ]);
    return binaryExtensions.has(ext);
  }
  function isImageFile(path) {
    const ext = path.split(".").pop()?.toLowerCase();
    const imageExtensions = new Set([
      "png",
      "jpg",
      "jpeg",
      "gif",
      "bmp",
      "webp",
      "ico",
      "svg",
      "tiff",
      "tif",
    ]);
    return imageExtensions.has(ext);
  }
  function getImageUrl(path, commitId) {
    // Construct URL to view file at specific commit
    if (!commitId) return null;
    return `/api/${type.value}s/${namespace.value}/${name.value}/resolve/${commitId}/${path}`;
  }
  function isTextRenderable(diff, filePath) {
    // Check if diff contains mostly printable characters
    if (!diff) return false;

    // First check: if file extension indicates binary, don't render as text
    if (filePath && isBinaryFile(filePath)) {
      return false;
    }

    // Second check: look for null bytes and non-printable characters
    // Use proper binary detection by checking character codes
    let nonPrintable = 0;
    const sampleSize = Math.min(diff.length, 8000); // Check first 8KB

    for (let i = 0; i < sampleSize; i++) {
      const code = diff.charCodeAt(i);
      // Count null bytes and other non-printable chars (except newlines, tabs, etc.)
      if (
        code === 0 ||
        (code < 32 && code !== 9 && code !== 10 && code !== 13)
      ) {
        nonPrintable++;
      }
    }

    // If more than 5% non-printable characters, treat as binary
    return nonPrintable < sampleSize * 0.05;
  }
  function renderDiff(diff) {
    if (!diff) return "";

    // Escape HTML
    const escaped = diff
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

    // Color diff lines
    const lines = escaped.split("\n");
    const colored = lines.map((line) => {
      if (line.startsWith("+") && !line.startsWith("+++")) {
        return `<span style="color: #22c55e; background: rgba(34, 197, 94, 0.1);">${line}</span>`;
      } else if (line.startsWith("-") && !line.startsWith("---")) {
        return `<span style="color: #ef4444; background: rgba(239, 68, 68, 0.1);">${line}</span>`;
      } else if (line.startsWith("@@")) {
        return `<span style="color: #3b82f6; font-weight: 600;">${line}</span>`;
      } else if (line.startsWith("+++") || line.startsWith("---")) {
        return `<span style="color: #6b7280; font-weight: 600;">${line}</span>`;
      } else {
        return line;
      }
    });
    return colored.join("\n");
  }
  __life.onMount(() => {
    loadCommitDetails();
  });
  const _ctx = bindings(
    {
      get route() {
        return route;
      },
      get router() {
        return router;
      },
      get type() {
        return type;
      },
      get namespace() {
        return namespace;
      },
      get name() {
        return name;
      },
      get commitId() {
        return commitId;
      },
      get repoId() {
        return repoId;
      },
      get loading() {
        return loading;
      },
      get error() {
        return error;
      },
      get commitData() {
        return commitData;
      },
      get revertDialogVisible() {
        return revertDialogVisible;
      },
      get reverting() {
        return reverting;
      },
      get revertForce() {
        return revertForce;
      },
      get resetDialogVisible() {
        return resetDialogVisible;
      },
      get resetting() {
        return resetting;
      },
      get resetForce() {
        return resetForce;
      },
      get resetMessage() {
        return resetMessage;
      },
      get selectedBranch() {
        return selectedBranch;
      },
      get loadCommitDetails() {
        return loadCommitDetails;
      },
      get showRevertDialog() {
        return showRevertDialog;
      },
      get showResetDialog() {
        return showResetDialog;
      },
      get doRevert() {
        return doRevert;
      },
      get doReset() {
        return doReset;
      },
      get formatDate() {
        return formatDate;
      },
      get formatBytes() {
        return formatBytes;
      },
      get getChangeType() {
        return getChangeType;
      },
      get viewFile() {
        return viewFile;
      },
      get isBinaryFile() {
        return isBinaryFile;
      },
      get isImageFile() {
        return isImageFile;
      },
      get getImageUrl() {
        return getImageUrl;
      },
      get isTextRenderable() {
        return isTextRenderable;
      },
      get renderDiff() {
        return renderDiff;
      },
      get axios() {
        return axios;
      },
      get dayjs() {
        return dayjs;
      },
      get relativeTime() {
        return relativeTime;
      },
      get ElMessage() {
        return ElMessage;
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
      <div data-r9445fc62={""} className={classes("container-main")}>
        <ElBreadcrumb
          data-r9445fc62={""}
          separator={"/"}
          className={classes("mb-6 text-gray-700 dark:text-gray-300")}
        >
          <ElBreadcrumbItem
            data-r9445fc62={""}
            to={{
              path: "/",
            }}
          >
            {"Home"}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem
            data-r9445fc62={""}
            to={{
              path: `/${_ctx.type}s`,
            }}
          >
            {display(
              _ctx.type === "model"
                ? "Models"
                : _ctx.type === "dataset"
                  ? "Datasets"
                  : "Spaces",
            )}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem
            data-r9445fc62={""}
            to={{
              path: `/${_ctx.namespace}`,
            }}
          >
            {display(_ctx.namespace)}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem
            data-r9445fc62={""}
            to={{
              path: `/${_ctx.type}s/${_ctx.namespace}/${_ctx.name}`,
            }}
          >
            {display(_ctx.name)}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem data-r9445fc62={""}>
            {"Commit "}
            {display(_ctx.commitId?.substring(0, 8))}
          </ElBreadcrumbItem>
        </ElBreadcrumb>
        {_ctx.loading ? (
          <div
            data-r9445fc62={""}
            className={classes("flex justify-center items-center py-20")}
          >
            <ElIcon
              data-r9445fc62={""}
              className={classes("is-loading")}
              size={"48"}
            >
              <div
                data-r9445fc62={""}
                className={classes("i-carbon-circle-dash")}
              ></div>
            </ElIcon>
          </div>
        ) : _ctx.error ? (
          <div data-r9445fc62={""} className={classes("text-center py-20")}>
            <div
              data-r9445fc62={""}
              className={classes(
                "i-carbon-warning text-6xl text-red-500 mb-4 inline-block",
              )}
            ></div>
            <h2
              data-r9445fc62={""}
              className={classes("text-2xl font-bold mb-2")}
            >
              {"Failed to Load Commit"}
            </h2>
            <p
              data-r9445fc62={""}
              className={classes("text-gray-600 dark:text-gray-400")}
            >
              {display(_ctx.error)}
            </p>
            <ElButton
              data-r9445fc62={""}
              type={"primary"}
              onClick={(_$event) => {
                _ctx.$router.back();
              }}
              className={classes("mt-4")}
            >
              {" Go Back "}
            </ElButton>
          </div>
        ) : _ctx.commitData ? (
          <div data-r9445fc62={""}>
            <div data-r9445fc62={""} className={classes("card mb-6")}>
              <div
                data-r9445fc62={""}
                className={classes("flex items-start gap-4 mb-4")}
              >
                <div
                  data-r9445fc62={""}
                  className={classes(
                    "i-carbon-commit text-4xl text-blue-500 flex-shrink-0",
                  )}
                ></div>
                <div data-r9445fc62={""} className={classes("flex-1 min-w-0")}>
                  <h1
                    data-r9445fc62={""}
                    className={classes("text-2xl font-bold mb-2 break-words")}
                  >
                    {display(_ctx.commitData.message)}
                  </h1>
                  <div
                    data-r9445fc62={""}
                    className={classes(
                      "flex flex-wrap gap-4 text-sm text-gray-600 dark:text-gray-400",
                    )}
                  >
                    <div
                      data-r9445fc62={""}
                      className={classes("flex items-center gap-2")}
                    >
                      <div
                        data-r9445fc62={""}
                        className={classes("i-carbon-user-avatar")}
                      ></div>
                      <RouterLink
                        data-r9445fc62={""}
                        to={`/${_ctx.commitData.author}`}
                        className={classes(
                          "text-blue-600 dark:text-blue-400 hover:underline",
                        )}
                      >
                        {display(_ctx.commitData.author)}
                      </RouterLink>
                    </div>
                    <div
                      data-r9445fc62={""}
                      className={classes("flex items-center gap-2")}
                    >
                      <div
                        data-r9445fc62={""}
                        className={classes("i-carbon-time")}
                      ></div>

                      {display(_ctx.formatDate(_ctx.commitData.date))}
                    </div>
                    <div
                      data-r9445fc62={""}
                      className={classes("flex items-center gap-2")}
                    >
                      <div
                        data-r9445fc62={""}
                        className={classes("i-carbon-id")}
                      ></div>
                      <code
                        data-r9445fc62={""}
                        className={classes(
                          "bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded text-xs",
                        )}
                      >
                        {display(_ctx.commitData.commit_id?.substring(0, 8))}
                      </code>
                    </div>
                  </div>
                  {_ctx.commitData.description ? (
                    <div
                      data-r9445fc62={""}
                      className={classes(
                        "mt-3 text-gray-700 dark:text-gray-300",
                      )}
                    >
                      {display(_ctx.commitData.description)}
                    </div>
                  ) : null}
                </div>
              </div>
              <div data-r9445fc62={""} className={classes("flex gap-3 mb-4")}>
                <ElButton
                  data-r9445fc62={""}
                  size={"small"}
                  onClick={_ctx.showRevertDialog}
                  className={classes("btn-revert")}
                >
                  <div
                    data-r9445fc62={""}
                    className={classes("i-carbon-undo inline-block mr-1")}
                  ></div>
                  {" Revert Commit "}
                </ElButton>
                <ElButton
                  data-r9445fc62={""}
                  type={"primary"}
                  size={"small"}
                  onClick={_ctx.showResetDialog}
                >
                  <div
                    data-r9445fc62={""}
                    className={classes("i-carbon-reset inline-block mr-1")}
                  ></div>
                  {" Reset to This State "}
                </ElButton>
              </div>
              {_ctx.commitData.parent_commit ? (
                <div
                  data-r9445fc62={""}
                  className={classes(
                    "pt-3 border-t border-gray-200 dark:border-gray-700",
                  )}
                >
                  <div
                    data-r9445fc62={""}
                    className={classes("flex items-center gap-2 text-sm")}
                  >
                    <span
                      data-r9445fc62={""}
                      className={classes("text-gray-600 dark:text-gray-400")}
                    >
                      {"Parent:"}
                    </span>
                    <code
                      data-r9445fc62={""}
                      className={classes(
                        "bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded text-xs",
                      )}
                    >
                      {display(_ctx.commitData.parent_commit?.substring(0, 8))}
                    </code>
                  </div>
                </div>
              ) : null}
            </div>
            <ElDialog
              data-r9445fc62={""}
              modelValue={_ctx.revertDialogVisible ?? undefined}
              onUpdateModelValue={($event) => {
                _ctx.revertDialogVisible = $event;
              }}
              title={"Revert Commit"}
              width={"500px"}
              slots={{
                footer: (__slot) => (
                  <>
                    <ElButton
                      data-r9445fc62={""}
                      onClick={(_$event) => {
                        _ctx.revertDialogVisible = false;
                      }}
                    >
                      {"Cancel"}
                    </ElButton>
                    <ElButton
                      data-r9445fc62={""}
                      type={"warning"}
                      onClick={_ctx.doRevert}
                      loading={_ctx.reverting}
                    >
                      {" Revert "}
                    </ElButton>
                  </>
                ),
              }}
            >
              <div data-r9445fc62={""} className={classes("space-y-4")}>
                <p
                  data-r9445fc62={""}
                  className={classes("text-gray-700 dark:text-gray-300")}
                >
                  {
                    " This will create a new commit that undoes the changes from commit "
                  }
                  <code
                    data-r9445fc62={""}
                    className={classes(
                      "bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded text-xs",
                    )}
                  >
                    {display(_ctx.commitData?.commit_id?.substring(0, 8))}
                  </code>
                </p>
                <ElAlert
                  data-r9445fc62={""}
                  type={"warning"}
                  closable={false}
                  showIcon={true}
                  slots={{
                    title: (__slot) => (
                      <>
                        {
                          " Revert creates a new commit that undoes changes. It does not delete history. "
                        }
                      </>
                    ),
                  }}
                ></ElAlert>
                <div data-r9445fc62={""}>
                  <label
                    data-r9445fc62={""}
                    className={classes("block text-sm font-medium mb-2")}
                  >
                    {"Branch to revert on:"}
                  </label>
                  <ElSelect
                    data-r9445fc62={""}
                    modelValue={_ctx.selectedBranch ?? undefined}
                    onUpdateModelValue={($event) => {
                      _ctx.selectedBranch = $event;
                    }}
                    placeholder={"Select branch"}
                    className={classes("w-full")}
                  >
                    <ElOption
                      data-r9445fc62={""}
                      value={"main"}
                      label={"main"}
                    ></ElOption>
                  </ElSelect>
                </div>
                <div data-r9445fc62={""}>
                  <ElCheckbox
                    data-r9445fc62={""}
                    modelValue={_ctx.revertForce ?? undefined}
                    onUpdateModelValue={($event) => {
                      _ctx.revertForce = $event;
                    }}
                  >
                    {" Force revert (ignore conflicts) "}
                  </ElCheckbox>
                </div>
              </div>
            </ElDialog>
            <ElDialog
              data-r9445fc62={""}
              modelValue={_ctx.resetDialogVisible ?? undefined}
              onUpdateModelValue={($event) => {
                _ctx.resetDialogVisible = $event;
              }}
              title={"Reset Branch to This Commit"}
              width={"500px"}
              slots={{
                footer: (__slot) => (
                  <>
                    <ElButton
                      data-r9445fc62={""}
                      onClick={(_$event) => {
                        _ctx.resetDialogVisible = false;
                      }}
                    >
                      {"Cancel"}
                    </ElButton>
                    <ElButton
                      data-r9445fc62={""}
                      type={"primary"}
                      onClick={_ctx.doReset}
                      loading={_ctx.resetting}
                    >
                      {" Create Reset Commit "}
                    </ElButton>
                  </>
                ),
              }}
            >
              <div data-r9445fc62={""} className={classes("space-y-4")}>
                <p
                  data-r9445fc62={""}
                  className={classes("text-gray-700 dark:text-gray-300")}
                >
                  {
                    " This will create a new commit that restores the branch to the state of commit "
                  }
                  <code
                    data-r9445fc62={""}
                    className={classes(
                      "bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded text-xs",
                    )}
                  >
                    {display(_ctx.commitData?.commit_id?.substring(0, 8))}
                  </code>
                </p>
                <ElAlert
                  data-r9445fc62={""}
                  type={"info"}
                  closable={false}
                  showIcon={true}
                  slots={{
                    title: (__slot) => (
                      <>
                        {
                          " Reset creates a new commit. History is preserved - newer commits remain accessible. "
                        }
                      </>
                    ),
                  }}
                ></ElAlert>
                <div data-r9445fc62={""}>
                  <label
                    data-r9445fc62={""}
                    className={classes("block text-sm font-medium mb-2")}
                  >
                    {"Branch to reset:"}
                  </label>
                  <ElSelect
                    data-r9445fc62={""}
                    modelValue={_ctx.selectedBranch ?? undefined}
                    onUpdateModelValue={($event) => {
                      _ctx.selectedBranch = $event;
                    }}
                    placeholder={"Select branch"}
                    className={classes("w-full")}
                  >
                    <ElOption
                      data-r9445fc62={""}
                      value={"main"}
                      label={"main"}
                    ></ElOption>
                  </ElSelect>
                </div>
                <div data-r9445fc62={""}>
                  <label
                    data-r9445fc62={""}
                    className={classes("block text-sm font-medium mb-2")}
                  >
                    {"Commit Message (optional):"}
                  </label>
                  <ElInput
                    data-r9445fc62={""}
                    modelValue={_ctx.resetMessage ?? undefined}
                    onUpdateModelValue={($event) => {
                      _ctx.resetMessage = $event;
                    }}
                    placeholder={"Reset to previous state"}
                    type={"textarea"}
                    rows={2}
                  ></ElInput>
                </div>
                <div data-r9445fc62={""}>
                  <ElCheckbox
                    data-r9445fc62={""}
                    modelValue={_ctx.resetForce ?? undefined}
                    onUpdateModelValue={($event) => {
                      _ctx.resetForce = $event;
                    }}
                  >
                    {" Force reset (required for main branch) "}
                  </ElCheckbox>
                </div>
              </div>
            </ElDialog>
            <div data-r9445fc62={""} className={classes("card")}>
              <h2
                data-r9445fc62={""}
                className={classes(
                  "text-xl font-bold mb-4 flex items-center gap-2",
                )}
              >
                <div
                  data-r9445fc62={""}
                  className={classes("i-carbon-document text-blue-500")}
                ></div>
                {" Files Changed "}
                <ElTag data-r9445fc62={""} type={"info"} size={"small"}>
                  {display(_ctx.commitData.files?.length || 0)}
                </ElTag>
              </h2>
              {!_ctx.commitData.files || _ctx.commitData.files.length === 0 ? (
                <div
                  data-r9445fc62={""}
                  className={classes(
                    "text-center py-12 text-gray-500 dark:text-gray-400",
                  )}
                >
                  <div
                    data-r9445fc62={""}
                    className={classes(
                      "i-carbon-document-blank text-6xl mb-4 inline-block",
                    )}
                  ></div>
                  <p data-r9445fc62={""}>{"No files changed in this commit"}</p>
                </div>
              ) : (
                <ElCollapse
                  data-r9445fc62={""}
                  className={classes("commit-diff-collapse")}
                >
                  <>
                    {each(
                      _ctx.commitData.files,
                      (file, ___index) => (
                        <ElCollapseItem
                          data-r9445fc62={""}
                          key={file.path}
                          name={file.path}
                          slots={{
                            title: (__slot) => (
                              <>
                                <div
                                  data-r9445fc62={""}
                                  className={classes(
                                    "flex items-center gap-3 flex-1 py-1",
                                  )}
                                >
                                  <ElTag
                                    data-r9445fc62={""}
                                    type={_ctx.getChangeType(file.type).type}
                                    size={"small"}
                                    className={classes("flex-shrink-0")}
                                  >
                                    {display(
                                      _ctx.getChangeType(file.type).label,
                                    )}
                                  </ElTag>
                                  <code
                                    data-r9445fc62={""}
                                    className={classes(
                                      "text-sm font-mono flex-1 truncate",
                                    )}
                                  >
                                    {display(file.path)}
                                  </code>
                                  <div
                                    data-r9445fc62={""}
                                    className={classes(
                                      "flex items-center gap-2 flex-shrink-0",
                                    )}
                                  >
                                    {file.is_lfs ? (
                                      <ElTag
                                        data-r9445fc62={""}
                                        type={"warning"}
                                        size={"small"}
                                      >
                                        {"LFS"}
                                      </ElTag>
                                    ) : null}
                                    {file.diff ? (
                                      <ElTag
                                        data-r9445fc62={""}
                                        type={"info"}
                                        size={"small"}
                                      >
                                        {"Diff"}
                                      </ElTag>
                                    ) : null}
                                  </div>
                                  <span
                                    data-r9445fc62={""}
                                    className={classes(
                                      "text-xs text-gray-500 flex-shrink-0",
                                    )}
                                  >
                                    {file.previous_size &&
                                    file.size_bytes !== file.previous_size ? (
                                      <span data-r9445fc62={""}>
                                        {display(
                                          _ctx.formatBytes(file.previous_size),
                                        )}
                                        {" → "}
                                        {display(
                                          _ctx.formatBytes(file.size_bytes),
                                        )}
                                      </span>
                                    ) : (
                                      <span data-r9445fc62={""}>
                                        {display(
                                          _ctx.formatBytes(file.size_bytes),
                                        )}
                                      </span>
                                    )}
                                  </span>
                                </div>
                              </>
                            ),
                          }}
                        >
                          <div
                            data-r9445fc62={""}
                            className={classes(
                              "p-4 bg-gray-50 dark:bg-gray-900",
                            )}
                          >
                            {_ctx.isImageFile(file.path) ? (
                              <div
                                data-r9445fc62={""}
                                className={classes("space-y-4")}
                              >
                                <div
                                  data-r9445fc62={""}
                                  className={classes(
                                    "text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3",
                                  )}
                                >
                                  {" Image Comparison "}
                                </div>
                                <div
                                  data-r9445fc62={""}
                                  className={classes(
                                    "grid grid-cols-1 md:grid-cols-2 gap-4",
                                  )}
                                >
                                  {(file.type === "changed" ||
                                    file.type === "removed") &&
                                  _ctx.commitData.parent_commit ? (
                                    <div
                                      data-r9445fc62={""}
                                      className={classes("space-y-2")}
                                    >
                                      <div
                                        data-r9445fc62={""}
                                        className={classes(
                                          "text-xs font-semibold text-red-600 dark:text-red-400",
                                        )}
                                      >
                                        {display(
                                          file.type === "removed"
                                            ? "Removed"
                                            : "Before",
                                        )}

                                        {file.previous_size ? (
                                          <span
                                            data-r9445fc62={""}
                                            className={classes(
                                              "ml-2 text-gray-500",
                                            )}
                                          >
                                            {" ("}
                                            {display(
                                              _ctx.formatBytes(
                                                file.previous_size,
                                              ),
                                            )}
                                            {") "}
                                          </span>
                                        ) : null}
                                      </div>
                                      <div
                                        data-r9445fc62={""}
                                        className={classes(
                                          "border-2 border-red-200 dark:border-red-800 rounded p-2 bg-white dark:bg-gray-800",
                                        )}
                                      >
                                        <img
                                          data-r9445fc62={""}
                                          src={_ctx.getImageUrl(
                                            file.path,
                                            _ctx.commitData.parent_commit,
                                          )}
                                          alt={`${file.path} (before)`}
                                          className={classes(
                                            "max-w-full h-auto mx-auto",
                                          )}
                                          style={styleObject(
                                            "max-height: 400px",
                                          )}
                                        />
                                      </div>
                                    </div>
                                  ) : null}
                                  {file.type !== "removed" ? (
                                    <div
                                      data-r9445fc62={""}
                                      className={classes("space-y-2")}
                                    >
                                      <div
                                        data-r9445fc62={""}
                                        className={classes(
                                          "text-xs font-semibold text-green-600 dark:text-green-400",
                                        )}
                                      >
                                        {display(
                                          file.type === "added"
                                            ? "Added"
                                            : "After",
                                        )}

                                        {file.size_bytes ? (
                                          <span
                                            data-r9445fc62={""}
                                            className={classes(
                                              "ml-2 text-gray-500",
                                            )}
                                          >
                                            {" ("}
                                            {display(
                                              _ctx.formatBytes(file.size_bytes),
                                            )}
                                            {") "}
                                          </span>
                                        ) : null}
                                      </div>
                                      <div
                                        data-r9445fc62={""}
                                        className={classes(
                                          "border-2 border-green-200 dark:border-green-800 rounded p-2 bg-white dark:bg-gray-800",
                                        )}
                                      >
                                        <img
                                          data-r9445fc62={""}
                                          src={_ctx.getImageUrl(
                                            file.path,
                                            _ctx.commitData.commit_id,
                                          )}
                                          alt={`${file.path} (after)`}
                                          className={classes(
                                            "max-w-full h-auto mx-auto",
                                          )}
                                          style={styleObject(
                                            "max-height: 400px",
                                          )}
                                        />
                                      </div>
                                    </div>
                                  ) : null}
                                </div>
                                {file.is_lfs ? (
                                  <div
                                    data-r9445fc62={""}
                                    className={classes(
                                      "mt-4 p-3 bg-amber-50 dark:bg-amber-900/20 rounded border border-amber-200 dark:border-amber-800",
                                    )}
                                  >
                                    <div
                                      data-r9445fc62={""}
                                      className={classes(
                                        "flex items-center gap-2 text-sm",
                                      )}
                                    >
                                      <ElTag
                                        data-r9445fc62={""}
                                        type={"warning"}
                                        size={"small"}
                                      >
                                        {"LFS"}
                                      </ElTag>
                                      <span
                                        data-r9445fc62={""}
                                        className={classes(
                                          "text-gray-700 dark:text-gray-300",
                                        )}
                                      >
                                        {"This image is stored using Git LFS"}
                                      </span>
                                    </div>
                                    {file.sha256 ? (
                                      <div
                                        data-r9445fc62={""}
                                        className={classes(
                                          "mt-2 text-xs text-gray-600 dark:text-gray-400",
                                        )}
                                      >
                                        <span
                                          data-r9445fc62={""}
                                          className={classes("font-semibold")}
                                        >
                                          {"SHA256:"}
                                        </span>
                                        <code
                                          data-r9445fc62={""}
                                          className={classes(
                                            "ml-2 font-mono break-all",
                                          )}
                                        >
                                          {display(file.sha256)}
                                        </code>
                                      </div>
                                    ) : null}
                                  </div>
                                ) : null}
                              </div>
                            ) : file.diff &&
                              _ctx.isTextRenderable(file.diff, file.path) ? (
                              <div
                                data-r9445fc62={""}
                                className={classes("diff-viewer")}
                              >
                                <pre
                                  data-r9445fc62={""}
                                  className={classes(
                                    "text-xs overflow-x-auto p-4 bg-white dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-700",
                                  )}
                                >
                                  <code
                                    data-r9445fc62={""}
                                    dangerouslySetInnerHTML={{
                                      __html: _ctx.renderDiff(file.diff),
                                    }}
                                  ></code>
                                </pre>
                              </div>
                            ) : file.is_lfs ||
                              _ctx.isBinaryFile(file.path) ||
                              !file.diff ? (
                              <div
                                data-r9445fc62={""}
                                className={classes("space-y-3")}
                              >
                                <div
                                  data-r9445fc62={""}
                                  className={classes(
                                    "text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3",
                                  )}
                                >
                                  {display(
                                    file.is_lfs
                                      ? "Large File (LFS)"
                                      : "Binary File",
                                  )}
                                </div>
                                {file.previous_sha256 || file.previous_size ? (
                                  <div
                                    data-r9445fc62={""}
                                    className={classes("space-y-2")}
                                  >
                                    <div
                                      data-r9445fc62={""}
                                      className={classes(
                                        "text-xs font-semibold text-gray-600 dark:text-gray-400",
                                      )}
                                    >
                                      {" Before: "}
                                    </div>
                                    <div
                                      data-r9445fc62={""}
                                      className={classes(
                                        "bg-red-50 dark:bg-red-900/20 p-3 rounded border border-red-200 dark:border-red-800",
                                      )}
                                    >
                                      {file.previous_size ? (
                                        <div
                                          data-r9445fc62={""}
                                          className={classes("text-sm mb-2")}
                                        >
                                          <span
                                            data-r9445fc62={""}
                                            className={classes(
                                              "text-gray-600 dark:text-gray-400",
                                            )}
                                          >
                                            {"Size:"}
                                          </span>
                                          <code
                                            data-r9445fc62={""}
                                            className={classes(
                                              "ml-2 text-red-700 dark:text-red-400",
                                            )}
                                          >
                                            {display(
                                              _ctx.formatBytes(
                                                file.previous_size,
                                              ),
                                            )}
                                          </code>
                                        </div>
                                      ) : null}
                                      {file.previous_sha256 ? (
                                        <div
                                          data-r9445fc62={""}
                                          className={classes("text-sm")}
                                        >
                                          <span
                                            data-r9445fc62={""}
                                            className={classes(
                                              "text-gray-600 dark:text-gray-400",
                                            )}
                                          >
                                            {"SHA256:"}
                                          </span>
                                          <code
                                            data-r9445fc62={""}
                                            className={classes(
                                              "ml-2 font-mono text-xs text-red-700 dark:text-red-400 break-all",
                                            )}
                                          >
                                            {display(file.previous_sha256)}
                                          </code>
                                        </div>
                                      ) : null}
                                    </div>
                                  </div>
                                ) : null}
                                {file.sha256 || file.size_bytes ? (
                                  <div
                                    data-r9445fc62={""}
                                    className={classes("space-y-2")}
                                  >
                                    <div
                                      data-r9445fc62={""}
                                      className={classes(
                                        "text-xs font-semibold text-gray-600 dark:text-gray-400",
                                      )}
                                    >
                                      {" After: "}
                                    </div>
                                    <div
                                      data-r9445fc62={""}
                                      className={classes(
                                        "bg-green-50 dark:bg-green-900/20 p-3 rounded border border-green-200 dark:border-green-800",
                                      )}
                                    >
                                      {file.size_bytes ? (
                                        <div
                                          data-r9445fc62={""}
                                          className={classes("text-sm mb-2")}
                                        >
                                          <span
                                            data-r9445fc62={""}
                                            className={classes(
                                              "text-gray-600 dark:text-gray-400",
                                            )}
                                          >
                                            {"Size:"}
                                          </span>
                                          <code
                                            data-r9445fc62={""}
                                            className={classes(
                                              "ml-2 text-green-700 dark:text-green-400",
                                            )}
                                          >
                                            {display(
                                              _ctx.formatBytes(file.size_bytes),
                                            )}
                                          </code>
                                        </div>
                                      ) : null}
                                      {file.sha256 ? (
                                        <div
                                          data-r9445fc62={""}
                                          className={classes("text-sm")}
                                        >
                                          <span
                                            data-r9445fc62={""}
                                            className={classes(
                                              "text-gray-600 dark:text-gray-400",
                                            )}
                                          >
                                            {"SHA256:"}
                                          </span>
                                          <code
                                            data-r9445fc62={""}
                                            className={classes(
                                              "ml-2 font-mono text-xs text-green-700 dark:text-green-400 break-all",
                                            )}
                                          >
                                            {display(file.sha256)}
                                          </code>
                                        </div>
                                      ) : null}
                                    </div>
                                  </div>
                                ) : null}
                                {file.type !== "removed" ? (
                                  <div
                                    data-r9445fc62={""}
                                    className={classes("mt-3")}
                                  >
                                    <ElButton
                                      data-r9445fc62={""}
                                      size={"small"}
                                      onClick={(_$event) => {
                                        _ctx.viewFile(file.path);
                                      }}
                                      icon={"View"}
                                    >
                                      {" View File "}
                                    </ElButton>
                                  </div>
                                ) : null}
                              </div>
                            ) : file.type === "added" ? (
                              <div data-r9445fc62={""}>
                                <div
                                  data-r9445fc62={""}
                                  className={classes(
                                    "text-xs text-green-600 dark:text-green-400 mb-2",
                                  )}
                                >
                                  {" New file created "}
                                </div>
                                <ElButton
                                  data-r9445fc62={""}
                                  size={"small"}
                                  onClick={(_$event) => {
                                    _ctx.viewFile(file.path);
                                  }}
                                  icon={"View"}
                                >
                                  {" View File "}
                                </ElButton>
                              </div>
                            ) : file.type === "removed" ? (
                              <div data-r9445fc62={""}>
                                <div
                                  data-r9445fc62={""}
                                  className={classes(
                                    "text-xs text-red-600 dark:text-red-400",
                                  )}
                                >
                                  {" File deleted "}
                                </div>
                              </div>
                            ) : (
                              <div
                                data-r9445fc62={""}
                                className={classes("text-xs text-gray-500")}
                              >
                                <div
                                  data-r9445fc62={""}
                                  className={classes("mb-2")}
                                >
                                  {display(
                                    file.size_bytes > 1000000
                                      ? "File too large to show diff (>1MB)"
                                      : "Diff not available",
                                  )}
                                </div>
                                {file.type !== "removed" ? (
                                  <ElButton
                                    data-r9445fc62={""}
                                    size={"small"}
                                    onClick={(_$event) => {
                                      _ctx.viewFile(file.path);
                                    }}
                                    icon={"View"}
                                  >
                                    {" View File "}
                                  </ElButton>
                                ) : null}
                              </div>
                            )}
                          </div>
                        </ElCollapseItem>
                      ),
                      undefined,
                    )}
                  </>
                </ElCollapse>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
});

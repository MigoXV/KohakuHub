import {
  Button,
  Checkbox,
  Dialog as MinaDialog,
  Loading,
} from "@eacsu/mina-ui";

import { ChoiceField, showMessage, ModelInput } from "@shared/ui";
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
import { RepositorySubpageHeader } from "@/components/repo/RepositoryHeader";
import { copyToClipboard } from "@/utils/clipboard";
import { useAuthStore } from "@/stores/auth";
import * as UI from "@shared/ui";
const { ElIcon, ElAlert, ElTag, ElCollapse, ElCollapseItem } = UI;
import axios from "axios";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";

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
  const auth = useAuthStore();
  const route = $route;
  const router = $router;
  const type = derived(() => route.params.type);
  const namespace = derived(() => route.params.namespace);
  const name = derived(() => route.params.name);
  const commitId = derived(() => route.params.commit_id);
  const repoId = derived(() => `${namespace.value}/${name.value}`);
  const repositoryLink = derived(() => {
    const owner = encodeURIComponent(namespace.value);
    return `/${type.value}s/${owner}/${encodeURIComponent(name.value)}`;
  });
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
      showMessage.success("已创建撤销提交");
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
        showMessage.error("Revert conflict: " + errorMsg);
      } else {
        showMessage.error(errorMsg);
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
      showMessage.success("已创建重置提交");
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
        showMessage.error("LFS files missing: " + errorMsg);
      } else {
        showMessage.error(errorMsg);
      }
    } finally {
      resetting.value = false;
    }
  }
  function formatDate(timestamp) {
    if (!timestamp) return "未知";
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
          label: "新增",
          type: "success",
        };
      case "removed":
        return {
          label: "删除",
          type: "danger",
        };
      case "changed":
        return {
          label: "修改",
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
    let before, after;
    return diff
      .replace(/\n$/, "")
      .split("\n")
      .map((line, index) => {
        const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
        if (hunk) {
          before = Number(hunk[1]);
          after = Number(hunk[2]);
        }
        if (before == null || hunk || !/^[+ -]/.test(line)) {
          return (
            <span className="diff-context" key={index}>
              {line}
              {"\n"}
            </span>
          );
        }
        const addition = line.startsWith("+");
        const deletion = line.startsWith("-");
        return (
          <span
            className={classes([
              "diff-line",
              addition && "diff-addition",
              deletion && "diff-deletion",
            ])}
            key={index}
          >
            <span aria-hidden="true">{addition ? "" : before++}</span>
            <span aria-hidden="true">{deletion ? "" : after++}</span>
            <span>
              {line}
              {"\n"}
            </span>
          </span>
        );
      });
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
      get repositoryLink() {
        return repositoryLink;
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
      get showMessage() {
        return showMessage;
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
        data-r9445fc62={""}
        className="container-main repo-page-reading repo-commit-page"
      >
        <RepositorySubpageHeader
          type={_ctx.type}
          namespace={_ctx.namespace}
          name={_ctx.name}
          revision={_ctx.commitId}
          historyRevision={route.query.revision || "main"}
          tab="commits"
        />
        <div className="commit-navigation">
          <RouterLink
            to={
              _ctx.repositoryLink +
              "/commits/" +
              encodeURIComponent(route.query.revision || "main")
            }
          >
            ← 全部提交记录
          </RouterLink>
          <RouterLink
            to={
              _ctx.repositoryLink + "/tree/" + encodeURIComponent(_ctx.commitId)
            }
          >
            浏览此版本 →
          </RouterLink>
        </div>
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
                "i-carbon-warning text-6xl text-accent mb-4 inline-block",
              )}
            ></div>
            <h2
              data-r9445fc62={""}
              className={classes("text-2xl font-bold mb-2")}
            >
              {"无法加载提交"}
            </h2>
            <p
              data-r9445fc62={""}
              className={classes("text-muted dark:text-muted")}
            >
              {display(_ctx.error)}
            </p>
            <Button
              variant="primary"
              data-r9445fc62={""}
              onClick={(_$event) => {
                _ctx.$router.back();
              }}
              className={classes("mt-4")}
            >
              {" 返回 "}
            </Button>
          </div>
        ) : _ctx.commitData ? (
          <div data-r9445fc62={""}>
            <div data-r9445fc62={""} className={classes("card mb-6")}>
              <div
                data-r9445fc62={""}
                className={classes("flex items-start gap-4 mb-4")}
              >
                <div data-r9445fc62={""} className={classes("flex-1 min-w-0")}>
                  <h1 data-r9445fc62={""} className="commit-title">
                    {display(_ctx.commitData.message)}
                  </h1>
                  <div
                    data-r9445fc62={""}
                    className={classes(
                      "flex flex-wrap gap-4 text-sm text-muted dark:text-muted",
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
                          "text-accent dark:text-accent hover:underline",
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
                          "bg-subtle dark:bg-page px-2 py-1 rounded text-xs",
                        )}
                      >
                        {display(_ctx.commitData.commit_id?.substring(0, 8))}
                      </code>
                      <Button
                        variant="ghost"
                        type="button"
                        aria-label="复制提交编号"
                        className="dataset-name-button"
                        onClick={async () => {
                          if (await copyToClipboard(_ctx.commitId))
                            showMessage.success("提交编号已复制");
                          else showMessage.error("复制失败");
                        }}
                      >
                        <span className="i-carbon-copy" />
                      </Button>
                    </div>
                  </div>
                  {_ctx.commitData.description ? (
                    <div
                      data-r9445fc62={""}
                      className={classes("mt-3 text-ink dark:text-muted")}
                    >
                      {display(_ctx.commitData.description)}
                    </div>
                  ) : null}
                </div>
              </div>
              {auth.canWriteToNamespace(_ctx.namespace) && (
                <div data-r9445fc62={""} className={classes("flex gap-3 mb-4")}>
                  <Button
                    data-tone="danger"
                    data-size={"small"}
                    data-r9445fc62={""}
                    onClick={_ctx.showRevertDialog}
                  >
                    <div
                      data-r9445fc62={""}
                      className={classes("i-carbon-undo inline-block mr-1")}
                    ></div>
                    {" 撤销提交 "}
                  </Button>
                  <Button
                    data-tone="danger"
                    data-size={"small"}
                    data-r9445fc62={""}
                    onClick={_ctx.showResetDialog}
                  >
                    <div
                      data-r9445fc62={""}
                      className={classes("i-carbon-reset inline-block mr-1")}
                    ></div>
                    {" 重置到此状态 "}
                  </Button>
                </div>
              )}
              {_ctx.commitData.parent_commit ? (
                <div
                  data-r9445fc62={""}
                  className={classes(
                    "pt-3 border-t border-line dark:border-line",
                  )}
                >
                  <div
                    data-r9445fc62={""}
                    className={classes("flex items-center gap-2 text-sm")}
                  >
                    <span
                      data-r9445fc62={""}
                      className={classes("text-muted dark:text-muted")}
                    >
                      {"父提交"}
                    </span>
                    <code
                      data-r9445fc62={""}
                      className={classes(
                        "bg-subtle dark:bg-page px-2 py-1 rounded text-xs",
                      )}
                    >
                      {display(_ctx.commitData.parent_commit?.substring(0, 8))}
                    </code>
                  </div>
                </div>
              ) : null}
            </div>
            <MinaDialog
              title={"撤销提交"}
              size="md"
              open={!!_ctx.revertDialogVisible}
              onOpenChange={($event) => {
                _ctx.revertDialogVisible = $event;
              }}
              busy={!!_ctx.reverting}
              footer={
                <>
                  <Button
                    data-r9445fc62={""}
                    onClick={(_$event) => {
                      _ctx.revertDialogVisible = false;
                    }}
                  >
                    {"取消"}
                  </Button>
                  <Button
                    data-tone="warning"
                    aria-busy={!!_ctx.reverting}
                    disabled={_ctx.reverting}
                    data-r9445fc62={""}
                    onClick={_ctx.doRevert}
                  >
                    {_ctx.reverting && <Loading label="" />}
                    {"确认撤销"}
                  </Button>
                </>
              }
            >
              <div data-r9445fc62={""} className={classes("space-y-4")}>
                <p
                  data-r9445fc62={""}
                  className={classes("text-ink dark:text-muted")}
                >
                  {"将创建一次新提交，撤销以下提交引入的更改。"}
                  <code
                    data-r9445fc62={""}
                    className={classes(
                      "bg-subtle dark:bg-page px-2 py-1 rounded text-xs",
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
                      <>{"撤销后，原提交仍保留在历史记录中。"}</>
                    ),
                  }}
                ></ElAlert>
                <div data-r9445fc62={""}>
                  <label
                    data-r9445fc62={""}
                    className={classes("block text-sm font-medium mb-2")}
                  >
                    {"目标分支"}
                  </label>
                  <ChoiceField
                    data-r9445fc62={""}
                    placeholder={"选择分支"}
                    className={classes("w-full")}
                    label={"选择分支"}
                    value={_ctx.selectedBranch}
                    onValueChange={($event) => {
                      _ctx.selectedBranch = $event;
                    }}
                    options={[{ value: "main", label: "main" }]}
                  />
                </div>
                <div data-r9445fc62={""}>
                  <label className="hub-check">
                    <Checkbox
                      checked={!!(_ctx.revertForce ?? undefined)}
                      onChange={(e) =>
                        (($event) => {
                          _ctx.revertForce = $event;
                        })(e.target.checked)
                      }
                    />
                    {"忽略冲突并强制撤销"}
                  </label>
                </div>
              </div>
            </MinaDialog>
            <MinaDialog
              title={"重置分支到此提交"}
              size="md"
              open={!!_ctx.resetDialogVisible}
              onOpenChange={($event) => {
                _ctx.resetDialogVisible = $event;
              }}
              busy={!!_ctx.resetting}
              footer={
                <>
                  <Button
                    data-r9445fc62={""}
                    onClick={(_$event) => {
                      _ctx.resetDialogVisible = false;
                    }}
                  >
                    {"取消"}
                  </Button>
                  <Button
                    variant="primary"
                    aria-busy={!!_ctx.resetting}
                    disabled={_ctx.resetting}
                    data-r9445fc62={""}
                    onClick={_ctx.doReset}
                  >
                    {_ctx.resetting && <Loading label="" />}
                    {"创建重置提交"}
                  </Button>
                </>
              }
            >
              <div data-r9445fc62={""} className={classes("space-y-4")}>
                <p
                  data-r9445fc62={""}
                  className={classes("text-ink dark:text-muted")}
                >
                  {"将创建一次新提交，把分支恢复到以下版本。"}
                  <code
                    data-r9445fc62={""}
                    className={classes(
                      "bg-subtle dark:bg-page px-2 py-1 rounded text-xs",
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
                      <>{"重置后，仍可在提交记录中查看此版本之后的更改。"}</>
                    ),
                  }}
                ></ElAlert>
                <div data-r9445fc62={""}>
                  <label
                    data-r9445fc62={""}
                    className={classes("block text-sm font-medium mb-2")}
                  >
                    {"目标分支"}
                  </label>
                  <ChoiceField
                    data-r9445fc62={""}
                    placeholder={"选择分支"}
                    className={classes("w-full")}
                    label={"选择分支"}
                    value={_ctx.selectedBranch}
                    onValueChange={($event) => {
                      _ctx.selectedBranch = $event;
                    }}
                    options={[{ value: "main", label: "main" }]}
                  />
                </div>
                <div data-r9445fc62={""}>
                  <label
                    data-r9445fc62={""}
                    className={classes("block text-sm font-medium mb-2")}
                  >
                    {"提交说明（可选）"}
                  </label>
                  <ModelInput
                    data-r9445fc62={""}
                    value={_ctx.resetMessage ?? undefined}
                    onValueChange={($event) => {
                      _ctx.resetMessage = $event;
                    }}
                    placeholder={"恢复到之前的版本"}
                    type={"textarea"}
                    rows={2}
                  />
                </div>
                <div data-r9445fc62={""}>
                  <label className="hub-check">
                    <Checkbox
                      checked={!!(_ctx.resetForce ?? undefined)}
                      onChange={(e) =>
                        (($event) => {
                          _ctx.resetForce = $event;
                        })(e.target.checked)
                      }
                    />
                    {"强制重置（main 分支需要勾选）"}
                  </label>
                </div>
              </div>
            </MinaDialog>
            <div data-r9445fc62={""} className={classes("card")}>
              <h2
                data-r9445fc62={""}
                className={classes(
                  "text-lg font-medium mb-4 flex items-center gap-2",
                )}
              >
                更改的文件
                <span className="text-sm text-muted">
                  {_ctx.commitData.files?.length || 0} 个
                </span>
              </h2>
              {!_ctx.commitData.files || _ctx.commitData.files.length === 0 ? (
                <div
                  data-r9445fc62={""}
                  className={classes(
                    "text-center py-12 text-muted dark:text-muted",
                  )}
                >
                  <div
                    data-r9445fc62={""}
                    className={classes(
                      "i-carbon-document-blank text-6xl mb-4 inline-block",
                    )}
                  ></div>
                  <p data-r9445fc62={""}>{"此次提交没有文件变更"}</p>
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
                          defaultOpen={___index === 0}
                          key={file.path}
                          name={file.path}
                          slots={{
                            title: (__slot) => (
                              <>
                                <div
                                  data-r9445fc62={""}
                                  className={classes(
                                    "flex items-center gap-3 flex-1 min-w-0 py-1",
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
                                        {"差异"}
                                      </ElTag>
                                    ) : null}
                                  </div>
                                  <span
                                    data-r9445fc62={""}
                                    className={classes(
                                      "text-xs text-muted flex-shrink-0",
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
                            className={classes("p-4 bg-page dark:bg-page")}
                          >
                            {_ctx.isImageFile(file.path) ? (
                              <div
                                data-r9445fc62={""}
                                className={classes("space-y-4")}
                              >
                                <div
                                  data-r9445fc62={""}
                                  className={classes(
                                    "text-sm font-semibold text-ink dark:text-muted mb-3",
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
                                          "text-xs font-semibold text-accent dark:text-accent",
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
                                              "ml-2 text-muted",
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
                                          "border-2 border-emphasis dark:border-emphasis rounded p-2 bg-surface dark:bg-page",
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
                                          "text-xs font-semibold text-accent dark:text-accent",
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
                                              "ml-2 text-muted",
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
                                          "border-2 border-emphasis dark:border-emphasis rounded p-2 bg-surface dark:bg-page",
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
                                          "text-ink dark:text-muted",
                                        )}
                                      >
                                        {"This image is stored using Git LFS"}
                                      </span>
                                    </div>
                                    {file.sha256 ? (
                                      <div
                                        data-r9445fc62={""}
                                        className={classes(
                                          "mt-2 text-xs text-muted dark:text-muted",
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
                                  className={classes("overflow-x-auto")}
                                >
                                  <code>{_ctx.renderDiff(file.diff)}</code>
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
                                    "text-sm font-semibold text-ink dark:text-muted mb-3",
                                  )}
                                >
                                  {display(
                                    file.is_lfs
                                      ? "Large File (LFS)"
                                      : "二进制文件",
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
                                        "text-xs font-semibold text-muted dark:text-muted",
                                      )}
                                    >
                                      {" Before: "}
                                    </div>
                                    <div
                                      data-r9445fc62={""}
                                      className={classes(
                                        "bg-page dark:bg-page p-3 rounded border border-emphasis dark:border-emphasis",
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
                                              "text-muted dark:text-muted",
                                            )}
                                          >
                                            {"大小"}
                                          </span>
                                          <code
                                            data-r9445fc62={""}
                                            className={classes(
                                              "ml-2 text-accent dark:text-accent",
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
                                              "text-muted dark:text-muted",
                                            )}
                                          >
                                            {"SHA256:"}
                                          </span>
                                          <code
                                            data-r9445fc62={""}
                                            className={classes(
                                              "ml-2 font-mono text-xs text-accent dark:text-accent break-all",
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
                                        "text-xs font-semibold text-muted dark:text-muted",
                                      )}
                                    >
                                      {" After: "}
                                    </div>
                                    <div
                                      data-r9445fc62={""}
                                      className={classes(
                                        "bg-page dark:bg-page p-3 rounded border border-emphasis dark:border-emphasis",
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
                                              "text-muted dark:text-muted",
                                            )}
                                          >
                                            {"大小"}
                                          </span>
                                          <code
                                            data-r9445fc62={""}
                                            className={classes(
                                              "ml-2 text-accent dark:text-accent",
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
                                              "text-muted dark:text-muted",
                                            )}
                                          >
                                            {"SHA256:"}
                                          </span>
                                          <code
                                            data-r9445fc62={""}
                                            className={classes(
                                              "ml-2 font-mono text-xs text-accent dark:text-accent break-all",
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
                                    <Button
                                      data-size={"small"}
                                      data-r9445fc62={""}
                                      onClick={(_$event) => {
                                        _ctx.viewFile(file.path);
                                      }}
                                    >
                                      {" View File "}
                                    </Button>
                                  </div>
                                ) : null}
                              </div>
                            ) : file.type === "added" ? (
                              <div data-r9445fc62={""}>
                                <div
                                  data-r9445fc62={""}
                                  className={classes(
                                    "text-xs text-accent dark:text-accent mb-2",
                                  )}
                                >
                                  {" New file created "}
                                </div>
                                <Button
                                  data-size={"small"}
                                  data-r9445fc62={""}
                                  onClick={(_$event) => {
                                    _ctx.viewFile(file.path);
                                  }}
                                >
                                  {" View File "}
                                </Button>
                              </div>
                            ) : file.type === "removed" ? (
                              <div data-r9445fc62={""}>
                                <div
                                  data-r9445fc62={""}
                                  className={classes(
                                    "text-xs text-accent dark:text-accent",
                                  )}
                                >
                                  {" File deleted "}
                                </div>
                              </div>
                            ) : (
                              <div
                                data-r9445fc62={""}
                                className={classes("text-xs text-muted")}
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
                                  <Button
                                    data-size={"small"}
                                    data-r9445fc62={""}
                                    onClick={(_$event) => {
                                      _ctx.viewFile(file.path);
                                    }}
                                  >
                                    {" View File "}
                                  </Button>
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

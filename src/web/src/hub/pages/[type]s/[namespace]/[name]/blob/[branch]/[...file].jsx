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
  ElIcon,
  ElButton,
  ElTag,
  ElRadioGroup,
  ElRadioButton,
} = UI;
import MarkdownViewer from "@/components/common/MarkdownViewer.jsx";
import CodeViewer from "@/components/common/CodeViewer.jsx";
import { copyToClipboard } from "@/utils/clipboard";
import { ElMessage, ElMessageBox } from "@shared/ui";
import { useAuthStore } from "@/stores/auth";
import { repoAPI } from "@/utils/api";
export default view(function Page_____file_({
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

  // Route params
  const repoType = derived(() => {
    const path = route.path;
    if (path.includes("/models/")) return "model";
    if (path.includes("/datasets/")) return "dataset";
    if (path.includes("/spaces/")) return "space";
    return "model";
  });
  const namespace = derived(() => route.params.namespace);
  const name = derived(() => route.params.name);
  const branch = derived(() => route.params.branch || "main");
  const filePath = derived(() => route.params.file || "");

  // Constants
  const maxPreviewSize = 100 * 1000; // 100KB

  // State
  const loading = cell(true);
  const error = cell(null);
  const fileContent = cell("");
  const fileSize = cell(0);
  const fileHeaders = cell({});
  const markdownView = cell("preview");
  const deleting = cell(false);

  // Computed
  const repoTypeLabel = derived(() => {
    const labels = {
      model: "Models",
      dataset: "Datasets",
      space: "Spaces",
    };
    return labels[repoType.value] || "Models";
  });
  const fileName = derived(() => {
    const parts = filePath.value.split("/");
    return parts[parts.length - 1] || "unknown";
  });
  const fileExtension = derived(() => {
    const match = fileName.value.match(/\.([^.]+)$/);
    return match ? match[1].toLowerCase() : "";
  });
  const pathSegments = derived(() => {
    return filePath.value ? filePath.value.split("/").filter(Boolean) : [];
  });
  const fileUrl = derived(() => {
    return `/${repoType.value}s/${namespace.value}/${name.value}/resolve/${branch.value}/${filePath.value}`;
  });
  const languageLabel = derived(() => {
    const langMap = {
      js: "JavaScript",
      ts: "TypeScript",
      py: "Python",
      java: "Java",
      cpp: "C++",
      c: "C",
      cs: "C#",
      go: "Go",
      rs: "Rust",
      rb: "Ruby",
      php: "PHP",
      swift: "Swift",
      kt: "Kotlin",
      scala: "Scala",
      html: "HTML",
      css: "CSS",
      scss: "SCSS",
      json: "JSON",
      xml: "XML",
      yaml: "YAML",
      yml: "YAML",
      toml: "TOML",
      ini: "INI",
      sh: "Shell",
      bash: "Bash",
      sql: "SQL",
      r: "R",
      m: "MATLAB",
      jl: "Julia",
    };
    return langMap[fileExtension.value] || fileExtension.value.toUpperCase();
  });
  const lineCount = derived(() => {
    return fileContent.value ? fileContent.value.split("\n").length : 0;
  });
  const isImage = derived(() => {
    return ["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp", "ico"].includes(
      fileExtension.value,
    );
  });
  const isVideo = derived(() => {
    return ["mp4", "webm", "ogg", "mov", "avi"].includes(fileExtension.value);
  });
  const isAudio = derived(() => {
    return ["mp3", "wav", "ogg", "flac", "m4a", "aac"].includes(
      fileExtension.value,
    );
  });
  const isPDF = derived(() => {
    return fileExtension.value === "pdf";
  });
  const isMarkdown = derived(() => {
    return ["md", "markdown"].includes(fileExtension.value);
  });
  const isTextFile = derived(() => {
    const textExtensions = [
      "txt",
      "log",
      "csv",
      "tsv",
      "js",
      "ts",
      "jsx",
      "tsx",
      "vue",
      "py",
      "java",
      "cpp",
      "c",
      "h",
      "hpp",
      "cs",
      "go",
      "rs",
      "rb",
      "php",
      "swift",
      "kt",
      "scala",
      "m",
      "r",
      "jl",
      "html",
      "htm",
      "css",
      "scss",
      "sass",
      "less",
      "json",
      "xml",
      "yaml",
      "yml",
      "toml",
      "ini",
      "cfg",
      "conf",
      "sh",
      "bash",
      "zsh",
      "fish",
      "ps1",
      "bat",
      "cmd",
      "sql",
      "graphql",
      "proto",
      "dockerfile",
      "makefile",
      "gitignore",
      "env",
      "editorconfig",
      "eslintrc",
      "prettierrc",
    ];
    return (
      textExtensions.includes(fileExtension.value) ||
      fileName.value.toLowerCase().includes("dockerfile")
    );
  });
  const canPreviewText = derived(() => {
    return (
      isTextFile.value && fileSize.value <= maxPreviewSize && !isMarkdown.value
    );
  });
  const tooLargeMessage = derived(() => {
    if (fileSize.value > maxPreviewSize && isTextFile.value) {
      return "File Too Large";
    }
    if (isImage.value || isVideo.value || isAudio.value || isPDF.value) {
      return "Media File";
    }
    return "Binary File";
  });
  const canEdit = derived(() => {
    // Only allow editing text files that are not too large
    // Check if user can write to this namespace (own repo or org member)
    return (
      authStore.isAuthenticated &&
      authStore.canWriteToNamespace(namespace.value) &&
      (isTextFile.value || isMarkdown.value) &&
      fileSize.value <= maxPreviewSize
    );
  });
  const canDelete = derived(() => {
    // Allow deleting files if user has write access to the namespace
    return (
      authStore.isAuthenticated &&
      authStore.canWriteToNamespace(namespace.value)
    );
  });

  // Methods
  function getFileIcon(filename) {
    const ext = filename.split(".").pop()?.toLowerCase();
    if (isImage.value) return "i-carbon-image text-purple-500";
    if (isVideo.value) return "i-carbon-video text-red-500";
    if (isAudio.value) return "i-carbon-music text-green-500";
    if (isPDF.value) return "i-carbon-document-pdf text-red-600";
    if (isMarkdown.value) return "i-carbon-logo-markdown text-blue-500";
    if (["js", "ts", "jsx", "tsx"].includes(ext))
      return "i-carbon-code text-yellow-500";
    if (["py"].includes(ext)) return "i-carbon-code text-blue-600";
    if (["json", "xml", "yaml", "yml"].includes(ext))
      return "i-carbon-data-structured text-orange-500";
    if (["zip", "tar", "gz", "rar", "7z"].includes(ext))
      return "i-carbon-zip-archive text-gray-500";
    return "i-carbon-document text-gray-500";
  }
  function formatSize(bytes) {
    if (!bytes || bytes === 0) return "0 B";
    if (bytes < 1000) return bytes + " B";
    if (bytes < 1000 * 1000) return (bytes / 1000).toFixed(1) + " KB";
    if (bytes < 1000 * 1000 * 1000)
      return (bytes / (1000 * 1000)).toFixed(1) + " MB";
    return (bytes / (1000 * 1000 * 1000)).toFixed(1) + " GB";
  }
  async function loadFileInfo() {
    loading.value = true;
    error.value = null;
    try {
      // Note: Presigned URLs are signed for GET method only
      // HEAD requests will fail with 403/signature mismatch
      // For text/markdown files, we fetch content directly (GET)
      // For media files, size is not critical - browser will handle it

      // Load content if it's previewable text
      if (canPreviewText.value || isMarkdown.value) {
        let retries = 0;
        const maxRetries = 10;
        while (retries < maxRetries) {
          const response = await fetch(fileUrl.value);
          if (response.ok) {
            fileSize.value = parseInt(
              response.headers.get("content-length") || "0",
            );
            fileHeaders.value = Object.fromEntries(response.headers.entries());
            fileContent.value = await response.text();
            break;
          }

          // If 404, might be commit still processing - retry
          if (response.status === 404 && retries < maxRetries - 1) {
            console.log(
              `File not ready yet (attempt ${retries + 1}/${maxRetries}), retrying...`,
            );
            await new Promise((resolve) => setTimeout(resolve, 500)); // Wait 500ms
            retries++;
            continue;
          }

          // Other errors or max retries reached
          throw new Error("File not found");
        }
      } else {
        // For media/binary files, we don't need size upfront
        // Just set a flag that file exists (img/video tags will handle loading)
        // If they fail to load, browser will show broken image/video
        fileSize.value = 0; // Unknown, will be loaded by browser
        fileHeaders.value = {};
      }
    } catch (err) {
      error.value = err.message || "Failed to load file";
      console.error("Failed to load file:", err);
    } finally {
      loading.value = false;
    }
  }
  function downloadFile() {
    window.open(fileUrl.value, "_blank");
  }
  async function copyFileUrl() {
    const fullUrl = window.location.origin + fileUrl.value;
    const success = await copyToClipboard(fullUrl);
    if (success) {
      ElMessage.success("File URL copied to clipboard");
    } else {
      ElMessage.error("Failed to copy");
    }
  }
  async function copyContent() {
    const success = await copyToClipboard(fileContent.value);
    if (success) {
      ElMessage.success("Content copied to clipboard");
    } else {
      ElMessage.error("Failed to copy");
    }
  }
  function navigateToFolder(folderPath) {
    // Navigate back to tree viewer with the folder path
    router.push(
      `/${repoType.value}s/${namespace.value}/${name.value}/tree/${branch.value}/${folderPath}`,
    );
  }
  function editFile() {
    router.push(
      `/${repoType.value}s/${namespace.value}/${name.value}/edit/${branch.value}/${filePath.value}`,
    );
  }
  async function confirmDeleteFile() {
    try {
      await ElMessageBox.confirm(
        `Are you sure you want to delete "${fileName.value}"? This action cannot be undone.`,
        "Delete File",
        {
          confirmButtonText: "Delete",
          cancelButtonText: "Cancel",
          type: "warning",
          confirmButtonClass: "el-button--danger",
        },
      );

      // User confirmed, proceed with deletion
      await deleteFile();
    } catch {
      // User cancelled - do nothing
    }
  }
  async function deleteFile() {
    deleting.value = true;
    try {
      // Create commit with deletedFile operation
      await repoAPI.commitFiles(
        repoType.value,
        namespace.value,
        name.value,
        branch.value,
        {
          message: `Delete ${filePath.value}`,
          operations: [
            {
              operation: "deletedFile",
              path: filePath.value,
            },
          ],
        },
      );
      ElMessage.success(`File "${fileName.value}" deleted successfully`);

      // Navigate back to folder or repo root
      if (pathSegments.value.length > 1) {
        const folderPath = pathSegments.value.slice(0, -1).join("/");
        router.push(
          `/${repoType.value}s/${namespace.value}/${name.value}/tree/${branch.value}/${folderPath}`,
        );
      } else {
        router.push(
          `/${repoType.value}s/${namespace.value}/${name.value}/tree/${branch.value}`,
        );
      }
    } catch (err) {
      console.error("Failed to delete file:", err);
      const errorMsg =
        err.response?.data?.detail?.error || "Failed to delete file";
      ElMessage.error(errorMsg);
    } finally {
      deleting.value = false;
    }
  }

  // Lifecycle
  __life.onMount(() => {
    loadFileInfo();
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
      get repoType() {
        return repoType;
      },
      get namespace() {
        return namespace;
      },
      get name() {
        return name;
      },
      get branch() {
        return branch;
      },
      get filePath() {
        return filePath;
      },
      get maxPreviewSize() {
        return maxPreviewSize;
      },
      get loading() {
        return loading;
      },
      get error() {
        return error;
      },
      get fileContent() {
        return fileContent;
      },
      get fileSize() {
        return fileSize;
      },
      get fileHeaders() {
        return fileHeaders;
      },
      get markdownView() {
        return markdownView;
      },
      get deleting() {
        return deleting;
      },
      get repoTypeLabel() {
        return repoTypeLabel;
      },
      get fileName() {
        return fileName;
      },
      get fileExtension() {
        return fileExtension;
      },
      get pathSegments() {
        return pathSegments;
      },
      get fileUrl() {
        return fileUrl;
      },
      get languageLabel() {
        return languageLabel;
      },
      get lineCount() {
        return lineCount;
      },
      get isImage() {
        return isImage;
      },
      get isVideo() {
        return isVideo;
      },
      get isAudio() {
        return isAudio;
      },
      get isPDF() {
        return isPDF;
      },
      get isMarkdown() {
        return isMarkdown;
      },
      get isTextFile() {
        return isTextFile;
      },
      get canPreviewText() {
        return canPreviewText;
      },
      get tooLargeMessage() {
        return tooLargeMessage;
      },
      get canEdit() {
        return canEdit;
      },
      get canDelete() {
        return canDelete;
      },
      get getFileIcon() {
        return getFileIcon;
      },
      get formatSize() {
        return formatSize;
      },
      get loadFileInfo() {
        return loadFileInfo;
      },
      get downloadFile() {
        return downloadFile;
      },
      get copyFileUrl() {
        return copyFileUrl;
      },
      get copyContent() {
        return copyContent;
      },
      get navigateToFolder() {
        return navigateToFolder;
      },
      get editFile() {
        return editFile;
      },
      get confirmDeleteFile() {
        return confirmDeleteFile;
      },
      get deleteFile() {
        return deleteFile;
      },
      get MarkdownViewer() {
        return MarkdownViewer;
      },
      get CodeViewer() {
        return CodeViewer;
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
      get useAuthStore() {
        return useAuthStore;
      },
      get repoAPI() {
        return repoAPI;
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
      <div data-r31691f21={""} className={classes("container-main")}>
        <ElBreadcrumb
          data-r31691f21={""}
          separator={"/"}
          className={classes("mb-6 text-gray-700 dark:text-gray-300")}
        >
          <ElBreadcrumbItem
            data-r31691f21={""}
            to={{
              path: "/",
            }}
          >
            {"Home"}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem
            data-r31691f21={""}
            to={{
              path: `/${_ctx.repoType}s`,
            }}
          >
            {display(_ctx.repoTypeLabel)}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem
            data-r31691f21={""}
            to={{
              path: `/${_ctx.namespace}`,
            }}
          >
            {display(_ctx.namespace)}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem
            data-r31691f21={""}
            to={{
              path: `/${_ctx.repoType}s/${_ctx.namespace}/${_ctx.name}`,
            }}
          >
            {display(_ctx.name)}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem data-r31691f21={""}>
            {display(_ctx.fileName)}
          </ElBreadcrumbItem>
        </ElBreadcrumb>
        {_ctx.loading ? (
          <div data-r31691f21={""} className={classes("text-center py-20")}>
            <ElIcon
              data-r31691f21={""}
              className={classes("is-loading")}
              size={40}
            >
              <div
                data-r31691f21={""}
                className={classes("i-carbon-loading")}
              ></div>
            </ElIcon>
          </div>
        ) : _ctx.error ? (
          <div data-r31691f21={""} className={classes("text-center py-20")}>
            <div
              data-r31691f21={""}
              className={classes("i-carbon-warning text-6xl text-red-500 mb-4")}
            ></div>
            <h2
              data-r31691f21={""}
              className={classes("text-2xl font-bold mb-2")}
            >
              {"File Not Found"}
            </h2>
            <p
              data-r31691f21={""}
              className={classes("text-gray-600 dark:text-gray-400 mb-4")}
            >
              {display(_ctx.error)}
            </p>
            <ElButton
              data-r31691f21={""}
              onClick={(_$event) => {
                _ctx.$router.back();
              }}
            >
              {"Go Back"}
            </ElButton>
          </div>
        ) : (
          <div data-r31691f21={""}>
            <div data-r31691f21={""} className={classes("card mb-6")}>
              <div
                data-r31691f21={""}
                className={classes(
                  "flex flex-col sm:flex-row items-start justify-between gap-4",
                )}
              >
                <div
                  data-r31691f21={""}
                  className={classes("flex items-start gap-3 min-w-0 flex-1")}
                >
                  <div
                    data-r31691f21={""}
                    className={classes("text-2xl sm:text-3xl flex-shrink-0")}
                  ></div>
                  <div
                    data-r31691f21={""}
                    className={classes("min-w-0 flex-1")}
                  >
                    <h1
                      data-r31691f21={""}
                      className={classes(
                        "text-lg sm:text-xl md:text-2xl font-bold break-words",
                      )}
                    >
                      {display(_ctx.fileName)}
                    </h1>
                    <div
                      data-r31691f21={""}
                      className={classes(
                        "text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1",
                      )}
                    >
                      {display(_ctx.formatSize(_ctx.fileSize))}

                      {_ctx.fileSize ? (
                        <span data-r31691f21={""} className={classes("mx-2")}>
                          {"•"}
                        </span>
                      ) : null}
                      <span data-r31691f21={""}>
                        {display(_ctx.fileExtension || "No extension")}
                      </span>
                    </div>
                  </div>
                </div>
                <div
                  data-r31691f21={""}
                  className={classes(
                    "flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto",
                  )}
                >
                  {_ctx.canEdit ? (
                    <ElButton
                      data-r31691f21={""}
                      onClick={_ctx.editFile}
                      size={"small"}
                      className={classes("flex-1 sm:flex-initial")}
                    >
                      <div
                        data-r31691f21={""}
                        className={classes("i-carbon-edit inline-block mr-1")}
                      ></div>
                      <span
                        data-r31691f21={""}
                        className={classes("hidden sm:inline")}
                      >
                        {"Edit"}
                      </span>
                      <span
                        data-r31691f21={""}
                        className={classes("sm:hidden")}
                      >
                        {"Edit"}
                      </span>
                    </ElButton>
                  ) : null}
                  <ElButton
                    data-r31691f21={""}
                    onClick={_ctx.copyFileUrl}
                    size={"small"}
                    className={classes("flex-1 sm:flex-initial")}
                  >
                    <div
                      data-r31691f21={""}
                      className={classes("i-carbon-link inline-block mr-1")}
                    ></div>
                    <span
                      data-r31691f21={""}
                      className={classes("hidden sm:inline")}
                    >
                      {"Copy URL"}
                    </span>
                    <span data-r31691f21={""} className={classes("sm:hidden")}>
                      {"Copy"}
                    </span>
                  </ElButton>
                  <ElButton
                    data-r31691f21={""}
                    type={"primary"}
                    onClick={_ctx.downloadFile}
                    size={"small"}
                    className={classes("flex-1 sm:flex-initial")}
                  >
                    <div
                      data-r31691f21={""}
                      className={classes("i-carbon-download inline-block mr-1")}
                    ></div>
                    {" Download "}
                  </ElButton>
                  {_ctx.canDelete ? (
                    <ElButton
                      data-r31691f21={""}
                      onClick={_ctx.confirmDeleteFile}
                      type={"danger"}
                      size={"small"}
                      className={classes("flex-1 sm:flex-initial")}
                      loading={_ctx.deleting}
                    >
                      <div
                        data-r31691f21={""}
                        className={classes(
                          "i-carbon-trash-can inline-block mr-1",
                        )}
                      ></div>
                      {" Delete "}
                    </ElButton>
                  ) : null}
                </div>
              </div>
              <div
                data-r31691f21={""}
                className={classes(
                  "mt-4 pt-4 border-t border-gray-200 dark:border-gray-700",
                )}
              >
                <div
                  data-r31691f21={""}
                  className={classes("flex items-center gap-2 text-sm")}
                >
                  <ElTag data-r31691f21={""} size={"small"}>
                    {display(_ctx.branch)}
                  </ElTag>
                  <span
                    data-r31691f21={""}
                    className={classes("text-gray-400 dark:text-gray-500")}
                  >
                    {"/"}
                  </span>
                  <ElBreadcrumb
                    data-r31691f21={""}
                    separator={"/"}
                    className={classes("text-gray-700 dark:text-gray-300")}
                  >
                    <>
                      {each(
                        _ctx.pathSegments,
                        (segment, idx) => (
                          <ElBreadcrumbItem data-r31691f21={""} key={idx}>
                            {idx < _ctx.pathSegments.length - 1 ? (
                              <a
                                data-r31691f21={""}
                                onClick={(_$event) => {
                                  _ctx.navigateToFolder(
                                    _ctx.pathSegments
                                      .slice(0, idx + 1)
                                      .join("/"),
                                  );
                                }}
                                className={classes(
                                  "cursor-pointer text-blue-600 dark:text-blue-400 hover:underline",
                                )}
                              >
                                {display(segment)}
                              </a>
                            ) : (
                              <span
                                data-r31691f21={""}
                                className={classes(
                                  "text-gray-700 dark:text-gray-300",
                                )}
                              >
                                {display(segment)}
                              </span>
                            )}
                          </ElBreadcrumbItem>
                        ),
                        undefined,
                      )}
                    </>
                  </ElBreadcrumb>
                </div>
              </div>
            </div>
            <div data-r31691f21={""} className={classes("card")}>
              {_ctx.isImage ? (
                <div data-r31691f21={""} className={classes("text-center")}>
                  <img
                    data-r31691f21={""}
                    src={_ctx.fileUrl}
                    alt={_ctx.fileName}
                    className={classes("max-w-full h-auto mx-auto")}
                    style={styleObject("max-height: 800px")}
                  />
                </div>
              ) : _ctx.isVideo ? (
                <div data-r31691f21={""} className={classes("text-center")}>
                  <video
                    data-r31691f21={""}
                    src={_ctx.fileUrl}
                    controls={true}
                    className={classes("max-w-full h-auto mx-auto")}
                    style={styleObject("max-height: 600px")}
                    aria-label={`Video: ${_ctx.fileName}`}
                  >
                    <track
                      data-r31691f21={""}
                      kind={"captions"}
                      label={`${_ctx.fileName} captions`}
                    />
                    {" Your browser does not support video playback. "}
                  </video>
                </div>
              ) : _ctx.isAudio ? (
                <div
                  data-r31691f21={""}
                  className={classes("text-center py-8")}
                >
                  <div
                    data-r31691f21={""}
                    className={classes(
                      "i-carbon-music text-6xl text-gray-400 mb-4 inline-block",
                    )}
                  ></div>
                  <audio
                    data-r31691f21={""}
                    src={_ctx.fileUrl}
                    controls={true}
                    className={classes("w-full max-w-xl mx-auto")}
                  ></audio>
                </div>
              ) : _ctx.isPDF ? (
                <div data-r31691f21={""} className={classes("h-[800px]")}>
                  <iframe
                    data-r31691f21={""}
                    src={_ctx.fileUrl}
                    className={classes("w-full h-full border-0")}
                    title={"PDF Preview"}
                  ></iframe>
                </div>
              ) : _ctx.canPreviewText ? (
                <div data-r31691f21={""}>
                  <CodeViewer
                    data-r31691f21={""}
                    code={_ctx.fileContent}
                    language={_ctx.fileExtension}
                  ></CodeViewer>
                </div>
              ) : _ctx.isMarkdown ? (
                <div data-r31691f21={""}>
                  <div
                    data-r31691f21={""}
                    className={classes(
                      "flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-gray-200 dark:border-gray-700",
                    )}
                  >
                    <ElRadioGroup
                      data-r31691f21={""}
                      modelValue={_ctx.markdownView ?? undefined}
                      onUpdateModelValue={($event) => {
                        _ctx.markdownView = $event;
                      }}
                      size={"small"}
                      className={classes("w-full sm:w-auto")}
                    >
                      <ElRadioButton
                        data-r31691f21={""}
                        label={"preview"}
                        className={classes("flex-1 sm:flex-initial")}
                      >
                        {"Preview"}
                      </ElRadioButton>
                      <ElRadioButton
                        data-r31691f21={""}
                        label={"source"}
                        className={classes("flex-1 sm:flex-initial")}
                      >
                        {"Source"}
                      </ElRadioButton>
                    </ElRadioGroup>
                    <div
                      data-r31691f21={""}
                      className={classes("flex gap-2 w-full sm:w-auto")}
                    >
                      {_ctx.canEdit ? (
                        <ElButton
                          data-r31691f21={""}
                          size={"small"}
                          type={"primary"}
                          onClick={_ctx.editFile}
                          className={classes("flex-1 sm:flex-initial")}
                        >
                          <div
                            data-r31691f21={""}
                            className={classes(
                              "i-carbon-edit inline-block mr-1",
                            )}
                          ></div>
                          {" Edit "}
                        </ElButton>
                      ) : null}
                      {_ctx.markdownView === "source" ? (
                        <ElButton
                          data-r31691f21={""}
                          size={"small"}
                          onClick={_ctx.copyContent}
                          className={classes("flex-1 sm:flex-initial")}
                        >
                          <div
                            data-r31691f21={""}
                            className={classes(
                              "i-carbon-copy inline-block mr-1",
                            )}
                          ></div>
                          {" Copy "}
                        </ElButton>
                      ) : null}
                    </div>
                  </div>
                  {_ctx.markdownView === "preview" ? (
                    <div data-r31691f21={""}>
                      <MarkdownViewer
                        data-r31691f21={""}
                        content={_ctx.fileContent}
                      ></MarkdownViewer>
                    </div>
                  ) : (
                    <pre
                      data-r31691f21={""}
                      className={classes(
                        "text-sm overflow-x-auto bg-gray-50 dark:bg-gray-900 p-4 rounded",
                      )}
                    >
                      <code data-r31691f21={""}>
                        {display(_ctx.fileContent)}
                      </code>
                    </pre>
                  )}
                </div>
              ) : (
                <div
                  data-r31691f21={""}
                  className={classes("text-center py-16")}
                >
                  <div
                    data-r31691f21={""}
                    className={classes(
                      "text-8xl text-gray-300 dark:text-gray-600 mb-4 inline-block",
                    )}
                  ></div>
                  <h3
                    data-r31691f21={""}
                    className={classes("text-xl font-semibold mb-2")}
                  >
                    {display(_ctx.tooLargeMessage)}
                  </h3>
                  <p
                    data-r31691f21={""}
                    className={classes("text-gray-600 dark:text-gray-400 mb-6")}
                  >
                    {display(
                      _ctx.fileSize > _ctx.maxPreviewSize
                        ? `File is ${_ctx.formatSize(_ctx.fileSize)}, too large to preview`
                        : "This file type cannot be previewed",
                    )}
                  </p>
                  <ElButton
                    data-r31691f21={""}
                    type={"primary"}
                    size={"large"}
                    onClick={_ctx.downloadFile}
                  >
                    <div
                      data-r31691f21={""}
                      className={classes("i-carbon-download inline-block mr-1")}
                    ></div>
                    {" Download File "}
                  </ElButton>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
});

import {
  view,
  bindings,
  cell,
  derived,
  withDefaults,
  classes,
  styleObject,
  display,
  each,
} from "@shared/state";
import * as UI from "@shared/ui";
const { ElIcon, ElButton, ElDialog } = UI;
import { ElMessage } from "@shared/ui";
import DatasetViewer from "@/components/DatasetViewer/DatasetViewer.jsx";
import { detectFormat } from "@/components/DatasetViewer/api";
import "./DatasetViewerTab.css";
export default view(function Page_DatasetViewerTab({
  props: __props,
  lifecycle: ___life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  const props = withDefaults(__props, {
    repoType: {
      type: String,
      required: true,
    },
    namespace: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      required: true,
    },
    branch: {
      type: String,
      default: "main",
    },
    files: {
      type: Array,
      default: () => [],
    },
  });
  const selectedFile = cell(null);
  const fileUrl = cell(null);
  const loadingUrl = cell(false);

  // Folder navigation state
  const selectedFolder = cell(null);
  const folderFiles = cell([]);
  const loadingFolder = cell(false);

  // Query parameters (SQL by default, LIMIT 10 for wide tables)
  const sqlQuery = cell("SELECT * FROM dataset LIMIT 10");
  const sqlWarning = cell("");

  // Trigger key to force reload
  const reloadKey = cell(0);

  // Row detail state
  const selectedRowIndex = cell(null);
  const currentPreviewData = cell(null);

  // Media modal state
  const showMediaModal = cell(false);
  const modalMediaUrl = cell("");
  const modalMediaType = cell("image");

  // Handle row selection
  function handleRowSelected(index) {
    selectedRowIndex.value = index;
  }

  // Handle data loaded
  function handleDataLoaded(data) {
    currentPreviewData.value = data;
  }

  // Open media modal
  function openMediaModal(url, type) {
    modalMediaUrl.value = String(url);
    modalMediaType.value = type;
    showMediaModal.value = true;
  }

  // Close media modal
  function closeMediaModal() {
    showMediaModal.value = false;
    modalMediaUrl.value = "";
  }

  // Format cell value
  function formatValue(value) {
    if (value == null) return "";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
  }

  // Check if value is an image URL
  function isImageUrl(value) {
    if (!value) return false;
    const str = String(value);
    if (str.startsWith("data:image/")) return true;
    if (str.startsWith("http://") || str.startsWith("https://")) {
      const lowerStr = str.toLowerCase();
      const imageExtensions = [
        ".jpg",
        ".jpeg",
        ".png",
        ".gif",
        ".webp",
        ".bmp",
        ".svg",
        ".ico",
      ];
      return imageExtensions.some((ext) => lowerStr.includes(ext));
    }
    return false;
  }

  // Check if value is a video URL
  function isVideoUrl(value) {
    if (!value) return false;
    const str = String(value);
    if (str.startsWith("http://") || str.startsWith("https://")) {
      const lowerStr = str.toLowerCase();
      const videoExtensions = [".mp4", ".webm", ".ogg", ".mov", ".avi", ".mkv"];
      return videoExtensions.some((ext) => lowerStr.includes(ext));
    }
    return false;
  }

  // Validate and apply query
  function applyQuery() {
    sqlWarning.value = "";

    // Clear selected row when starting new query
    selectedRowIndex.value = null;
    currentPreviewData.value = null;

    // Check for LIMIT clause
    const queryUpper = sqlQuery.value.toUpperCase();
    if (!queryUpper.includes("LIMIT")) {
      sqlWarning.value =
        "No LIMIT found - automatically adding LIMIT 10 for safety";
      // Backend will add LIMIT automatically
    }
    reloadKey.value++;
  }

  // Filter previewable files (only direct files, not in folders)
  const previewableFiles = derived(() => {
    return props.files
      .filter((file) => file.type !== "directory")
      .filter((file) => {
        const format = detectFormat(file.path);
        return format && format !== "tar"; // Exclude TAR for now
      })
      .sort((a, b) => a.path.localeCompare(b.path));
  });

  // Get folders that might contain previewable files
  const previewableFolders = derived(() => {
    return props.files
      .filter((file) => file.type === "directory")
      .sort((a, b) => a.path.localeCompare(b.path));
  });

  // Files to display (root files or folder files if folder selected)
  const displayFiles = derived(() => {
    if (selectedFolder.value) {
      return folderFiles.value;
    }
    return previewableFiles.value;
  });

  // Group files by directory
  const groupedFiles = derived(() => {
    const groups = {};
    for (const file of displayFiles.value) {
      const parts = file.path.split("/");
      const dir = parts.length > 1 ? parts.slice(0, -1).join("/") : "/";
      if (!groups[dir]) {
        groups[dir] = [];
      }
      groups[dir].push({
        ...file,
        basename: parts[parts.length - 1],
        format: detectFormat(file.path),
      });
    }
    return groups;
  });

  // Load files from a folder
  async function loadFolder(folder) {
    selectedFolder.value = folder;
    loadingFolder.value = true;
    folderFiles.value = [];
    try {
      // Fetch files from folder with recursive=true
      const response = await fetch(
        `/api/${props.repoType}s/${props.namespace}/${props.name}/tree/${props.branch}/${folder.path}?recursive=true`,
      );
      if (!response.ok) {
        throw new Error(`Failed to load folder: ${response.statusText}`);
      }
      const data = await response.json();

      // Filter for previewable files only
      folderFiles.value = data
        .filter((file) => file.type !== "directory")
        .filter((file) => {
          const format = detectFormat(file.path);
          return format && format !== "tar";
        })
        .map((file) => {
          // `folder.path` usually ends with a slash (e.g. "images/").
          // Guard against double‑slashes just in case.
          const cleanFolder = folder.path.replace(/\/$/, "");
          const cleanFile = file.path.replace(/^\/?/, ""); // remove leading slash if any
          return {
            ...file,
            path: `${cleanFolder}/${cleanFile}`,
          };
        });
    } catch (err) {
      ElMessage.error({
        message: `Failed to load folder: ${err.message}`,
        duration: 5000,
      });
      selectedFolder.value = null;
    } finally {
      loadingFolder.value = false;
    }
  }

  // Go back to folder list
  function backToFolders() {
    selectedFolder.value = null;
    folderFiles.value = [];
    selectedFile.value = null;
    fileUrl.value = null;
  }

  // Select a file and get presigned URL
  async function selectFile(file) {
    selectedFile.value = file;
    loadingUrl.value = true;
    fileUrl.value = null;
    try {
      // Get presigned URL by making HEAD request (follows redirect)
      const url = `/${props.repoType}s/${props.namespace}/${props.name}/resolve/${props.branch}/${file.path}`;
      const response = await fetch(url, {
        method: "HEAD",
      });
      if (!response.ok) {
        throw new Error(`Failed to get file URL: ${response.statusText}`);
      }

      // Get the final URL after redirect
      fileUrl.value = response.url;
    } catch (err) {
      ElMessage.error({
        message: `Failed to load file: ${err.message}`,
        duration: 5000,
      });
      selectedFile.value = null;
    } finally {
      loadingUrl.value = false;
    }
  }

  // Handle error from DatasetViewer
  function handleViewerError(error) {
    ElMessage.error({
      message: `Preview error: ${error}`,
      duration: 5000,
    });
  }

  // Format file size
  function formatSize(bytes) {
    if (!bytes || bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + " " + sizes[i];
  }

  // Do NOT auto-select files to avoid overloading backend
  // User must explicitly click to preview a file
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get selectedFile() {
        return selectedFile;
      },
      get fileUrl() {
        return fileUrl;
      },
      get loadingUrl() {
        return loadingUrl;
      },
      get selectedFolder() {
        return selectedFolder;
      },
      get folderFiles() {
        return folderFiles;
      },
      get loadingFolder() {
        return loadingFolder;
      },
      get sqlQuery() {
        return sqlQuery;
      },
      get sqlWarning() {
        return sqlWarning;
      },
      get reloadKey() {
        return reloadKey;
      },
      get selectedRowIndex() {
        return selectedRowIndex;
      },
      get currentPreviewData() {
        return currentPreviewData;
      },
      get showMediaModal() {
        return showMediaModal;
      },
      get modalMediaUrl() {
        return modalMediaUrl;
      },
      get modalMediaType() {
        return modalMediaType;
      },
      get handleRowSelected() {
        return handleRowSelected;
      },
      get handleDataLoaded() {
        return handleDataLoaded;
      },
      get openMediaModal() {
        return openMediaModal;
      },
      get closeMediaModal() {
        return closeMediaModal;
      },
      get formatValue() {
        return formatValue;
      },
      get isImageUrl() {
        return isImageUrl;
      },
      get isVideoUrl() {
        return isVideoUrl;
      },
      get applyQuery() {
        return applyQuery;
      },
      get previewableFiles() {
        return previewableFiles;
      },
      get previewableFolders() {
        return previewableFolders;
      },
      get displayFiles() {
        return displayFiles;
      },
      get groupedFiles() {
        return groupedFiles;
      },
      get loadFolder() {
        return loadFolder;
      },
      get backToFolders() {
        return backToFolders;
      },
      get selectFile() {
        return selectFile;
      },
      get handleViewerError() {
        return handleViewerError;
      },
      get formatSize() {
        return formatSize;
      },
      get ElMessage() {
        return ElMessage;
      },
      get DatasetViewer() {
        return DatasetViewer;
      },
      get detectFormat() {
        return detectFormat;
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
      <div data-r1543c78d={""} className={classes("dataset-viewer-tab")}>
        <div
          data-r1543c78d={""}
          className={classes("grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-4")}
        >
          <div
            data-r1543c78d={""}
            className={classes("file-sidebar flex flex-col gap-3")}
          >
            <div
              data-r1543c78d={""}
              className={classes("card")}
              style={styleObject("padding: 0")}
            >
              <div
                data-r1543c78d={""}
                className={classes(
                  "px-2 py-1.5 border-b border-gray-200 dark:border-gray-700",
                )}
              >
                <div
                  data-r1543c78d={""}
                  className={classes("flex items-center justify-between")}
                >
                  <div data-r1543c78d={""}>
                    <h3
                      data-r1543c78d={""}
                      className={classes("text-sm font-semibold")}
                    >
                      {display(
                        _ctx.selectedFolder
                          ? "Files in Folder"
                          : "Previewable Files",
                      )}
                    </h3>
                    <p
                      data-r1543c78d={""}
                      className={classes(
                        "text-xs text-gray-500 dark:text-gray-400",
                      )}
                    >
                      {display(_ctx.displayFiles.length)}
                      {" file"}
                      {display(_ctx.displayFiles.length !== 1 ? "s" : "")}
                    </p>
                  </div>
                  {_ctx.selectedFolder ? (
                    <button
                      data-r1543c78d={""}
                      onClick={_ctx.backToFolders}
                      className={classes(
                        "text-xs px-2 py-1 bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 rounded transition-colors",
                      )}
                    >
                      <div
                        data-r1543c78d={""}
                        className={classes(
                          "i-carbon-arrow-left inline-block mr-1",
                        )}
                      ></div>
                      {" Back "}
                    </button>
                  ) : null}
                </div>
              </div>
              <div
                data-r1543c78d={""}
                className={classes("file-list-scroll overflow-y-auto")}
                style={styleObject("min-height: 200px; max-height: 400px")}
              >
                {_ctx.displayFiles.length === 0 &&
                !_ctx.selectedFolder &&
                _ctx.previewableFolders.length === 0 ? (
                  <div
                    data-r1543c78d={""}
                    className={classes(
                      "text-center py-8 px-3 text-gray-600 dark:text-gray-400",
                    )}
                  >
                    <div
                      data-r1543c78d={""}
                      className={classes(
                        "i-carbon-document-blank text-4xl mb-2 inline-block",
                      )}
                    ></div>
                    <p data-r1543c78d={""} className={classes("text-sm")}>
                      {"No previewable files"}
                    </p>
                    <p data-r1543c78d={""} className={classes("text-xs mt-1")}>
                      {"Supported: CSV, JSON, JSONL, Parquet"}
                    </p>
                  </div>
                ) : _ctx.loadingFolder ? (
                  <div
                    data-r1543c78d={""}
                    className={classes(
                      "text-center py-8 px-3 text-gray-600 dark:text-gray-400",
                    )}
                  >
                    <div
                      data-r1543c78d={""}
                      className={classes(
                        "i-carbon-loading inline-block text-2xl animate-spin mb-2",
                      )}
                    ></div>
                    <p data-r1543c78d={""} className={classes("text-sm")}>
                      {"Loading folder..."}
                    </p>
                  </div>
                ) : !_ctx.selectedFolder &&
                  _ctx.previewableFolders.length > 0 ? (
                  <div data-r1543c78d={""} className={classes("py-1")}>
                    <div
                      data-r1543c78d={""}
                      className={classes(
                        "px-3 py-2 text-xs font-semibold text-gray-500 dark:text-gray-400",
                      )}
                    >
                      {" Folders "}
                    </div>
                    <>
                      {each(
                        _ctx.previewableFolders,
                        (folder, ___index) => (
                          <div
                            data-r1543c78d={""}
                            key={folder.path}
                            className={classes(
                              "folder-item px-3 py-2 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 transition-all",
                            )}
                            onClick={(_$event) => {
                              _ctx.loadFolder(folder);
                            }}
                          >
                            <div
                              data-r1543c78d={""}
                              className={classes("flex items-center gap-2")}
                            >
                              <div
                                data-r1543c78d={""}
                                className={classes(
                                  "i-carbon-folder text-yellow-600 dark:text-yellow-400",
                                )}
                              ></div>
                              <div
                                data-r1543c78d={""}
                                className={classes("flex-1 min-w-0")}
                              >
                                <div
                                  data-r1543c78d={""}
                                  className={classes(
                                    "text-sm font-medium truncate",
                                  )}
                                >
                                  {display(folder.path.replace(/\/$/, ""))}
                                </div>
                              </div>
                              <div
                                data-r1543c78d={""}
                                className={classes(
                                  "i-carbon-chevron-right text-gray-400",
                                )}
                              ></div>
                            </div>
                          </div>
                        ),
                        undefined,
                      )}
                    </>
                    {_ctx.previewableFiles.length > 0 ? (
                      <div data-r1543c78d={""} className={classes("mt-2")}>
                        <div
                          data-r1543c78d={""}
                          className={classes(
                            "px-3 py-2 text-xs font-semibold text-gray-500 dark:text-gray-400",
                          )}
                        >
                          {" Root Files "}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {_ctx.displayFiles.length > 0 ? (
                  <div data-r1543c78d={""} className={classes("py-1")}>
                    <>
                      {each(
                        _ctx.groupedFiles,
                        (files, dir) => (
                          <div
                            data-r1543c78d={""}
                            key={dir}
                            className={classes("file-group mb-2")}
                          >
                            {dir !== "/" ? (
                              <div
                                data-r1543c78d={""}
                                className={classes(
                                  "text-xs font-semibold text-gray-500 dark:text-gray-400 px-3 py-1",
                                )}
                              >
                                <div
                                  data-r1543c78d={""}
                                  className={classes(
                                    "i-carbon-folder inline-block mr-1",
                                  )}
                                ></div>

                                {display(dir)}
                              </div>
                            ) : null}
                            <>
                              {each(
                                files,
                                (file, ___index) => (
                                  <div
                                    data-r1543c78d={""}
                                    key={file.path}
                                    className={classes([
                                      "file-item px-3 py-2 cursor-pointer transition-all",
                                      [
                                        _ctx.selectedFile?.path === file.path
                                          ? "bg-blue-100 dark:bg-blue-900 text-blue-900 dark:text-blue-100"
                                          : "hover:bg-gray-100 dark:hover:bg-gray-800",
                                      ],
                                    ])}
                                    onClick={(_$event) => {
                                      _ctx.selectFile(file);
                                    }}
                                  >
                                    <div
                                      data-r1543c78d={""}
                                      className={classes(
                                        "flex items-center justify-between gap-2",
                                      )}
                                    >
                                      <div
                                        data-r1543c78d={""}
                                        className={classes("flex-1 min-w-0")}
                                      >
                                        <div
                                          data-r1543c78d={""}
                                          className={classes(
                                            "text-sm font-medium truncate",
                                          )}
                                        >
                                          {display(file.basename)}
                                        </div>
                                        <div
                                          data-r1543c78d={""}
                                          className={classes(
                                            "text-xs text-gray-500 dark:text-gray-400",
                                          )}
                                        >
                                          {display(_ctx.formatSize(file.size))}
                                        </div>
                                      </div>
                                      <div
                                        data-r1543c78d={""}
                                        className={classes(
                                          "px-2 py-0.5 bg-gray-200 dark:bg-gray-700 rounded text-xs font-mono flex-shrink-0",
                                        )}
                                      >
                                        {display(file.format.toUpperCase())}
                                      </div>
                                    </div>
                                  </div>
                                ),
                                undefined,
                              )}
                            </>
                          </div>
                        ),
                        undefined,
                      )}
                    </>
                  </div>
                ) : null}
              </div>
            </div>
            <div
              data-r1543c78d={""}
              className={classes("card flex-shrink-0")}
              style={styleObject("padding: 0.75rem")}
            >
              <div data-r1543c78d={""} className={classes("space-y-2")}>
                <div data-r1543c78d={""}>
                  <label
                    data-r1543c78d={""}
                    className={classes(
                      "text-xs font-medium text-gray-700 dark:text-gray-300 block mb-1",
                    )}
                  >
                    {" SQL Query "}
                  </label>
                  <textarea
                    data-r1543c78d={""}
                    value={_ctx.sqlQuery ?? ""}
                    onChange={($event) => {
                      _ctx.sqlQuery = $event.target.value;
                    }}
                    placeholder={"SELECT * FROM dataset LIMIT 10"}
                    rows={"8"}
                    className={classes(
                      "w-full px-2 py-1.5 text-xs font-mono border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800 text-black dark:text-white resize-vertical",
                    )}
                  ></textarea>
                  <div
                    data-r1543c78d={""}
                    className={classes(
                      "text-xs text-gray-500 dark:text-gray-400 mt-0.5",
                    )}
                  >
                    {" Use 'dataset' as table name "}
                  </div>
                  {_ctx.sqlWarning ? (
                    <div
                      data-r1543c78d={""}
                      className={classes(
                        "mt-1 p-2 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-700 rounded text-xs text-yellow-800 dark:text-yellow-200",
                      )}
                    >
                      {" ⚠️ "}
                      {display(_ctx.sqlWarning)}
                    </div>
                  ) : null}
                </div>
                <button
                  data-r1543c78d={""}
                  onClick={_ctx.applyQuery}
                  className={classes(
                    "w-full px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded font-medium text-sm transition-colors",
                  )}
                  disabled={!_ctx.sqlQuery.trim()}
                >
                  {" Run Query "}
                </button>
              </div>
            </div>
          </div>
          <div data-r1543c78d={""} className={classes("viewer-panel min-w-0")}>
            {_ctx.loadingUrl ? (
              <div
                data-r1543c78d={""}
                className={classes("card text-center py-20")}
              >
                <ElIcon
                  data-r1543c78d={""}
                  className={classes("is-loading")}
                  size={40}
                >
                  <div
                    data-r1543c78d={""}
                    className={classes("i-carbon-loading")}
                  ></div>
                </ElIcon>
                <p
                  data-r1543c78d={""}
                  className={classes("mt-4 text-gray-600 dark:text-gray-400")}
                >
                  {" Loading file URL... "}
                </p>
              </div>
            ) : !_ctx.selectedFile ? (
              <div
                data-r1543c78d={""}
                className={classes(
                  "card text-center py-20 text-gray-600 dark:text-gray-400",
                )}
              >
                <div
                  data-r1543c78d={""}
                  className={classes(
                    "i-carbon-data-table text-6xl mb-4 inline-block",
                  )}
                ></div>
                <p data-r1543c78d={""}>{"Select a file to preview"}</p>
              </div>
            ) : _ctx.fileUrl ? (
              <DatasetViewer
                data-r1543c78d={""}
                key={_ctx.reloadKey}
                fileUrl={_ctx.fileUrl}
                fileName={_ctx.selectedFile.path}
                maxRows={10000}
                sqlQuery={_ctx.sqlQuery}
                useSQL={true}
                onError={_ctx.handleViewerError}
                onWarning={(msg) => (_ctx.sqlWarning = msg)}
                onRowSelected={_ctx.handleRowSelected}
                onDataLoaded={_ctx.handleDataLoaded}
              ></DatasetViewer>
            ) : null}
          </div>
        </div>
        {_ctx.selectedRowIndex !== null && _ctx.currentPreviewData ? (
          <div
            data-r1543c78d={""}
            className={classes("mt-4 card")}
            style={styleObject("padding: 1rem")}
          >
            <div
              data-r1543c78d={""}
              className={classes("flex items-center justify-between mb-3")}
            >
              <h3
                data-r1543c78d={""}
                className={classes(
                  "text-lg font-semibold text-gray-700 dark:text-gray-300",
                )}
              >
                {" Row "}
                {display(_ctx.selectedRowIndex + 1)}
                {" Details "}
              </h3>
              <ElButton
                data-r1543c78d={""}
                size={"small"}
                onClick={(_$event) => {
                  _ctx.selectedRowIndex = null;
                }}
              >
                <div
                  data-r1543c78d={""}
                  className={classes("i-carbon-close inline-block mr-1")}
                ></div>
                {" Close "}
              </ElButton>
            </div>
            <div
              data-r1543c78d={""}
              className={classes(
                "detail-grid grid gap-2 max-h-96 overflow-y-auto",
              )}
              style={styleObject(
                "grid-template-columns: repeat(auto-fit, minmax(250px, 1fr))",
              )}
            >
              <>
                {each(
                  _ctx.currentPreviewData.rows[_ctx.selectedRowIndex],
                  (value, colIndex) => (
                    <div
                      data-r1543c78d={""}
                      key={colIndex}
                      className={classes(
                        "detail-field p-2 bg-gray-50 dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-700",
                      )}
                    >
                      <div
                        data-r1543c78d={""}
                        className={classes(
                          "text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1 truncate",
                        )}
                        title={_ctx.currentPreviewData.columns[colIndex]}
                      >
                        {display(_ctx.currentPreviewData.columns[colIndex])}
                      </div>
                      {_ctx.isImageUrl(value) ? (
                        <div data-r1543c78d={""}>
                          <img
                            data-r1543c78d={""}
                            src={String(value)}
                            alt={"Preview"}
                            className={classes(
                              "max-w-full h-auto max-h-48 rounded border border-gray-300 dark:border-gray-600 cursor-pointer hover:opacity-80",
                            )}
                            onClick={(_$event) => {
                              _ctx.openMediaModal(value, "image");
                            }}
                          />
                          <div
                            data-r1543c78d={""}
                            className={classes(
                              "text-xs text-gray-500 dark:text-gray-400 mt-1 truncate",
                            )}
                          >
                            {display(_ctx.formatValue(value))}
                          </div>
                        </div>
                      ) : _ctx.isVideoUrl(value) ? (
                        <div data-r1543c78d={""}>
                          <video
                            data-r1543c78d={""}
                            src={String(value)}
                            className={classes(
                              "max-w-full h-auto max-h-48 rounded border border-gray-300 dark:border-gray-600 cursor-pointer",
                            )}
                            onClick={(_$event) => {
                              _ctx.openMediaModal(value, "video");
                            }}
                          >
                            {" Your browser does not support the video tag. "}
                          </video>
                          <div
                            data-r1543c78d={""}
                            className={classes(
                              "text-xs text-gray-500 dark:text-gray-400 mt-1 truncate",
                            )}
                          >
                            {display(_ctx.formatValue(value))}
                          </div>
                        </div>
                      ) : (
                        <div
                          data-r1543c78d={""}
                          className={classes(
                            "text-sm text-gray-900 dark:text-gray-100 break-words font-mono whitespace-pre-wrap",
                          )}
                        >
                          {display(_ctx.formatValue(value))}
                        </div>
                      )}
                    </div>
                  ),
                  undefined,
                )}
              </>
            </div>
          </div>
        ) : null}
        <ElDialog
          data-r1543c78d={""}
          modelValue={_ctx.showMediaModal ?? undefined}
          onUpdateModelValue={($event) => {
            _ctx.showMediaModal = $event;
          }}
          width={"90%"}
          top={"5vh"}
          onClose={_ctx.closeMediaModal}
          slots={{
            header: (__slot) => (
              <>
                <div
                  data-r1543c78d={""}
                  className={classes("flex items-center justify-between")}
                >
                  <span
                    data-r1543c78d={""}
                    className={classes("text-lg font-semibold")}
                  >
                    {display(
                      _ctx.modalMediaType === "image"
                        ? "Image Preview"
                        : "Video Preview",
                    )}
                  </span>
                </div>
              </>
            ),
          }}
        >
          <div
            data-r1543c78d={""}
            className={classes("media-container")}
            style={styleObject("max-height: 70vh; overflow: auto")}
          >
            {_ctx.modalMediaType === "image" ? (
              <div data-r1543c78d={""} className={classes("text-center")}>
                <img
                  data-r1543c78d={""}
                  src={_ctx.modalMediaUrl}
                  alt={"Full size preview"}
                  className={classes(
                    "max-w-full h-auto object-contain mx-auto",
                  )}
                  style={styleObject("max-height: 65vh")}
                />
              </div>
            ) : _ctx.modalMediaType === "video" ? (
              <div data-r1543c78d={""} className={classes("text-center")}>
                <video
                  data-r1543c78d={""}
                  src={_ctx.modalMediaUrl}
                  controls={true}
                  className={classes("max-w-full h-auto mx-auto")}
                  style={styleObject("max-height: 65vh")}
                >
                  {" Your browser does not support the video tag. "}
                </video>
              </div>
            ) : null}
          </div>
          <div
            data-r1543c78d={""}
            className={classes(
              "mt-3 p-2 bg-gray-50 dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-700",
            )}
          >
            <div
              data-r1543c78d={""}
              className={classes(
                "text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1",
              )}
            >
              {" URL: "}
            </div>
            <div
              data-r1543c78d={""}
              className={classes(
                "text-xs font-mono text-gray-900 dark:text-gray-100 break-all",
              )}
            >
              {display(_ctx.modalMediaUrl)}
            </div>
          </div>
        </ElDialog>
        <div
          data-r1543c78d={""}
          className={classes(
            "mt-6 p-3 bg-gray-50 dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-700",
          )}
        >
          <div
            data-r1543c78d={""}
            className={classes("text-xs text-gray-600 dark:text-gray-400")}
          >
            <div
              data-r1543c78d={""}
              className={classes("flex items-center gap-2 mb-1")}
            >
              <div
                data-r1543c78d={""}
                className={classes("i-carbon-information")}
              ></div>
              <span data-r1543c78d={""} className={classes("font-semibold")}>
                {"Dataset Viewer"}
              </span>
            </div>
            <p data-r1543c78d={""} className={classes("text-xs")}>
              {
                " Licensed under Kohaku Software License by KohakuBlueLeaf. Commercial usage exceeding trial limits ($25k/year OR 3 months) requires a commercial license. "
              }
              <a
                data-r1543c78d={""}
                href={"mailto:kohaku@kblueleaf.net"}
                className={classes(
                  "text-blue-600 dark:text-blue-400 hover:underline",
                )}
              >
                {" Contact for licensing "}
              </a>
            </p>
          </div>
        </div>
      </div>
    </>
  );
});

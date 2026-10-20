import {
  view,
  bindings,
  cell,
  derived,
  withDefaults,
  classes,
  display,
} from "@shared/state";
import {
  previewFile,
  executeSQLQuery,
  listTARFiles,
  extractTARFile,
  detectFormat,
  formatBytes,
} from "./api";
import DataGridEnhanced from "./DataGridEnhanced.jsx";
import TARFileList from "./TARFileList.jsx";
import "./DatasetViewer.css";
export default view(function Page_DatasetViewer({
  props: __props,
  lifecycle: __life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: __emit,
  expose: ___expose,
  refs: $refs,
}) {
  const props = withDefaults(__props, {
    fileUrl: {
      type: String,
      required: true,
    },
    fileName: {
      type: String,
      required: true,
    },
    maxRows: {
      type: Number,
      default: 100,
    },
    sqlQuery: {
      type: String,
      default: "",
    },
    useSQL: {
      type: Boolean,
      default: false,
    },
  });
  const emit = __emit;
  const loading = cell(false);
  const error = cell(null);
  const previewData = cell(null);
  const fileFormat = cell(null);
  const actualMaxRows = cell(null); // Track actual limit used (for SQL vs regular preview)

  // TAR-specific state
  const isTAR = cell(false);
  const tarFiles = cell([]);
  const selectedTARFile = cell(null);

  // Handle row selection from DataGrid - emit to parent
  function handleRowSelected(index) {
    emit("row-selected", index);
  }

  // Load preview
  async function loadPreview() {
    loading.value = true;
    error.value = null;
    previewData.value = null;
    try {
      // Detect format
      fileFormat.value = detectFormat(props.fileName);
      if (!fileFormat.value) {
        throw new Error("Unsupported file format");
      }

      // Handle TAR archives differently
      if (fileFormat.value === "tar") {
        isTAR.value = true;
        await loadTARFiles();
      } else {
        isTAR.value = false;
        await loadFilePreview(props.fileUrl, fileFormat.value);
      }
    } catch (err) {
      error.value = err.response?.data?.detail || err.message;
      emit("error", error.value);
    } finally {
      loading.value = false;
    }
  }

  // Load TAR file listing
  async function loadTARFiles() {
    const result = await listTARFiles(props.fileUrl);
    tarFiles.value = result.files;
  }

  // Handle TAR file selection
  async function selectTARFile(file) {
    selectedTARFile.value = file;
    loading.value = true;
    error.value = null;
    try {
      // Extract file from TAR
      const blob = await extractTARFile(props.fileUrl, file.name);

      // Create temporary URL for extracted file
      const tempUrl = URL.createObjectURL(blob);

      // Detect format from file name
      const extractedFormat = detectFormat(file.name);
      if (!extractedFormat || extractedFormat === "tar") {
        throw new Error("Cannot preview this file type");
      }

      // Preview extracted file
      await loadFilePreview(tempUrl, extractedFormat);

      // Cleanup temp URL
      URL.revokeObjectURL(tempUrl);
    } catch (err) {
      error.value = err.response?.data?.detail || err.message;
      selectedTARFile.value = null;
    } finally {
      loading.value = false;
    }
  }

  // Load file preview (non-TAR)
  async function loadFilePreview(url, format) {
    // Use SQL query if enabled
    if (props.useSQL && props.sqlQuery.trim()) {
      // Check for LIMIT clause
      const queryUpper = props.sqlQuery.toUpperCase();
      if (!queryUpper.includes("LIMIT")) {
        emit(
          "warning",
          "No LIMIT clause found - adding LIMIT 10 automatically",
        );
      }
      const sqlMaxRows = 10; // Default LIMIT 10 for wide tables
      actualMaxRows.value = sqlMaxRows;
      const result = await executeSQLQuery(url, props.sqlQuery, {
        format,
        maxRows: sqlMaxRows,
      });
      previewData.value = result;
    } else {
      // Regular preview
      actualMaxRows.value = props.maxRows;
      const result = await previewFile(url, {
        format,
        maxRows: props.maxRows,
      });
      previewData.value = result;
    }

    // Emit data loaded event to parent
    if (previewData.value) {
      emit("data-loaded", previewData.value);
    }
  }

  // Watch for URL changes
  __life.observe(() => props.fileUrl, loadPreview, {
    immediate: true,
  });

  // Stats
  const stats = derived(() => {
    if (!previewData.value) return null;
    return {
      columns: previewData.value.columns.length,
      rows: previewData.value.total_rows,
      truncated: previewData.value.truncated,
      maxRows: actualMaxRows.value || props.maxRows,
      // Use actual limit
      fileSize: formatBytes(previewData.value.file_size),
    };
  });
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get emit() {
        return emit;
      },
      get loading() {
        return loading;
      },
      get error() {
        return error;
      },
      get previewData() {
        return previewData;
      },
      get fileFormat() {
        return fileFormat;
      },
      get actualMaxRows() {
        return actualMaxRows;
      },
      get isTAR() {
        return isTAR;
      },
      get tarFiles() {
        return tarFiles;
      },
      get selectedTARFile() {
        return selectedTARFile;
      },
      get handleRowSelected() {
        return handleRowSelected;
      },
      get loadPreview() {
        return loadPreview;
      },
      get loadTARFiles() {
        return loadTARFiles;
      },
      get selectTARFile() {
        return selectTARFile;
      },
      get loadFilePreview() {
        return loadFilePreview;
      },
      get stats() {
        return stats;
      },
      get previewFile() {
        return previewFile;
      },
      get executeSQLQuery() {
        return executeSQLQuery;
      },
      get listTARFiles() {
        return listTARFiles;
      },
      get extractTARFile() {
        return extractTARFile;
      },
      get detectFormat() {
        return detectFormat;
      },
      get formatBytes() {
        return formatBytes;
      },
      get DataGridEnhanced() {
        return DataGridEnhanced;
      },
      get TARFileList() {
        return TARFileList;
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
        data-ra4909b75={""}
        className={classes(
          "dataset-viewer bg-white dark:bg-gray-900 text-black dark:text-white",
        )}
      >
        <div
          data-ra4909b75={""}
          className={classes(
            "header p-4 border-b border-gray-200 dark:border-gray-700",
          )}
        >
          <div
            data-ra4909b75={""}
            className={classes("flex items-center justify-between")}
          >
            <div data-ra4909b75={""}>
              <h3
                data-ra4909b75={""}
                className={classes("text-lg font-semibold")}
              >
                {display(_ctx.fileName)}
              </h3>
              {_ctx.stats ? (
                <div
                  data-ra4909b75={""}
                  className={classes(
                    "text-sm text-gray-600 dark:text-gray-400 mt-1",
                  )}
                >
                  {display(_ctx.stats.columns)}
                  {" columns × "}
                  {display(_ctx.stats.rows)}
                  {" rows "}
                  {_ctx.stats.truncated ? (
                    <span
                      data-ra4909b75={""}
                      className={classes(
                        "text-yellow-600 dark:text-yellow-400",
                      )}
                    >
                      {" (truncated to "}
                      {display(_ctx.stats.maxRows)}
                      {" rows) "}
                    </span>
                  ) : null}
                  {_ctx.stats.fileSize !== "Unknown" ? (
                    <span data-ra4909b75={""} className={classes("ml-2")}>
                      {" · "}
                      {display(_ctx.stats.fileSize)}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
            {_ctx.fileFormat ? (
              <div
                data-ra4909b75={""}
                className={classes(
                  "badge px-3 py-1 bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 rounded-full text-sm",
                )}
              >
                {display(_ctx.fileFormat.toUpperCase())}
              </div>
            ) : null}
          </div>
          {_ctx.selectedTARFile ? (
            <div
              data-ra4909b75={""}
              className={classes(
                "mt-2 text-sm text-gray-600 dark:text-gray-400",
              )}
            >
              {" Viewing: "}
              {display(_ctx.selectedTARFile.name)}
              {" ("}
              {display(_ctx.formatBytes(_ctx.selectedTARFile.size))}
              {") "}
            </div>
          ) : null}
        </div>
        {_ctx.loading ? (
          <div
            data-ra4909b75={""}
            className={classes("loading p-8 text-center")}
          >
            <div
              data-ra4909b75={""}
              className={classes(
                "spinner inline-block w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin",
              )}
            ></div>
            <div
              data-ra4909b75={""}
              className={classes("mt-2 text-gray-600 dark:text-gray-400")}
            >
              {" Loading preview... "}
            </div>
          </div>
        ) : _ctx.error ? (
          <div data-ra4909b75={""} className={classes("error p-8 text-center")}>
            <div
              data-ra4909b75={""}
              className={classes("text-red-600 dark:text-red-400 text-lg")}
            >
              {"⚠️ Error"}
            </div>
            <div
              data-ra4909b75={""}
              className={classes("mt-2 text-gray-700 dark:text-gray-300")}
            >
              {display(_ctx.error)}
            </div>
          </div>
        ) : _ctx.isTAR && !_ctx.selectedTARFile ? (
          <div data-ra4909b75={""} className={classes("tar-listing")}>
            <TARFileList
              data-ra4909b75={""}
              files={_ctx.tarFiles}
              onSelect={_ctx.selectTARFile}
            ></TARFileList>
          </div>
        ) : _ctx.previewData ? (
          <div data-ra4909b75={""} className={classes("data-grid")}>
            <DataGridEnhanced
              data-ra4909b75={""}
              columns={_ctx.previewData.columns}
              rows={_ctx.previewData.rows}
              truncated={_ctx.previewData.truncated}
              onRowSelected={_ctx.handleRowSelected}
            ></DataGridEnhanced>
          </div>
        ) : (
          <div
            data-ra4909b75={""}
            className={classes(
              "no-data p-8 text-center text-gray-600 dark:text-gray-400",
            )}
          >
            {" No data to display "}
          </div>
        )}
      </div>
    </>
  );
});

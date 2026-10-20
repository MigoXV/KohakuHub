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
import { formatBytes, detectFormat } from "./api";
import "./TARFileList.css";
export default view(function Page_TARFileList({
  props: __props,
  lifecycle: ___life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: __emit,
  expose: ___expose,
  refs: $refs,
}) {
  const props = withDefaults(__props, {
    files: {
      type: Array,
      required: true,
    },
  });
  const emit = __emit;
  const filter = cell("");

  // Filter files
  const filteredFiles = derived(() => {
    if (!filter.value) return props.files;
    const query = filter.value.toLowerCase();
    return props.files.filter((f) => f.name.toLowerCase().includes(query));
  });

  // Group files by directory
  const groupedFiles = derived(() => {
    const groups = {};
    for (const file of filteredFiles.value) {
      const parts = file.name.split("/");
      const dir = parts.length > 1 ? parts.slice(0, -1).join("/") : "/";
      if (!groups[dir]) {
        groups[dir] = [];
      }
      groups[dir].push({
        ...file,
        basename: parts[parts.length - 1],
      });
    }
    return groups;
  });

  // Check if file is previewable
  function isPreviewable(fileName) {
    const format = detectFormat(fileName);
    return format && format !== "tar";
  }

  // Handle file selection
  function selectFile(file) {
    if (!isPreviewable(file.name)) {
      return;
    }
    emit("select", file);
  }
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get emit() {
        return emit;
      },
      get filter() {
        return filter;
      },
      get filteredFiles() {
        return filteredFiles;
      },
      get groupedFiles() {
        return groupedFiles;
      },
      get isPreviewable() {
        return isPreviewable;
      },
      get selectFile() {
        return selectFile;
      },
      get formatBytes() {
        return formatBytes;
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
      <div data-reee56658={""} className={classes("tar-file-list")}>
        <div
          data-reee56658={""}
          className={classes(
            "header p-4 border-b border-gray-200 dark:border-gray-700",
          )}
        >
          <h4
            data-reee56658={""}
            className={classes("text-lg font-semibold mb-2")}
          >
            {"Archive Contents"}
          </h4>
          <input
            data-reee56658={""}
            value={_ctx.filter ?? ""}
            onChange={($event) => {
              _ctx.filter = $event.target.value;
            }}
            type={"text"}
            placeholder={"Filter files..."}
            className={classes(
              "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800 text-black dark:text-white",
            )}
          />
        </div>
        <div
          data-reee56658={""}
          className={classes("file-list overflow-auto")}
          style={styleObject("max-height: 500px")}
        >
          <>
            {each(
              _ctx.groupedFiles,
              (files, dir) => (
                <div
                  data-reee56658={""}
                  key={dir}
                  className={classes("directory-group")}
                >
                  <div
                    data-reee56658={""}
                    className={classes(
                      "directory-header px-4 py-2 bg-gray-100 dark:bg-gray-800 text-sm font-semibold sticky top-0",
                    )}
                  >
                    {" 📁 "}
                    {display(dir)}
                  </div>
                  <>
                    {each(
                      files,
                      (file, ___index) => (
                        <div
                          data-reee56658={""}
                          key={file.name}
                          className={classes([
                            "file-item px-4 py-3 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-gray-800",
                            {
                              "cursor-pointer": _ctx.isPreviewable(file.name),
                              "opacity-50 cursor-not-allowed":
                                !_ctx.isPreviewable(file.name),
                            },
                          ])}
                          onClick={(_$event) => {
                            _ctx.selectFile(file);
                          }}
                        >
                          <div
                            data-reee56658={""}
                            className={classes("file-info flex-1")}
                          >
                            <div
                              data-reee56658={""}
                              className={classes("file-name font-medium")}
                            >
                              {display(file.basename)}
                            </div>
                            <div
                              data-reee56658={""}
                              className={classes(
                                "file-size text-sm text-gray-600 dark:text-gray-400",
                              )}
                            >
                              {display(_ctx.formatBytes(file.size))}
                            </div>
                          </div>
                          {_ctx.isPreviewable(file.name) ? (
                            <div
                              data-reee56658={""}
                              className={classes(
                                "preview-badge px-2 py-1 bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 rounded text-xs",
                              )}
                            >
                              {" Preview → "}
                            </div>
                          ) : (
                            <div
                              data-reee56658={""}
                              className={classes(
                                "not-previewable text-xs text-gray-500 dark:text-gray-500",
                              )}
                            >
                              {" Not previewable "}
                            </div>
                          )}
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
        {_ctx.filteredFiles.length === 0 ? (
          <div
            data-reee56658={""}
            className={classes(
              "empty-state p-8 text-center text-gray-600 dark:text-gray-400",
            )}
          >
            {" No files found "}
          </div>
        ) : null}
      </div>
    </>
  );
});

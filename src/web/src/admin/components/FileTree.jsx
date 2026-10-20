import {
  view,
  bindings,
  cell,
  withDefaults,
  classes,
  styleObject,
  display,
} from "@shared/state";
import * as UI from "@shared/ui";
const { ElInput, ElButton, ElTable, ElTableColumn, ElTag } = UI;
import { getRepositoryFiles, formatBytes } from "@admin/utils/api";
import { ElMessage } from "@shared/ui";
import "./FileTree.css";
export default view(function Page_FileTree({
  props: __props,
  lifecycle: __life,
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
    token: {
      type: String,
      required: true,
    },
  });
  const files = cell([]);
  const loading = cell(false);
  const selectedRef = cell("main");
  async function loadFiles() {
    loading.value = true;
    try {
      const response = await getRepositoryFiles(
        props.token,
        props.repoType,
        props.namespace,
        props.name,
        selectedRef.value,
      );
      files.value = response.files || [];
    } catch (error) {
      console.error("Failed to load files:", error);
      ElMessage.error(
        error.response?.data?.detail?.error ||
          "Failed to load repository files",
      );
    } finally {
      loading.value = false;
    }
  }
  function getFileIcon(path) {
    const ext = path.split(".").pop().toLowerCase();
    const iconMap = {
      // Models
      safetensors: "i-carbon-model",
      bin: "i-carbon-model",
      pt: "i-carbon-model",
      pth: "i-carbon-model",
      ckpt: "i-carbon-model",
      onnx: "i-carbon-model",
      gguf: "i-carbon-model",
      // Config/JSON
      json: "i-carbon-code",
      yaml: "i-carbon-code",
      yml: "i-carbon-code",
      toml: "i-carbon-code",
      cfg: "i-carbon-code",
      // Text/Markdown
      md: "i-carbon-document",
      txt: "i-carbon-document",
      rst: "i-carbon-document",
      // Python
      py: "i-carbon-logo-python",
      // Archives
      zip: "i-carbon-archive",
      tar: "i-carbon-archive",
      gz: "i-carbon-archive",
      // Default
      default: "i-carbon-document",
    };
    return iconMap[ext] || iconMap.default;
  }
  function truncateSHA(sha) {
    return sha ? sha.substring(0, 16) + "..." : "-";
  }
  __life.onMount(() => {
    loadFiles();
  });

  // Watch for repository changes
  __life.observe(
    () => [props.repoType, props.namespace, props.name],
    () => {
      // Reset ref to main when switching repos
      selectedRef.value = "main";
      loadFiles();
    },
    {
      immediate: false,
    },
  );

  // Watch for ref changes
  __life.observe(selectedRef, () => {
    loadFiles();
  });
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get files() {
        return files;
      },
      get loading() {
        return loading;
      },
      get selectedRef() {
        return selectedRef;
      },
      get loadFiles() {
        return loadFiles;
      },
      get getFileIcon() {
        return getFileIcon;
      },
      get truncateSHA() {
        return truncateSHA;
      },
      get getRepositoryFiles() {
        return getRepositoryFiles;
      },
      get formatBytes() {
        return formatBytes;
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
      <div data-rb952a19a={""} className={classes("file-tree-container")}>
        <div
          data-rb952a19a={""}
          className={classes("flex justify-between items-center mb-4")}
        >
          <div
            data-rb952a19a={""}
            className={classes("flex items-center gap-2")}
          >
            <span
              data-rb952a19a={""}
              className={classes("text-sm font-semibold")}
            >
              {"Branch/Ref:"}
            </span>
            <ElInput
              data-rb952a19a={""}
              modelValue={_ctx.selectedRef ?? undefined}
              onUpdateModelValue={($event) => {
                _ctx.selectedRef = $event;
              }}
              placeholder={"main"}
              style={styleObject("width: 200px")}
              size={"small"}
              slots={{
                prepend: (__slot) => (
                  <>
                    <div
                      data-rb952a19a={""}
                      className={classes("i-carbon-branch")}
                    ></div>
                  </>
                ),
              }}
            ></ElInput>
            <ElButton
              data-rb952a19a={""}
              size={"small"}
              onClick={_ctx.loadFiles}
              icon={"Refresh"}
            >
              {" Refresh "}
            </ElButton>
          </div>
          <div data-rb952a19a={""} className={classes("text-sm text-gray-500")}>
            {display(_ctx.files.length)}
            {" files"}
          </div>
        </div>
        <ElTable
          data-rb952a19a={""}
          data={_ctx.files}
          loading={_ctx.loading}
          stripe={true}
          style={styleObject("width: 100%")}
          maxHeight={"500"}
        >
          <ElTableColumn
            data-rb952a19a={""}
            label={"Path"}
            minWidth={"300"}
            slots={{
              default: ({ row }) => (
                <>
                  <div
                    data-rb952a19a={""}
                    className={classes("flex items-center gap-2")}
                  >
                    <div
                      data-rb952a19a={""}
                      className={classes("text-gray-600")}
                    ></div>
                    <span
                      data-rb952a19a={""}
                      className={classes("font-mono text-sm")}
                    >
                      {display(row.path)}
                    </span>
                    {row.is_lfs ? (
                      <ElTag
                        data-rb952a19a={""}
                        type={"warning"}
                        size={"small"}
                        effect={"plain"}
                      >
                        {" LFS "}
                      </ElTag>
                    ) : null}
                  </div>
                </>
              ),
            }}
          ></ElTableColumn>
          <ElTableColumn
            data-rb952a19a={""}
            label={"Size"}
            width={"120"}
            align={"right"}
            slots={{
              default: ({ row }) => (
                <>
                  <span
                    data-rb952a19a={""}
                    className={classes("font-mono text-sm")}
                  >
                    {display(_ctx.formatBytes(row.size))}
                  </span>
                </>
              ),
            }}
          ></ElTableColumn>
          <ElTableColumn
            data-rb952a19a={""}
            label={"Versions"}
            width={"100"}
            align={"center"}
            slots={{
              default: ({ row }) => (
                <>
                  <ElTag data-rb952a19a={""} type={"info"} size={"small"}>
                    {display(row.version_count)}
                  </ElTag>
                </>
              ),
            }}
          ></ElTableColumn>
          <ElTableColumn
            data-rb952a19a={""}
            label={"SHA256"}
            width={"200"}
            slots={{
              default: ({ row }) => (
                <>
                  {row.sha256 ? (
                    <code
                      data-rb952a19a={""}
                      className={classes(
                        "text-xs text-gray-600 dark:text-gray-400",
                      )}
                    >
                      {display(_ctx.truncateSHA(row.sha256))}
                    </code>
                  ) : (
                    <span
                      data-rb952a19a={""}
                      className={classes("text-gray-400")}
                    >
                      {"-"}
                    </span>
                  )}
                </>
              ),
            }}
          ></ElTableColumn>
        </ElTable>
        <div
          data-rb952a19a={""}
          className={classes("mt-4 p-3 bg-gray-50 dark:bg-gray-800 rounded")}
        >
          <div
            data-rb952a19a={""}
            className={classes("flex justify-between text-sm")}
          >
            <span
              data-rb952a19a={""}
              className={classes("text-gray-600 dark:text-gray-400")}
            >
              {"Total Files:"}
            </span>
            <span data-rb952a19a={""} className={classes("font-semibold")}>
              {display(_ctx.files.length)}
            </span>
          </div>
          <div
            data-rb952a19a={""}
            className={classes("flex justify-between text-sm mt-1")}
          >
            <span
              data-rb952a19a={""}
              className={classes("text-gray-600 dark:text-gray-400")}
            >
              {"LFS Files:"}
            </span>
            <span data-rb952a19a={""} className={classes("font-semibold")}>
              {display(_ctx.files.filter((f) => f.is_lfs).length)}
            </span>
          </div>
          <div
            data-rb952a19a={""}
            className={classes("flex justify-between text-sm mt-1")}
          >
            <span
              data-rb952a19a={""}
              className={classes("text-gray-600 dark:text-gray-400")}
            >
              {"Total Size:"}
            </span>
            <span data-rb952a19a={""} className={classes("font-semibold")}>
              {display(
                _ctx.formatBytes(
                  _ctx.files.reduce((sum, f) => sum + f.size, 0),
                ),
              )}
            </span>
          </div>
        </div>
      </div>
    </>
  );
});

import { Button, Loading } from "@eacsu/mina-ui";
import { ModelInput } from "@shared/ui";
import {
  view,
  bindings,
  cell,
  withDefaults,
  classes,
  display,
} from "@shared/state";
import * as UI from "@shared/ui";
const { ElTable, ElTableColumn, ElTag } = UI;
import { getRepositoryFiles, formatBytes } from "@admin/utils/api";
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
  const loadError = cell("");
  const selectedRef = cell("main");
  async function loadFiles() {
    if (loading.value) return;
    loading.value = true;
    loadError.value = "";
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
      loadError.value =
        error.response?.data?.detail?.error || "无法加载文件，请重试。";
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
        <form
          className="repo-file-filter"
          onSubmit={(event) => {
            event.preventDefault();
            _ctx.loadFiles();
          }}
        >
          <ModelInput
            aria-label="分支或版本"
            value={_ctx.selectedRef}
            onValueChange={(value) => {
              _ctx.selectedRef = value;
            }}
            placeholder="main"
          />
          <Button
            type={"submit"}
            aria-busy={!!_ctx.loading}
            disabled={_ctx.loading}
          >
            {_ctx.loading && <Loading label="" />}
            刷新
          </Button>
        </form>
        {loadError.value && (
          <p className="repo-detail-status" role="alert">
            {loadError.value}
          </p>
        )}
        <ElTable
          data-rb952a19a={""}
          data={_ctx.files}
          loading={_ctx.loading}
          emptyText={loadError.value ? "文件详情暂不可用" : "暂无文件"}
        >
          <ElTableColumn
            data-rb952a19a={""}
            label={"路径"}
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
                      className={classes("text-muted")}
                    ></div>
                    <span data-rb952a19a={""} className="repo-file-path">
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
            label={"大小"}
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
            label={"版本"}
            width={"100"}
            align={"center"}
            slots={{
              default: ({ row }) => row.version_count ?? "—",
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
                      className={classes("text-xs text-muted dark:text-muted")}
                    >
                      {display(_ctx.truncateSHA(row.sha256))}
                    </code>
                  ) : (
                    <span data-rb952a19a={""} className={classes("text-muted")}>
                      {"-"}
                    </span>
                  )}
                </>
              ),
            }}
          ></ElTableColumn>
        </ElTable>
        {!_ctx.loading && !loadError.value && (
          <p className="repo-file-summary">
            {_ctx.files.length} 个文件 ·{" "}
            {_ctx.files.filter((file) => file.is_lfs).length} 个 LFS 文件 · 共{" "}
            {_ctx.formatBytes(
              _ctx.files.reduce((sum, file) => sum + file.size, 0),
            )}
          </p>
        )}
      </div>
    </>
  );
});

import { Button, Dialog as MinaDialog, Loading } from "@eacsu/mina-ui";

import { showMessage, FormField, ModelInput } from "@shared/ui";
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
const { ElBreadcrumb, ElBreadcrumbItem, ElIcon, ElForm } = UI;

import CodeEditor from "@/components/common/CodeEditor.jsx";
import { repoAPI } from "@/utils/api";
import { useAuthStore } from "@/stores/auth";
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

  // State
  const loading = cell(true);
  const error = cell(null);
  const fileContent = cell("");
  const originalContent = cell("");
  const editorRef = cell(null);
  const showCommitDialog = cell(false);
  const committing = cell(false);
  const commitForm = cell({
    message: `Update ${filePath.value}`,
    description: "",
  });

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
    return match ? match[1].toLowerCase() : "txt";
  });
  const pathSegments = derived(() => {
    return filePath.value ? filePath.value.split("/").filter(Boolean) : [];
  });
  const fileUrl = derived(() => {
    return `/${repoType.value}s/${namespace.value}/${name.value}/resolve/${branch.value}/${filePath.value}`;
  });
  const blobUrl = derived(() => {
    return `/${repoType.value}s/${namespace.value}/${name.value}/blob/${branch.value}/${filePath.value}`;
  });

  // Methods
  async function loadFileContent() {
    loading.value = true;
    error.value = null;
    try {
      const response = await fetch(fileUrl.value);
      if (!response.ok) {
        throw new Error("File not found");
      }
      const content = await response.text();
      fileContent.value = content;
      originalContent.value = content;
    } catch (err) {
      error.value = err.message || "Failed to load file";
      console.error("Failed to load file:", err);
    } finally {
      loading.value = false;
    }
  }
  function handleSave(_content, _onSuccess, _onError) {
    // Show commit dialog
    showCommitDialog.value = true;
  }
  async function submitCommit() {
    if (!commitForm.value.message.trim()) {
      showMessage.warning("Please enter a commit message");
      return;
    }
    committing.value = true;
    try {
      // Use HuggingFace Hub API to commit the file
      await repoAPI.commitFiles(
        repoType.value,
        namespace.value,
        name.value,
        branch.value,
        {
          files: [
            {
              path: filePath.value,
              content: fileContent.value,
            },
          ],
          message: commitForm.value.message,
          description: commitForm.value.description,
        },
      );
      showMessage.success("Changes committed successfully");
      showCommitDialog.value = false;

      // Update original content to prevent "unsaved changes" warning
      originalContent.value = fileContent.value;

      // Navigate back to blob view
      setTimeout(() => {
        router.push(blobUrl.value);
      }, 500);
    } catch (err) {
      const errorMsg = err.response?.data?.detail || "Failed to commit changes";
      showMessage.error(errorMsg);
      console.error("Commit error:", err);
    } finally {
      committing.value = false;
    }
  }
  function cancelEdit() {
    router.push(blobUrl.value);
  }

  // Lifecycle
  __life.onMount(() => {
    // Check if user has permission to edit
    if (!authStore.isAuthenticated) {
      showMessage.error("You must be logged in to edit files");
      router.push(`/${repoType.value}s/${namespace.value}/${name.value}`);
      return;
    }
    if (!authStore.canWriteToNamespace(namespace.value)) {
      showMessage.error("You don't have permission to edit this file");
      router.push(blobUrl.value);
      return;
    }
    loadFileContent();
  });

  // Warn on page leave if there are unsaved changes
  __life.beforeLeave((_to, _from, next) => {
    next(fileContent.value === originalContent.value);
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
      get loading() {
        return loading;
      },
      get error() {
        return error;
      },
      get fileContent() {
        return fileContent;
      },
      get originalContent() {
        return originalContent;
      },
      get editorRef() {
        return editorRef;
      },
      get showCommitDialog() {
        return showCommitDialog;
      },
      get committing() {
        return committing;
      },
      get commitForm() {
        return commitForm;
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
      get blobUrl() {
        return blobUrl;
      },
      get loadFileContent() {
        return loadFileContent;
      },
      get handleSave() {
        return handleSave;
      },
      get submitCommit() {
        return submitCommit;
      },
      get cancelEdit() {
        return cancelEdit;
      },
      get showMessage() {
        return showMessage;
      },
      get CodeEditor() {
        return CodeEditor;
      },
      get repoAPI() {
        return repoAPI;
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
      <div data-r1c0225ce={""} className={classes("container-main")}>
        <ElBreadcrumb
          data-r1c0225ce={""}
          separator={"/"}
          className={classes("mb-6 text-ink dark:text-muted")}
        >
          <ElBreadcrumbItem
            data-r1c0225ce={""}
            to={{
              path: "/",
            }}
          >
            {"首页"}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem
            data-r1c0225ce={""}
            to={{
              path: `/${_ctx.repoType}s`,
            }}
          >
            {display(_ctx.repoTypeLabel)}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem
            data-r1c0225ce={""}
            to={{
              path: `/${_ctx.namespace}`,
            }}
          >
            {display(_ctx.namespace)}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem
            data-r1c0225ce={""}
            to={{
              path: `/${_ctx.repoType}s/${_ctx.namespace}/${_ctx.name}`,
            }}
          >
            {display(_ctx.name)}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem data-r1c0225ce={""}>
            <span data-r1c0225ce={""} className={classes("text-muted")}>
              {"编辑"}
            </span>

            {display(_ctx.fileName)}
          </ElBreadcrumbItem>
        </ElBreadcrumb>
        {_ctx.loading ? (
          <div data-r1c0225ce={""} className={classes("text-center py-20")}>
            <ElIcon
              data-r1c0225ce={""}
              className={classes("is-loading")}
              size={40}
            >
              <div
                data-r1c0225ce={""}
                className={classes("i-carbon-loading")}
              ></div>
            </ElIcon>
          </div>
        ) : _ctx.error ? (
          <div data-r1c0225ce={""} className={classes("text-center py-20")}>
            <div
              data-r1c0225ce={""}
              className={classes("i-carbon-warning text-6xl text-accent mb-4")}
            ></div>
            <h2
              data-r1c0225ce={""}
              className={classes("text-2xl font-bold mb-2")}
            >
              {display(_ctx.error)}
            </h2>
            <Button
              data-r1c0225ce={""}
              onClick={(_$event) => {
                _ctx.$router.back();
              }}
            >
              {"返回"}
            </Button>
          </div>
        ) : (
          <div data-r1c0225ce={""}>
            <div data-r1c0225ce={""} className={classes("card mb-6")}>
              <div
                data-r1c0225ce={""}
                className={classes("flex items-center justify-between")}
              >
                <div
                  data-r1c0225ce={""}
                  className={classes("flex items-center gap-3")}
                >
                  <div
                    data-r1c0225ce={""}
                    className={classes("i-carbon-edit text-3xl text-accent")}
                  ></div>
                  <div data-r1c0225ce={""}>
                    <h1
                      data-r1c0225ce={""}
                      className={classes("text-2xl font-bold")}
                    >
                      {"编辑： "}
                      {display(_ctx.fileName)}
                    </h1>
                    <div
                      data-r1c0225ce={""}
                      className={classes(
                        "text-sm text-muted dark:text-muted mt-1",
                      )}
                    >
                      <ElBreadcrumb
                        data-r1c0225ce={""}
                        separator={"/"}
                        className={classes("inline")}
                      >
                        <>
                          {each(
                            _ctx.pathSegments,
                            (segment, idx) => (
                              <ElBreadcrumbItem data-r1c0225ce={""} key={idx}>
                                {display(segment)}
                              </ElBreadcrumbItem>
                            ),
                            undefined,
                          )}
                        </>
                      </ElBreadcrumb>
                    </div>
                  </div>
                </div>
                <div
                  data-r1c0225ce={""}
                  className={classes("flex items-center gap-2")}
                >
                  <Button data-r1c0225ce={""} onClick={_ctx.cancelEdit}>
                    <div
                      data-r1c0225ce={""}
                      className={classes("i-carbon-close inline-block mr-1")}
                    ></div>
                    {" 取消 "}
                  </Button>
                </div>
              </div>
            </div>
            <div data-r1c0225ce={""} className={classes("card")}>
              <CodeEditor
                data-r1c0225ce={""}
                ref={(node) => {
                  _ctx.$refs["editorRef"] = node;
                  _ctx["editorRef"] = node;
                }}
                modelValue={_ctx.fileContent ?? undefined}
                onUpdateModelValue={($event) => {
                  _ctx.fileContent = $event;
                }}
                language={_ctx.fileExtension}
                height={"calc(100vh - 350px)"}
                onSave={_ctx.handleSave}
              ></CodeEditor>
            </div>
            <MinaDialog
              title={"提交更改"}
              size="md"
              open={!!_ctx.showCommitDialog}
              onOpenChange={($event) => {
                _ctx.showCommitDialog = $event;
              }}
              busy={!!_ctx.committing}
              footer={
                <>
                  <Button
                    data-r1c0225ce={""}
                    onClick={(_$event) => {
                      _ctx.showCommitDialog = false;
                    }}
                  >
                    {"取消"}
                  </Button>
                  <Button
                    variant="primary"
                    aria-busy={!!_ctx.committing}
                    disabled={_ctx.committing}
                    data-r1c0225ce={""}
                    onClick={_ctx.submitCommit}
                  >
                    {_ctx.committing && <Loading label="" />}
                    {" 提交更改 "}
                  </Button>
                </>
              }
            >
              <ElForm
                data-r1c0225ce={""}
                model={_ctx.commitForm}
                labelPosition={"top"}
              >
                <FormField data-r1c0225ce={""} label={"提交信息"}>
                  <ModelInput
                    data-r1c0225ce={""}
                    value={_ctx.commitForm.message ?? undefined}
                    onValueChange={($event) => {
                      _ctx.commitForm.message = $event;
                    }}
                    type={"textarea"}
                    rows={3}
                    placeholder={"Update file via web editor"}
                  />
                </FormField>
                <FormField data-r1c0225ce={""} label={"提交说明（选填）"}>
                  <ModelInput
                    data-r1c0225ce={""}
                    value={_ctx.commitForm.description ?? undefined}
                    onValueChange={($event) => {
                      _ctx.commitForm.description = $event;
                    }}
                    type={"textarea"}
                    rows={2}
                    placeholder={"Additional details about this change..."}
                  />
                </FormField>
              </ElForm>
            </MinaDialog>
          </div>
        )}
      </div>
    </>
  );
});

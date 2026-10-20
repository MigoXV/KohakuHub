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
const {
  ElBreadcrumb,
  ElBreadcrumbItem,
  ElIcon,
  ElButton,
  ElDialog,
  ElForm,
  ElFormItem,
  ElInput,
} = UI;
import { ElMessage } from "@shared/ui";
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
      ElMessage.warning("Please enter a commit message");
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
      ElMessage.success("Changes committed successfully");
      showCommitDialog.value = false;

      // Update original content to prevent "unsaved changes" warning
      originalContent.value = fileContent.value;

      // Navigate back to blob view
      setTimeout(() => {
        router.push(blobUrl.value);
      }, 500);
    } catch (err) {
      const errorMsg = err.response?.data?.detail || "Failed to commit changes";
      ElMessage.error(errorMsg);
      console.error("Commit error:", err);
    } finally {
      committing.value = false;
    }
  }
  function cancelEdit() {
    if (fileContent.value !== originalContent.value) {
      if (
        confirm(
          "You have unsaved changes. Are you sure you want to leave this page?",
        )
      ) {
        router.push(blobUrl.value);
      }
    } else {
      router.push(blobUrl.value);
    }
  }

  // Lifecycle
  __life.onMount(() => {
    // Check if user has permission to edit
    if (!authStore.isAuthenticated) {
      ElMessage.error("You must be logged in to edit files");
      router.push(`/${repoType.value}s/${namespace.value}/${name.value}`);
      return;
    }
    if (!authStore.canWriteToNamespace(namespace.value)) {
      ElMessage.error("You don't have permission to edit this file");
      router.push(blobUrl.value);
      return;
    }
    loadFileContent();
  });

  // Warn on page leave if there are unsaved changes
  __life.beforeLeave((_to, _from, next) => {
    if (fileContent.value !== originalContent.value) {
      const answer = confirm(
        "You have unsaved changes. Are you sure you want to leave this page?",
      );
      if (answer) {
        next();
      } else {
        next(false);
      }
    } else {
      next();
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
      get ElMessage() {
        return ElMessage;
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
          className={classes("mb-6 text-gray-700 dark:text-gray-300")}
        >
          <ElBreadcrumbItem
            data-r1c0225ce={""}
            to={{
              path: "/",
            }}
          >
            {"Home"}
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
            <span data-r1c0225ce={""} className={classes("text-gray-500")}>
              {"Edit:"}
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
              className={classes("i-carbon-warning text-6xl text-red-500 mb-4")}
            ></div>
            <h2
              data-r1c0225ce={""}
              className={classes("text-2xl font-bold mb-2")}
            >
              {display(_ctx.error)}
            </h2>
            <ElButton
              data-r1c0225ce={""}
              onClick={(_$event) => {
                _ctx.$router.back();
              }}
            >
              {"Go Back"}
            </ElButton>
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
                    className={classes("i-carbon-edit text-3xl text-blue-500")}
                  ></div>
                  <div data-r1c0225ce={""}>
                    <h1
                      data-r1c0225ce={""}
                      className={classes("text-2xl font-bold")}
                    >
                      {"Editing: "}
                      {display(_ctx.fileName)}
                    </h1>
                    <div
                      data-r1c0225ce={""}
                      className={classes(
                        "text-sm text-gray-600 dark:text-gray-400 mt-1",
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
                  <ElButton data-r1c0225ce={""} onClick={_ctx.cancelEdit}>
                    <div
                      data-r1c0225ce={""}
                      className={classes("i-carbon-close inline-block mr-1")}
                    ></div>
                    {" Cancel "}
                  </ElButton>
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
            <ElDialog
              data-r1c0225ce={""}
              modelValue={_ctx.showCommitDialog ?? undefined}
              onUpdateModelValue={($event) => {
                _ctx.showCommitDialog = $event;
              }}
              title={"Commit Changes"}
              width={"500px"}
              slots={{
                footer: (__slot) => (
                  <>
                    <ElButton
                      data-r1c0225ce={""}
                      onClick={(_$event) => {
                        _ctx.showCommitDialog = false;
                      }}
                    >
                      {"Cancel"}
                    </ElButton>
                    <ElButton
                      data-r1c0225ce={""}
                      type={"primary"}
                      loading={_ctx.committing}
                      onClick={_ctx.submitCommit}
                    >
                      {" Commit Changes "}
                    </ElButton>
                  </>
                ),
              }}
            >
              <ElForm
                data-r1c0225ce={""}
                model={_ctx.commitForm}
                labelPosition={"top"}
              >
                <ElFormItem data-r1c0225ce={""} label={"Commit message"}>
                  <ElInput
                    data-r1c0225ce={""}
                    modelValue={_ctx.commitForm.message ?? undefined}
                    onUpdateModelValue={($event) => {
                      _ctx.commitForm.message = $event;
                    }}
                    type={"textarea"}
                    rows={3}
                    placeholder={"Update file via web editor"}
                  ></ElInput>
                </ElFormItem>
                <ElFormItem
                  data-r1c0225ce={""}
                  label={"Commit description (optional)"}
                >
                  <ElInput
                    data-r1c0225ce={""}
                    modelValue={_ctx.commitForm.description ?? undefined}
                    onUpdateModelValue={($event) => {
                      _ctx.commitForm.description = $event;
                    }}
                    type={"textarea"}
                    rows={2}
                    placeholder={"Additional details about this change..."}
                  ></ElInput>
                </ElFormItem>
              </ElForm>
            </ElDialog>
          </div>
        )}
      </div>
    </>
  );
});

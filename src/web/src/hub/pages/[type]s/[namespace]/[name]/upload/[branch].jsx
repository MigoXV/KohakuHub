import { view, bindings, derived, classes, display } from "@shared/state";
import * as UI from "@shared/ui";
const { ElBreadcrumb, ElBreadcrumbItem, ElTag, ElButton, ElAlert } = UI;
import { ElMessage } from "@shared/ui";
import { useAuthStore } from "@/stores/auth";
import FileUploader from "@/components/repo/FileUploader.jsx";
export default view(function Page__branch_({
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

  // Computed
  const repoTypeLabel = derived(() => {
    const labels = {
      model: "Models",
      dataset: "Datasets",
      space: "Spaces",
    };
    return labels[repoType.value] || "Models";
  });

  // Methods
  function handleUploadSuccess() {
    ElMessage.success("Files uploaded successfully");
    // Wait a bit to show success message
    setTimeout(() => {
      router.push(`/${repoType.value}s/${namespace.value}/${name.value}`);
    }, 1000);
  }
  function handleUploadError(error) {
    const errorMsg = error.response?.data?.detail || "Failed to upload files";
    ElMessage.error(errorMsg);
    console.error("Upload error:", error);
  }
  function goBack() {
    router.push(`/${repoType.value}s/${namespace.value}/${name.value}`);
  }

  // Lifecycle
  __life.onMount(() => {
    // Check if user has permission to upload
    if (!authStore.isAuthenticated) {
      ElMessage.error("You must be logged in to upload files");
      router.push(`/${repoType.value}s/${namespace.value}/${name.value}`);
      return;
    }
    if (!authStore.canWriteToNamespace(namespace.value)) {
      ElMessage.error("You don't have permission to upload to this repository");
      router.push(`/${repoType.value}s/${namespace.value}/${name.value}`);
      return;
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
      get repoTypeLabel() {
        return repoTypeLabel;
      },
      get handleUploadSuccess() {
        return handleUploadSuccess;
      },
      get handleUploadError() {
        return handleUploadError;
      },
      get goBack() {
        return goBack;
      },
      get ElMessage() {
        return ElMessage;
      },
      get useAuthStore() {
        return useAuthStore;
      },
      get FileUploader() {
        return FileUploader;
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
      <div data-rcb5c2cdb={""} className={classes("container-main")}>
        <ElBreadcrumb
          data-rcb5c2cdb={""}
          separator={"/"}
          className={classes("mb-6 text-gray-700 dark:text-gray-300")}
        >
          <ElBreadcrumbItem
            data-rcb5c2cdb={""}
            to={{
              path: "/",
            }}
          >
            {"Home"}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem
            data-rcb5c2cdb={""}
            to={{
              path: `/${_ctx.repoType}s`,
            }}
          >
            {display(_ctx.repoTypeLabel)}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem
            data-rcb5c2cdb={""}
            to={{
              path: `/${_ctx.namespace}`,
            }}
          >
            {display(_ctx.namespace)}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem
            data-rcb5c2cdb={""}
            to={{
              path: `/${_ctx.repoType}s/${_ctx.namespace}/${_ctx.name}`,
            }}
          >
            {display(_ctx.name)}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem data-rcb5c2cdb={""}>
            {"Upload Files"}
          </ElBreadcrumbItem>
        </ElBreadcrumb>
        <div data-rcb5c2cdb={""} className={classes("card mb-6")}>
          <div
            data-rcb5c2cdb={""}
            className={classes("flex items-center justify-between")}
          >
            <div
              data-rcb5c2cdb={""}
              className={classes("flex items-center gap-3")}
            >
              <div
                data-rcb5c2cdb={""}
                className={classes(
                  "i-carbon-cloud-upload text-3xl text-blue-500",
                )}
              ></div>
              <div data-rcb5c2cdb={""}>
                <h1
                  data-rcb5c2cdb={""}
                  className={classes("text-2xl font-bold")}
                >
                  {"Upload Files"}
                </h1>
                <div
                  data-rcb5c2cdb={""}
                  className={classes(
                    "text-sm text-gray-600 dark:text-gray-400 mt-1",
                  )}
                >
                  {" Upload files to "}
                  <strong data-rcb5c2cdb={""}>
                    {display(_ctx.namespace)}
                    {"/"}
                    {display(_ctx.name)}
                  </strong>
                  {" on branch "}
                  <ElTag data-rcb5c2cdb={""} size={"small"}>
                    {display(_ctx.branch)}
                  </ElTag>
                </div>
              </div>
            </div>
            <ElButton data-rcb5c2cdb={""} onClick={_ctx.goBack}>
              <div
                data-rcb5c2cdb={""}
                className={classes("i-carbon-arrow-left inline-block mr-1")}
              ></div>
              {" Back to Repository "}
            </ElButton>
          </div>
        </div>
        <div data-rcb5c2cdb={""} className={classes("card")}>
          <ElAlert
            data-rcb5c2cdb={""}
            type={"info"}
            closable={false}
            className={classes("mb-4")}
            slots={{
              title: (__slot) => (
                <>
                  <div
                    data-rcb5c2cdb={""}
                    className={classes("flex items-center gap-2")}
                  >
                    <div
                      data-rcb5c2cdb={""}
                      className={classes("i-carbon-information")}
                    ></div>
                    {" Automatic LFS Detection "}
                  </div>
                </>
              ),
            }}
          >
            <div data-rcb5c2cdb={""} className={classes("text-sm")}>
              {
                " Large files will be automatically uploaded using Git LFS for efficient storage. LFS files are deduplicated and shared across repositories. "
              }
            </div>
          </ElAlert>
          <FileUploader
            data-rcb5c2cdb={""}
            repoType={_ctx.repoType}
            namespace={_ctx.namespace}
            name={_ctx.name}
            branch={_ctx.branch}
            onUploadSuccess={_ctx.handleUploadSuccess}
            onUploadError={_ctx.handleUploadError}
          ></FileUploader>
        </div>
      </div>
    </>
  );
});

import { view, bindings, derived } from "@shared/state";
import * as UI from "@shared/ui";
const { ElButton } = UI;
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
    <div className="container-main upload-page">
      <nav className="upload-location" aria-label="仓库位置">
        {_ctx.repoTypeLabel} / {_ctx.namespace} / {_ctx.name}
      </nav>
      <div className="upload-heading">
        <div>
          <h1>上传文件</h1>
          <p>
            上传文件至 {_ctx.namespace}/{_ctx.name} 的 {_ctx.branch} 分支。
          </p>
        </div>
        <ElButton onClick={_ctx.goBack}>返回仓库</ElButton>
      </div>
      <div className="upload-workspace">
        <FileUploader
          repoType={_ctx.repoType}
          namespace={_ctx.namespace}
          name={_ctx.name}
          branch={_ctx.branch}
          onUploadSuccess={_ctx.handleUploadSuccess}
          onUploadError={_ctx.handleUploadError}
        />
        <section className="upload-lfs">
          <h2>自动识别 LFS</h2>
          <p>大文件使用 Git LFS 高效存储。LFS 文件会去重，并在仓库间共享。</p>
        </section>
      </div>
    </div>
  );
});

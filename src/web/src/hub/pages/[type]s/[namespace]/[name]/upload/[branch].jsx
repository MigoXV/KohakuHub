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
  let redirectTimer;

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
      model: "模型",
      dataset: "数据集",
      space: "应用空间",
    };
    return labels[repoType.value];
  });

  // Methods
  function handleUploadSuccess() {
    redirectTimer = setTimeout(goBack, 1000);
  }
  function goBack() {
    router.push(`/${repoType.value}s/${namespace.value}/${name.value}`);
  }

  // Lifecycle
  __life.onMount(() => {
    // Check if user has permission to upload
    if (!authStore.isAuthenticated) {
      ElMessage.error("请先登录再上传文件");
      router.push(`/${repoType.value}s/${namespace.value}/${name.value}`);
      return;
    }
    if (!authStore.canWriteToNamespace(namespace.value)) {
      ElMessage.error("当前账户没有此仓库的上传权限");
      router.push(`/${repoType.value}s/${namespace.value}/${name.value}`);
      return;
    }
  });
  __life.onDispose(() => clearTimeout(redirectTimer));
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
        />
        <section className="upload-lfs">
          <h2>自动识别 LFS</h2>
          <p>大文件使用 Git LFS 高效存储。LFS 文件会去重，并在仓库间共享。</p>
        </section>
      </div>
    </div>
  );
});

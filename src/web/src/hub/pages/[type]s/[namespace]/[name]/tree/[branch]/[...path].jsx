import { view, bindings, derived } from "@shared/state";
import RepoViewer from "@/components/repo/RepoViewer.jsx";
export default view(function Page_____path_({
  props: __props,
  lifecycle: ___life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  const route = $route;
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
  const currentPath = derived(() => route.params.path || "");
  const _ctx = bindings(
    {
      get route() {
        return route;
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
      get currentPath() {
        return currentPath;
      },
      get RepoViewer() {
        return RepoViewer;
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
      <RepoViewer
        data-r21264bf0={""}
        repoType={_ctx.repoType}
        namespace={_ctx.namespace}
        name={_ctx.name}
        branch={_ctx.branch}
        currentPath={_ctx.currentPath}
        tab={"files"}
      ></RepoViewer>
    </>
  );
});

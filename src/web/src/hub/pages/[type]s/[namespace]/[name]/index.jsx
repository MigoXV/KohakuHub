import { view, bindings, derived } from "@shared/state";
import RepoViewer from "@/components/repo/RepoViewer.jsx";
export default view(function Page_index({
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
  const currentTab = derived(() => route.query.tab || "card");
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
      get currentTab() {
        return currentTab;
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
  return () => {
    return (
      <RepoViewer
        key={JSON.stringify([_ctx.repoType, _ctx.namespace, _ctx.name, _ctx.route.query.revision])}
        branch={_ctx.route.query.revision || "main"}
        repoType={_ctx.repoType}
        namespace={_ctx.namespace}
        name={_ctx.name}
        tab={_ctx.currentTab}
      />
    );
  };
});

import { view, bindings } from "@shared/state";
import RepoListPage from "@/components/pages/RepoListPage.jsx";
export default view(function Page_datasets({
  props: __props,
  lifecycle: ___life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  const _ctx = bindings(
    {
      get RepoListPage() {
        return RepoListPage;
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
      <RepoListPage data-r4cf922e4={""} repoType={"dataset"}></RepoListPage>
    </>
  );
});

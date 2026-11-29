import { view, bindings, classes } from "@shared/state";
import { useAdminStore } from "@admin/stores/admin";
import "./quotas.css";
export default view(function Page_quotas({
  props: __props,
  lifecycle: __life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  const router = $router;
  const adminStore = useAdminStore();
  __life.onMount(() => {
    if (!adminStore.token) {
      router.push("/login");
      return;
    }

    // Redirect to new Quota Overview page
    router.push("/QuotaOverview");
  });
  const _ctx = bindings(
    {
      get router() {
        return router;
      },
      get adminStore() {
        return adminStore;
      },
      get useAdminStore() {
        return useAdminStore;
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
      <div data-rd1e56dc5={""} className={classes("redirect-page")}>
        <p data-rd1e56dc5={""}>{"Redirecting to Quota Overview..."}</p>
      </div>
    </>
  );
});

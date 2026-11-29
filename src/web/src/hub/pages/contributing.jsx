import { view, bindings, cell } from "@shared/state";
import MarkdownPage from "@/components/common/MarkdownPage.jsx";
export default view(function Page_contributing({
  props: __props,
  lifecycle: __life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  const content = cell("Loading...");
  const error = cell(null);
  __life.onMount(async () => {
    try {
      // Fetch the CONTRIBUTING.md file
      const response = await fetch("/CONTRIBUTING.md");
      if (!response.ok) {
        throw new Error("Failed to load documentation");
      }
      content.value = await response.text();
    } catch (e) {
      error.value = e.message;
      content.value = `# Error Loading Documentation

${e.message}

Please check the documentation on [GitHub](https://github.com/KohakuBlueleaf/KohakuHub/blob/main/CONTRIBUTING.md).`;
    }
  });
  const _ctx = bindings(
    {
      get content() {
        return content;
      },
      get error() {
        return error;
      },
      get MarkdownPage() {
        return MarkdownPage;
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
      <MarkdownPage data-r57079006={""} content={_ctx.content}></MarkdownPage>
    </>
  );
});

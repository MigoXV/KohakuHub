import { view, bindings, withDefaults, classes } from "@shared/state";
import MarkdownViewer from "@/components/common/MarkdownViewer.jsx";

/**
 * @typedef {Object} Props
 * @property {string} content - Markdown content to render
 */
import "./MarkdownPage.css";
export default view(function Page_MarkdownPage({
  props: __props,
  lifecycle: ___life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  /**
   * @typedef {Object} Props
   * @property {string} content - Markdown content to render
   */
  const props = withDefaults(__props, {
    content: {
      type: String,
      required: true,
    },
  });
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get MarkdownViewer() {
        return MarkdownViewer;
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
      <div data-r5333da74={""} className={classes("container-main py-12")}>
        <article data-r5333da74={""} className={classes("max-w-4xl mx-auto")}>
          <div data-r5333da74={""} className={classes("card")}>
            <MarkdownViewer
              data-r5333da74={""}
              content={_ctx.content}
            ></MarkdownViewer>
          </div>
        </article>
      </div>
    </>
  );
});

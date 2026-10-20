import {
  view,
  bindings,
  derived,
  withDefaults,
  classes,
  display,
} from "@shared/state";
import * as UI from "@shared/ui";
const { ElTag } = UI;
import { getPipelineTagName } from "@/utils/metadata-helpers";
export default view(function Page_FrameworkCard({
  props: __props,
  lifecycle: ___life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  const props = withDefaults(__props, {
    metadata: {
      type: Object,
      required: true,
    },
  });
  const pipelineTagName = derived(() => {
    return props.metadata.pipeline_tag
      ? getPipelineTagName(props.metadata.pipeline_tag)
      : null;
  });
  const libraryIcon = derived(() => {
    const lib = props.metadata.library_name?.toLowerCase();
    const iconMap = {
      transformers: "i-carbon-model",
      diffusers: "i-carbon-image",
      timm: "i-carbon-image-reference",
      peft: "i-carbon-connect",
      "sentence-transformers": "i-carbon-text-align-justify",
    };
    return iconMap[lib] || "i-carbon-cube";
  });
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get pipelineTagName() {
        return pipelineTagName;
      },
      get libraryIcon() {
        return libraryIcon;
      },
      get getPipelineTagName() {
        return getPipelineTagName;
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
      <div data-rbc951bcf={""} className={classes("card")}>
        <h3
          data-rbc951bcf={""}
          className={classes(
            "font-semibold mb-3 text-gray-900 dark:text-white",
          )}
        >
          {"Framework"}
        </h3>
        <div data-rbc951bcf={""} className={classes("space-y-3 text-sm")}>
          {_ctx.metadata.library_name ? (
            <div
              data-rbc951bcf={""}
              className={classes("flex items-center gap-2")}
            >
              <div
                data-rbc951bcf={""}
                className={classes(
                  "text-base text-purple-500 dark:text-purple-400",
                )}
              ></div>
              <span
                data-rbc951bcf={""}
                className={classes("font-medium text-gray-900 dark:text-white")}
              >
                {display(_ctx.metadata.library_name)}
              </span>
            </div>
          ) : null}
          {_ctx.pipelineTagName ? (
            <div data-rbc951bcf={""}>
              <div
                data-rbc951bcf={""}
                className={classes(
                  "text-xs text-gray-600 dark:text-gray-400 mb-1",
                )}
              >
                {"Task:"}
              </div>
              <ElTag data-rbc951bcf={""} type={"success"} size={"small"}>
                {display(_ctx.pipelineTagName)}
              </ElTag>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
});

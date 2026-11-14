import {
  view,
  bindings,
  derived,
  withDefaults,
  classes,
  display,
  each,
} from "@shared/state";
import { RouterLink } from "@shared/router";
export default view(function Page_RelationshipsCard({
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
  const baseModelList = derived(() => {
    if (!props.metadata.base_model) return [];
    return Array.isArray(props.metadata.base_model)
      ? props.metadata.base_model
      : [props.metadata.base_model];
  });
  const datasetList = derived(() => {
    if (!props.metadata.datasets) return [];
    return Array.isArray(props.metadata.datasets)
      ? props.metadata.datasets
      : [props.metadata.datasets];
  });
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get baseModelList() {
        return baseModelList;
      },
      get datasetList() {
        return datasetList;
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
      <div data-r1c71839a={""} className={classes("card")}>
        <h3
          data-r1c71839a={""}
          className={classes("font-semibold mb-3 text-ink dark:text-white")}
        >
          {" 关联关系 "}
        </h3>
        <div data-r1c71839a={""} className={classes("space-y-3")}>
          {_ctx.baseModelList.length > 0 ? (
            <div data-r1c71839a={""}>
              <div
                data-r1c71839a={""}
                className={classes("text-xs text-muted dark:text-muted mb-2")}
              >
                {" Based on: "}
              </div>
              <div data-r1c71839a={""} className={classes("space-y-1")}>
                <>
                  {each(
                    _ctx.baseModelList,
                    (model, ___index) => (
                      <RouterLink
                        data-r1c71839a={""}
                        key={model}
                        to={`/models/${model}`}
                        className={classes(
                          "flex items-center gap-2 p-2 hover:bg-subtle dark:hover:bg-page rounded transition-colors group",
                        )}
                      >
                        <div
                          data-r1c71839a={""}
                          className={classes(
                            "i-carbon-model text-base text-accent dark:text-accent flex-shrink-0",
                          )}
                        ></div>
                        <span
                          data-r1c71839a={""}
                          className={classes(
                            "text-sm text-accent dark:text-accent group-hover:underline truncate",
                          )}
                        >
                          {display(model)}
                        </span>
                      </RouterLink>
                    ),
                    undefined,
                  )}
                </>
              </div>
            </div>
          ) : null}
          {_ctx.datasetList.length > 0 ? (
            <div data-r1c71839a={""}>
              <div
                data-r1c71839a={""}
                className={classes("text-xs text-muted dark:text-muted mb-2")}
              >
                {" Trained on: "}
              </div>
              <div data-r1c71839a={""} className={classes("space-y-1")}>
                <>
                  {each(
                    _ctx.datasetList,
                    (dataset, ___index) => (
                      <RouterLink
                        data-r1c71839a={""}
                        key={dataset}
                        to={`/datasets/${dataset}`}
                        className={classes(
                          "flex items-center gap-2 p-2 hover:bg-subtle dark:hover:bg-page rounded transition-colors group",
                        )}
                      >
                        <div
                          data-r1c71839a={""}
                          className={classes(
                            "i-carbon-data-set text-base text-accent dark:text-accent flex-shrink-0",
                          )}
                        ></div>
                        <span
                          data-r1c71839a={""}
                          className={classes(
                            "text-sm text-accent dark:text-accent group-hover:underline truncate",
                          )}
                        >
                          {display(dataset)}
                        </span>
                      </RouterLink>
                    ),
                    undefined,
                  )}
                </>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
});

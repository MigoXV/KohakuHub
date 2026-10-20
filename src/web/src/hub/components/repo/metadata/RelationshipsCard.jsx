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
          className={classes(
            "font-semibold mb-3 text-gray-900 dark:text-white",
          )}
        >
          {" Relationships "}
        </h3>
        <div data-r1c71839a={""} className={classes("space-y-3")}>
          {_ctx.baseModelList.length > 0 ? (
            <div data-r1c71839a={""}>
              <div
                data-r1c71839a={""}
                className={classes(
                  "text-xs text-gray-600 dark:text-gray-400 mb-2",
                )}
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
                          "flex items-center gap-2 p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors group",
                        )}
                      >
                        <div
                          data-r1c71839a={""}
                          className={classes(
                            "i-carbon-model text-base text-blue-500 dark:text-blue-400 flex-shrink-0",
                          )}
                        ></div>
                        <span
                          data-r1c71839a={""}
                          className={classes(
                            "text-sm text-blue-600 dark:text-blue-400 group-hover:underline truncate",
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
                className={classes(
                  "text-xs text-gray-600 dark:text-gray-400 mb-2",
                )}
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
                          "flex items-center gap-2 p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors group",
                        )}
                      >
                        <div
                          data-r1c71839a={""}
                          className={classes(
                            "i-carbon-data-set text-base text-green-500 dark:text-green-400 flex-shrink-0",
                          )}
                        ></div>
                        <span
                          data-r1c71839a={""}
                          className={classes(
                            "text-sm text-blue-600 dark:text-blue-400 group-hover:underline truncate",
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

import {
  view,
  bindings,
  cell,
  derived,
  withDefaults,
  classes,
  display,
  each,
} from "@shared/state";
import { RouterLink } from "@shared/router";
export default view(function Page_SidebarRelationshipsCard({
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
    namespace: {
      type: String,
      required: true,
    },
    namespaceLink: {
      type: String,
      required: true,
    },
    metadata: {
      type: Object,
      default: () => ({}),
    },
    repoType: {
      type: String,
      required: true,
    },
  });
  const INITIAL_SHOW = 2;
  const baseModelsExpanded = cell(false);
  const datasetsExpanded = cell(false);
  const allBaseModels = derived(() => {
    if (!props.metadata.base_model) return [];
    return Array.isArray(props.metadata.base_model)
      ? props.metadata.base_model
      : [props.metadata.base_model];
  });
  const visibleBaseModels = derived(() => {
    if (
      baseModelsExpanded.value ||
      allBaseModels.value.length <= INITIAL_SHOW
    ) {
      return allBaseModels.value;
    }
    return allBaseModels.value.slice(0, INITIAL_SHOW);
  });
  const hasMoreBaseModels = derived(() => {
    return allBaseModels.value.length > INITIAL_SHOW;
  });
  const remainingBaseModels = derived(() => {
    return allBaseModels.value.length - INITIAL_SHOW;
  });
  const allDatasets = derived(() => {
    if (!props.metadata.datasets) return [];
    return Array.isArray(props.metadata.datasets)
      ? props.metadata.datasets
      : [props.metadata.datasets];
  });
  const visibleDatasets = derived(() => {
    if (datasetsExpanded.value || allDatasets.value.length <= INITIAL_SHOW) {
      return allDatasets.value;
    }
    return allDatasets.value.slice(0, INITIAL_SHOW);
  });
  const hasMoreDatasets = derived(() => {
    return allDatasets.value.length > INITIAL_SHOW;
  });
  const remainingDatasets = derived(() => {
    return allDatasets.value.length - INITIAL_SHOW;
  });
  const hasContent = derived(() => {
    // Always show card since we always have author
    return true;
  });
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get INITIAL_SHOW() {
        return INITIAL_SHOW;
      },
      get baseModelsExpanded() {
        return baseModelsExpanded;
      },
      get datasetsExpanded() {
        return datasetsExpanded;
      },
      get allBaseModels() {
        return allBaseModels;
      },
      get visibleBaseModels() {
        return visibleBaseModels;
      },
      get hasMoreBaseModels() {
        return hasMoreBaseModels;
      },
      get remainingBaseModels() {
        return remainingBaseModels;
      },
      get allDatasets() {
        return allDatasets;
      },
      get visibleDatasets() {
        return visibleDatasets;
      },
      get hasMoreDatasets() {
        return hasMoreDatasets;
      },
      get remainingDatasets() {
        return remainingDatasets;
      },
      get hasContent() {
        return hasContent;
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
      {_ctx.hasContent ? (
        <div data-r5cbf9ff6={""} className={classes("card")}>
          <h3
            data-r5cbf9ff6={""}
            className={classes(
              "font-semibold mb-3 text-gray-900 dark:text-white",
            )}
          >
            {" Relationships "}
          </h3>
          <div data-r5cbf9ff6={""} className={classes("space-y-3 text-sm")}>
            <div data-r5cbf9ff6={""}>
              <div
                data-r5cbf9ff6={""}
                className={classes(
                  "text-xs text-gray-600 dark:text-gray-400 mb-1",
                )}
              >
                {"Author:"}
              </div>
              <RouterLink
                data-r5cbf9ff6={""}
                to={_ctx.namespaceLink}
                className={classes(
                  "flex items-center gap-2 p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors",
                )}
              >
                <div
                  data-r5cbf9ff6={""}
                  className={classes(
                    "i-carbon-user-avatar text-base text-gray-400 dark:text-gray-500 flex-shrink-0",
                  )}
                ></div>
                <span
                  data-r5cbf9ff6={""}
                  className={classes(
                    "text-blue-600 dark:text-blue-400 hover:underline truncate",
                  )}
                >
                  {display(_ctx.namespace)}
                </span>
              </RouterLink>
            </div>
            {_ctx.allBaseModels.length > 0 ? (
              <div data-r5cbf9ff6={""}>
                <div
                  data-r5cbf9ff6={""}
                  className={classes(
                    "text-xs text-gray-600 dark:text-gray-400 mb-1",
                  )}
                >
                  {" Base Model: "}
                </div>
                <div data-r5cbf9ff6={""} className={classes("space-y-1")}>
                  <>
                    {each(
                      _ctx.visibleBaseModels,
                      (model, ___index) => (
                        <RouterLink
                          data-r5cbf9ff6={""}
                          key={model}
                          to={`/models/${model}`}
                          className={classes(
                            "flex items-center gap-2 p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors group",
                          )}
                        >
                          <div
                            data-r5cbf9ff6={""}
                            className={classes(
                              "i-carbon-model text-base text-blue-500 dark:text-blue-400 flex-shrink-0",
                            )}
                          ></div>
                          <span
                            data-r5cbf9ff6={""}
                            className={classes(
                              "text-xs text-blue-600 dark:text-blue-400 group-hover:underline truncate",
                            )}
                          >
                            {display(model)}
                          </span>
                        </RouterLink>
                      ),
                      undefined,
                    )}
                  </>
                  {_ctx.hasMoreBaseModels ? (
                    <button
                      data-r5cbf9ff6={""}
                      onClick={(_$event) => {
                        _ctx.baseModelsExpanded = !_ctx.baseModelsExpanded;
                      }}
                      className={classes(
                        "w-full py-1 text-xs text-gray-600 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors flex items-center justify-center gap-1",
                      )}
                    >
                      {!_ctx.baseModelsExpanded ? (
                        <span data-r5cbf9ff6={""}>
                          {"Show "}
                          {display(_ctx.remainingBaseModels)}
                          {" more"}
                        </span>
                      ) : (
                        <span data-r5cbf9ff6={""}>{"Show less"}</span>
                      )}
                      <div
                        data-r5cbf9ff6={""}
                        className={classes("text-xs")}
                      ></div>
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
            {_ctx.allDatasets.length > 0 ? (
              <div data-r5cbf9ff6={""}>
                <div
                  data-r5cbf9ff6={""}
                  className={classes(
                    "text-xs text-gray-600 dark:text-gray-400 mb-1",
                  )}
                >
                  {" Datasets: "}
                </div>
                <div data-r5cbf9ff6={""} className={classes("space-y-1")}>
                  <>
                    {each(
                      _ctx.visibleDatasets,
                      (dataset, ___index) => (
                        <RouterLink
                          data-r5cbf9ff6={""}
                          key={dataset}
                          to={`/datasets/${dataset}`}
                          className={classes(
                            "flex items-center gap-2 p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors group",
                          )}
                        >
                          <div
                            data-r5cbf9ff6={""}
                            className={classes(
                              "i-carbon-data-set text-base text-green-500 dark:text-green-400 flex-shrink-0",
                            )}
                          ></div>
                          <span
                            data-r5cbf9ff6={""}
                            className={classes(
                              "text-xs text-blue-600 dark:text-blue-400 group-hover:underline truncate",
                            )}
                          >
                            {display(dataset)}
                          </span>
                        </RouterLink>
                      ),
                      undefined,
                    )}
                  </>
                  {_ctx.hasMoreDatasets ? (
                    <button
                      data-r5cbf9ff6={""}
                      onClick={(_$event) => {
                        _ctx.datasetsExpanded = !_ctx.datasetsExpanded;
                      }}
                      className={classes(
                        "w-full py-1 text-xs text-gray-600 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors flex items-center justify-center gap-1",
                      )}
                    >
                      {!_ctx.datasetsExpanded ? (
                        <span data-r5cbf9ff6={""}>
                          {"Show "}
                          {display(_ctx.remainingDatasets)}
                          {" more"}
                        </span>
                      ) : (
                        <span data-r5cbf9ff6={""}>{"Show less"}</span>
                      )}
                      <div
                        data-r5cbf9ff6={""}
                        className={classes("text-xs")}
                      ></div>
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
});

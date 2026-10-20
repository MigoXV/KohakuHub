import {
  view,
  bindings,
  derived,
  withDefaults,
  classes,
  display,
  each,
} from "@shared/state";
export default view(function Page_MetricsCard({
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
    results: {
      type: Array,
      required: true,
    },
  });
  const formattedResults = derived(() => {
    if (!props.results || !Array.isArray(props.results)) return [];
    return props.results.map((result) => ({
      task: result.task || result.task_type || "Unknown Task",
      dataset: result.dataset || "Unknown Dataset",
      metrics: result.metrics || {},
    }));
  });
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get formattedResults() {
        return formattedResults;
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
      <div data-r41bd32fe={""} className={classes("card")}>
        <h3
          data-r41bd32fe={""}
          className={classes(
            "font-semibold mb-3 text-gray-900 dark:text-white",
          )}
        >
          {"Evaluation"}
        </h3>
        <div data-r41bd32fe={""} className={classes("space-y-4")}>
          <>
            {each(
              _ctx.formattedResults,
              (result, idx) => (
                <div
                  data-r41bd32fe={""}
                  key={idx}
                  className={classes(
                    "border-b border-gray-200 dark:border-gray-700 last:border-0 pb-3 last:pb-0",
                  )}
                >
                  <div
                    data-r41bd32fe={""}
                    className={classes(
                      "text-xs text-gray-600 dark:text-gray-400 mb-2",
                    )}
                  >
                    {display(result.task)}

                    {result.dataset !== "Unknown Dataset" ? (
                      <span data-r41bd32fe={""}>
                        {" on "}
                        {display(result.dataset)}
                      </span>
                    ) : null}
                  </div>
                  <div data-r41bd32fe={""} className={classes("space-y-1")}>
                    <>
                      {each(
                        result.metrics,
                        (value, metric) => (
                          <div
                            data-r41bd32fe={""}
                            key={metric}
                            className={classes(
                              "flex justify-between items-center text-sm",
                            )}
                          >
                            <span
                              data-r41bd32fe={""}
                              className={classes(
                                "text-gray-700 dark:text-gray-300",
                              )}
                            >
                              {display(metric)}
                              {":"}
                            </span>
                            <span
                              data-r41bd32fe={""}
                              className={classes(
                                "font-semibold text-gray-900 dark:text-white",
                              )}
                            >
                              {display(
                                typeof value === "number"
                                  ? value.toFixed(4)
                                  : value,
                              )}
                            </span>
                          </div>
                        ),
                        undefined,
                      )}
                    </>
                  </div>
                </div>
              ),
              undefined,
            )}
          </>
        </div>
      </div>
    </>
  );
});

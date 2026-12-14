import { Button } from "@eacsu/mina-ui";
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
export default view(function Page_ReferencedDatasetsCard({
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
    datasets: {
      type: Array,
      required: true,
    },
  });
  const expanded = cell(false);
  const INITIAL_SHOW = 3;
  const datasetList = derived(() => {
    return props.datasets || [];
  });
  const visibleDatasets = derived(() => {
    if (expanded.value || datasetList.value.length <= INITIAL_SHOW) {
      return datasetList.value;
    }
    return datasetList.value.slice(0, INITIAL_SHOW);
  });
  const hasMore = derived(() => {
    return datasetList.value.length > INITIAL_SHOW;
  });
  const remainingCount = derived(() => {
    return datasetList.value.length - INITIAL_SHOW;
  });
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get expanded() {
        return expanded;
      },
      get INITIAL_SHOW() {
        return INITIAL_SHOW;
      },
      get datasetList() {
        return datasetList;
      },
      get visibleDatasets() {
        return visibleDatasets;
      },
      get hasMore() {
        return hasMore;
      },
      get remainingCount() {
        return remainingCount;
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
      <div data-rc49fb6f9={""} className={classes("card")}>
        <h3
          data-rc49fb6f9={""}
          className={classes("font-semibold mb-3 text-ink dark:text-white")}
        >
          {" Referenced Datasets "}
        </h3>
        <div
          data-rc49fb6f9={""}
          className={classes("text-xs text-muted dark:text-muted mb-2")}
        >
          {" Datasets used or referenced: "}
        </div>
        <div data-rc49fb6f9={""} className={classes("space-y-1")}>
          <>
            {each(
              _ctx.visibleDatasets,
              (dataset, ___index) => (
                <RouterLink
                  data-rc49fb6f9={""}
                  key={dataset}
                  to={`/datasets/${dataset}`}
                  className={classes(
                    "flex items-center gap-2 p-2 hover:bg-subtle dark:hover:bg-page rounded transition-colors group",
                  )}
                >
                  <div
                    data-rc49fb6f9={""}
                    className={classes(
                      "i-carbon-data-set text-base text-accent dark:text-accent flex-shrink-0",
                    )}
                  ></div>
                  <span
                    data-rc49fb6f9={""}
                    className={classes(
                      "text-sm text-accent dark:text-accent group-hover:underline truncate",
                    )}
                  >
                    {display(dataset)}
                  </span>
                  <div
                    data-rc49fb6f9={""}
                    className={classes(
                      "i-carbon-arrow-right text-xs opacity-0 group-hover:opacity-100 transition-opacity ml-auto flex-shrink-0",
                    )}
                  ></div>
                </RouterLink>
              ),
              undefined,
            )}
          </>
        </div>
        {_ctx.hasMore ? (
          <Button
            variant="ghost"
            data-rc49fb6f9={""}
            onClick={(_$event) => {
              _ctx.expanded = !_ctx.expanded;
            }}
            className={classes(
              "w-full mt-2 py-1.5 text-xs text-muted dark:text-muted hover:text-accent dark:hover:text-accent hover:bg-subtle dark:hover:bg-page rounded transition-colors flex items-center justify-center gap-1",
            )}
          >
            {!_ctx.expanded ? (
              <span data-rc49fb6f9={""}>
                {"Show "}
                {display(_ctx.remainingCount)}
                {" more"}
              </span>
            ) : (
              <span data-rc49fb6f9={""}>{"Show less"}</span>
            )}
            <div data-rc49fb6f9={""} className={classes("text-xs")}></div>
          </Button>
        ) : null}
      </div>
    </>
  );
});

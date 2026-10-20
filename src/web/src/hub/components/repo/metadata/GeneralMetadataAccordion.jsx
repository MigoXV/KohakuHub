import {
  view,
  bindings,
  derived,
  withDefaults,
  classes,
  display,
  each,
} from "@shared/state";
import * as UI from "@shared/ui";
const { ElCollapse, ElCollapseItem, ElTag } = UI;
import { formatMetadataKey } from "@/utils/metadata-helpers";
import "./GeneralMetadataAccordion.css";
export default view(function Page_GeneralMetadataAccordion({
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
  const metadataCount = derived(() => {
    return Object.keys(props.metadata).length;
  });
  const sortedMetadata = derived(() => {
    return Object.entries(props.metadata).sort(([a], [b]) =>
      a.localeCompare(b),
    );
  });
  function formatValue(value) {
    if (typeof value === "string") {
      return value;
    }
    if (typeof value === "number" || typeof value === "boolean") {
      return String(value);
    }
    if (Array.isArray(value)) {
      return value.join(", ");
    }
    if (typeof value === "object" && value !== null) {
      return JSON.stringify(value, null, 2);
    }
    return String(value);
  }
  function isComplexValue(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get metadataCount() {
        return metadataCount;
      },
      get sortedMetadata() {
        return sortedMetadata;
      },
      get formatValue() {
        return formatValue;
      },
      get isComplexValue() {
        return isComplexValue;
      },
      get formatMetadataKey() {
        return formatMetadataKey;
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
      <div data-rd1f03e36={""} className={classes("card")}>
        <ElCollapse data-rd1f03e36={""}>
          <ElCollapseItem
            data-rd1f03e36={""}
            slots={{
              title: (__slot) => (
                <>
                  <div
                    data-rd1f03e36={""}
                    className={classes(
                      "flex items-center gap-2 text-gray-900 dark:text-white",
                    )}
                  >
                    <div
                      data-rd1f03e36={""}
                      className={classes("i-carbon-information text-base")}
                    ></div>
                    <span
                      data-rd1f03e36={""}
                      className={classes("font-semibold")}
                    >
                      {"Additional Metadata"}
                    </span>
                    <ElTag data-rd1f03e36={""} size={"small"} type={"info"}>
                      {display(_ctx.metadataCount)}
                    </ElTag>
                  </div>
                </>
              ),
            }}
          >
            <div data-rd1f03e36={""} className={classes("space-y-3 text-sm")}>
              <>
                {each(
                  _ctx.sortedMetadata,
                  ([key, value]) => (
                    <div
                      data-rd1f03e36={""}
                      key={key}
                      className={classes("metadata-row")}
                    >
                      <div
                        data-rd1f03e36={""}
                        className={classes(
                          "text-xs text-gray-600 dark:text-gray-400 mb-1",
                        )}
                      >
                        {display(_ctx.formatMetadataKey(key))}
                        {": "}
                      </div>
                      {_ctx.isComplexValue(value) ? (
                        <div data-rd1f03e36={""} className={classes("ml-2")}>
                          <pre
                            data-rd1f03e36={""}
                            className={classes(
                              "bg-gray-100 dark:bg-gray-800 p-2 rounded text-xs overflow-x-auto",
                            )}
                          >
                            <code
                              data-rd1f03e36={""}
                              className={classes(
                                "text-gray-900 dark:text-gray-100",
                              )}
                            >
                              {display(_ctx.formatValue(value))}
                            </code>
                          </pre>
                        </div>
                      ) : (
                        <div
                          data-rd1f03e36={""}
                          className={classes(
                            "ml-2 text-gray-900 dark:text-white",
                          )}
                        >
                          {display(_ctx.formatValue(value))}
                        </div>
                      )}
                    </div>
                  ),
                  undefined,
                )}
              </>
            </div>
          </ElCollapseItem>
        </ElCollapse>
      </div>
    </>
  );
});

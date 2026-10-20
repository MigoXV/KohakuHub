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
import * as UI from "@shared/ui";
const { ElTag } = UI;
import LicenseCard from "./LicenseCard.jsx";
import LanguageCard from "./LanguageCard.jsx";
import FrameworkCard from "./FrameworkCard.jsx";
import MetricsCard from "./MetricsCard.jsx";
import { formatMetadataKey } from "@/utils/metadata-helpers";
export default view(function Page_DetailedMetadataPanel({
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
    repoType: {
      type: String,
      required: true,
    },
  });
  const hasAnyContent = derived(() => {
    return Object.keys(props.metadata).length > 0;
  });

  // All metadata fields except the specialized ones we show as dedicated cards
  const specializedFields = new Set([
    "license",
    "license_name",
    "license_link",
    "language",
    "library_name",
    "pipeline_tag",
    "base_model",
    "datasets",
    "task_categories",
    "size_categories",
    "multilinguality",
    "annotations_creators",
    "source_datasets",
    "eval_results",
  ]);
  const otherFields = derived(() => {
    const others = [];
    for (const [key, value] of Object.entries(props.metadata)) {
      if (!specializedFields.has(key)) {
        others.push({
          key,
          value,
        });
      }
    }
    return others.sort((a, b) => a.key.localeCompare(b.key));
  });
  function formatValue(value) {
    if (typeof value === "string") return value;
    if (typeof value === "number" || typeof value === "boolean")
      return String(value);
    if (Array.isArray(value)) return value;
    if (typeof value === "object" && value !== null) return value;
    return String(value);
  }
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get hasAnyContent() {
        return hasAnyContent;
      },
      get specializedFields() {
        return specializedFields;
      },
      get otherFields() {
        return otherFields;
      },
      get formatValue() {
        return formatValue;
      },
      get LicenseCard() {
        return LicenseCard;
      },
      get LanguageCard() {
        return LanguageCard;
      },
      get FrameworkCard() {
        return FrameworkCard;
      },
      get MetricsCard() {
        return MetricsCard;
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
      {_ctx.hasAnyContent ? (
        <div
          data-r6f3807f2={""}
          className={classes(
            "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4",
          )}
        >
          {_ctx.metadata.license ? (
            <LicenseCard
              data-r6f3807f2={""}
              metadata={_ctx.metadata}
            ></LicenseCard>
          ) : null}
          {_ctx.metadata.language ? (
            <LanguageCard
              data-r6f3807f2={""}
              languages={_ctx.metadata.language}
            ></LanguageCard>
          ) : null}
          {_ctx.repoType === "model" &&
          (_ctx.metadata.library_name || _ctx.metadata.pipeline_tag) ? (
            <FrameworkCard
              data-r6f3807f2={""}
              metadata={_ctx.metadata}
            ></FrameworkCard>
          ) : null}
          {_ctx.repoType === "model" && _ctx.metadata.base_model ? (
            <div data-r6f3807f2={""} className={classes("card")}>
              <h3
                data-r6f3807f2={""}
                className={classes(
                  "font-semibold mb-3 text-gray-900 dark:text-white",
                )}
              >
                {" Base Model "}
              </h3>
              <div data-r6f3807f2={""} className={classes("space-y-1")}>
                <>
                  {each(
                    Array.isArray(_ctx.metadata.base_model)
                      ? _ctx.metadata.base_model
                      : [_ctx.metadata.base_model],
                    (model, ___index) => (
                      <RouterLink
                        data-r6f3807f2={""}
                        key={model}
                        to={`/models/${model}`}
                        className={classes(
                          "flex items-center gap-2 p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors group",
                        )}
                      >
                        <div
                          data-r6f3807f2={""}
                          className={classes(
                            "i-carbon-model text-base text-blue-500 dark:text-blue-400 flex-shrink-0",
                          )}
                        ></div>
                        <span
                          data-r6f3807f2={""}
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
          {_ctx.repoType === "model" && _ctx.metadata.datasets ? (
            <div data-r6f3807f2={""} className={classes("card")}>
              <h3
                data-r6f3807f2={""}
                className={classes(
                  "font-semibold mb-3 text-gray-900 dark:text-white",
                )}
              >
                {" Training Datasets "}
              </h3>
              <div data-r6f3807f2={""} className={classes("space-y-1")}>
                <>
                  {each(
                    Array.isArray(_ctx.metadata.datasets)
                      ? _ctx.metadata.datasets
                      : [_ctx.metadata.datasets],
                    (dataset, ___index) => (
                      <RouterLink
                        data-r6f3807f2={""}
                        key={dataset}
                        to={`/datasets/${dataset}`}
                        className={classes(
                          "flex items-center gap-2 p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors group",
                        )}
                      >
                        <div
                          data-r6f3807f2={""}
                          className={classes(
                            "i-carbon-data-set text-base text-green-500 dark:text-green-400 flex-shrink-0",
                          )}
                        ></div>
                        <span
                          data-r6f3807f2={""}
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
          {_ctx.repoType === "dataset" && _ctx.metadata.task_categories ? (
            <div data-r6f3807f2={""} className={classes("card")}>
              <h3
                data-r6f3807f2={""}
                className={classes(
                  "font-semibold mb-3 text-gray-900 dark:text-white",
                )}
              >
                {" Task Categories "}
              </h3>
              <div
                data-r6f3807f2={""}
                className={classes("flex flex-wrap gap-2")}
              >
                <>
                  {each(
                    Array.isArray(_ctx.metadata.task_categories)
                      ? _ctx.metadata.task_categories
                      : [_ctx.metadata.task_categories],
                    (task, ___index) => (
                      <ElTag
                        data-r6f3807f2={""}
                        key={task}
                        size={"small"}
                        type={"success"}
                      >
                        {display(task)}
                      </ElTag>
                    ),
                    undefined,
                  )}
                </>
              </div>
            </div>
          ) : null}
          {_ctx.repoType === "dataset" && _ctx.metadata.size_categories ? (
            <div data-r6f3807f2={""} className={classes("card")}>
              <h3
                data-r6f3807f2={""}
                className={classes(
                  "font-semibold mb-3 text-gray-900 dark:text-white",
                )}
              >
                {"Size"}
              </h3>
              <ElTag data-r6f3807f2={""} size={"large"} type={"info"}>
                {display(
                  Array.isArray(_ctx.metadata.size_categories)
                    ? _ctx.metadata.size_categories[0]
                    : _ctx.metadata.size_categories,
                )}
              </ElTag>
            </div>
          ) : null}
          {_ctx.repoType === "dataset" && _ctx.metadata.multilinguality ? (
            <div data-r6f3807f2={""} className={classes("card")}>
              <h3
                data-r6f3807f2={""}
                className={classes(
                  "font-semibold mb-3 text-gray-900 dark:text-white",
                )}
              >
                {" Multilinguality "}
              </h3>
              <div
                data-r6f3807f2={""}
                className={classes("text-sm text-gray-900 dark:text-white")}
              >
                {display(_ctx.metadata.multilinguality)}
              </div>
            </div>
          ) : null}
          {_ctx.repoType === "dataset" && _ctx.metadata.annotations_creators ? (
            <div data-r6f3807f2={""} className={classes("card")}>
              <h3
                data-r6f3807f2={""}
                className={classes(
                  "font-semibold mb-3 text-gray-900 dark:text-white",
                )}
              >
                {" Annotations "}
              </h3>
              <div
                data-r6f3807f2={""}
                className={classes("flex flex-wrap gap-2")}
              >
                <>
                  {each(
                    Array.isArray(_ctx.metadata.annotations_creators)
                      ? _ctx.metadata.annotations_creators
                      : [_ctx.metadata.annotations_creators],
                    (creator, ___index) => (
                      <ElTag data-r6f3807f2={""} key={creator} size={"small"}>
                        {display(creator)}
                      </ElTag>
                    ),
                    undefined,
                  )}
                </>
              </div>
            </div>
          ) : null}
          {_ctx.repoType === "dataset" && _ctx.metadata.source_datasets ? (
            <div data-r6f3807f2={""} className={classes("card")}>
              <h3
                data-r6f3807f2={""}
                className={classes(
                  "font-semibold mb-3 text-gray-900 dark:text-white",
                )}
              >
                {"Source"}
              </h3>
              <div
                data-r6f3807f2={""}
                className={classes("flex flex-wrap gap-2")}
              >
                <>
                  {each(
                    Array.isArray(_ctx.metadata.source_datasets)
                      ? _ctx.metadata.source_datasets
                      : [_ctx.metadata.source_datasets],
                    (source, ___index) => (
                      <ElTag
                        data-r6f3807f2={""}
                        key={source}
                        size={"small"}
                        type={"warning"}
                      >
                        {display(source)}
                      </ElTag>
                    ),
                    undefined,
                  )}
                </>
              </div>
            </div>
          ) : null}
          {_ctx.repoType === "model" && _ctx.metadata.eval_results ? (
            <MetricsCard
              data-r6f3807f2={""}
              results={_ctx.metadata.eval_results}
            ></MetricsCard>
          ) : null}
          <>
            {each(
              _ctx.otherFields,
              (field, ___index) => (
                <div
                  data-r6f3807f2={""}
                  key={field.key}
                  className={classes("card")}
                >
                  <h3
                    data-r6f3807f2={""}
                    className={classes(
                      "font-semibold mb-3 text-gray-900 dark:text-white",
                    )}
                  >
                    {display(_ctx.formatMetadataKey(field.key))}
                  </h3>
                  <div data-r6f3807f2={""} className={classes("text-sm")}>
                    {typeof field.value === "string" ? (
                      <div
                        data-r6f3807f2={""}
                        className={classes("text-gray-900 dark:text-white")}
                      >
                        {display(field.value)}
                      </div>
                    ) : typeof field.value === "number" ||
                      typeof field.value === "boolean" ? (
                      <div
                        data-r6f3807f2={""}
                        className={classes("text-gray-900 dark:text-white")}
                      >
                        {display(field.value)}
                      </div>
                    ) : Array.isArray(field.value) ? (
                      <div
                        data-r6f3807f2={""}
                        className={classes("flex flex-wrap gap-2")}
                      >
                        <>
                          {each(
                            field.value,
                            (item, idx) => (
                              <ElTag
                                data-r6f3807f2={""}
                                key={idx}
                                size={"small"}
                              >
                                {display(item)}
                              </ElTag>
                            ),
                            undefined,
                          )}
                        </>
                      </div>
                    ) : (
                      <pre
                        data-r6f3807f2={""}
                        className={classes(
                          "bg-gray-100 dark:bg-gray-800 p-2 rounded text-xs overflow-x-auto",
                        )}
                      >
                        <code
                          data-r6f3807f2={""}
                          className={classes(
                            "text-gray-900 dark:text-gray-100",
                          )}
                        >
                          {display(JSON.stringify(field.value, null, 2))}
                        </code>
                      </pre>
                    )}
                  </div>
                </div>
              ),
              undefined,
            )}
          </>
        </div>
      ) : null}
    </>
  );
});

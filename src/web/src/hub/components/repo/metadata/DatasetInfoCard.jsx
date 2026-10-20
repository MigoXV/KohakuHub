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
const { ElTag } = UI;
import {
  getTaskCategoryName,
  formatSizeCategory,
  formatMetadataKey,
} from "@/utils/metadata-helpers";
export default view(function Page_DatasetInfoCard({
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
  const taskCategories = derived(() => {
    if (!props.metadata.task_categories) return [];
    return Array.isArray(props.metadata.task_categories)
      ? props.metadata.task_categories
      : [props.metadata.task_categories];
  });
  const sizeCategory = derived(() => {
    const size = props.metadata.size_categories;
    if (!size) return null;
    const sizeStr = Array.isArray(size) ? size[0] : size;
    return formatSizeCategory(sizeStr);
  });
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get taskCategories() {
        return taskCategories;
      },
      get sizeCategory() {
        return sizeCategory;
      },
      get getTaskCategoryName() {
        return getTaskCategoryName;
      },
      get formatSizeCategory() {
        return formatSizeCategory;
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
      <div data-r227623ea={""} className={classes("card")}>
        <h3
          data-r227623ea={""}
          className={classes(
            "font-semibold mb-3 text-gray-900 dark:text-white",
          )}
        >
          {" Dataset Info "}
        </h3>
        <div data-r227623ea={""} className={classes("space-y-3 text-sm")}>
          {_ctx.taskCategories.length > 0 ? (
            <div data-r227623ea={""}>
              <div
                data-r227623ea={""}
                className={classes(
                  "text-xs text-gray-600 dark:text-gray-400 mb-1",
                )}
              >
                {"Tasks:"}
              </div>
              <div
                data-r227623ea={""}
                className={classes("flex flex-wrap gap-1")}
              >
                <>
                  {each(
                    _ctx.taskCategories,
                    (task, ___index) => (
                      <ElTag
                        data-r227623ea={""}
                        key={task}
                        size={"small"}
                        type={"success"}
                      >
                        {display(_ctx.getTaskCategoryName(task))}
                      </ElTag>
                    ),
                    undefined,
                  )}
                </>
              </div>
            </div>
          ) : null}
          {_ctx.sizeCategory ? (
            <div data-r227623ea={""}>
              <div
                data-r227623ea={""}
                className={classes(
                  "text-xs text-gray-600 dark:text-gray-400 mb-1",
                )}
              >
                {"Size:"}
              </div>
              <ElTag data-r227623ea={""} size={"small"} type={"info"}>
                {display(_ctx.sizeCategory)}
              </ElTag>
            </div>
          ) : null}
          {_ctx.metadata.multilinguality ? (
            <div data-r227623ea={""}>
              <div
                data-r227623ea={""}
                className={classes(
                  "text-xs text-gray-600 dark:text-gray-400 mb-1",
                )}
              >
                {"Type:"}
              </div>
              <span
                data-r227623ea={""}
                className={classes("text-gray-900 dark:text-white")}
              >
                {display(_ctx.formatMetadataKey(_ctx.metadata.multilinguality))}
              </span>
            </div>
          ) : null}
          {_ctx.metadata.annotations_creators ? (
            <div data-r227623ea={""}>
              <div
                data-r227623ea={""}
                className={classes(
                  "text-xs text-gray-600 dark:text-gray-400 mb-1",
                )}
              >
                {" Annotations: "}
              </div>
              <div
                data-r227623ea={""}
                className={classes("flex flex-wrap gap-1")}
              >
                <>
                  {each(
                    Array.isArray(_ctx.metadata.annotations_creators)
                      ? _ctx.metadata.annotations_creators
                      : [_ctx.metadata.annotations_creators],
                    (creator, ___index) => (
                      <ElTag data-r227623ea={""} key={creator} size={"small"}>
                        {display(_ctx.formatMetadataKey(creator))}
                      </ElTag>
                    ),
                    undefined,
                  )}
                </>
              </div>
            </div>
          ) : null}
          {_ctx.metadata.source_datasets ? (
            <div data-r227623ea={""}>
              <div
                data-r227623ea={""}
                className={classes(
                  "text-xs text-gray-600 dark:text-gray-400 mb-1",
                )}
              >
                {"Source:"}
              </div>
              <div
                data-r227623ea={""}
                className={classes("flex flex-wrap gap-1")}
              >
                <>
                  {each(
                    Array.isArray(_ctx.metadata.source_datasets)
                      ? _ctx.metadata.source_datasets
                      : [_ctx.metadata.source_datasets],
                    (source, ___index) => (
                      <ElTag
                        data-r227623ea={""}
                        key={source}
                        size={"small"}
                        type={"warning"}
                      >
                        {display(_ctx.formatMetadataKey(source))}
                      </ElTag>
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

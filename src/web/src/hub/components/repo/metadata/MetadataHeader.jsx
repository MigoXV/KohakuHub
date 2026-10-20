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
  getLicenseName,
  getPipelineTagName,
  getLanguageName,
} from "@/utils/metadata-helpers";
import "./MetadataHeader.css";
export default view(function Page_MetadataHeader({
  props: __props,
  lifecycle: ___life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: __emit,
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
  const emit = __emit;
  const licenseName = derived(() => {
    return props.metadata.license
      ? getLicenseName(props.metadata.license)
      : null;
  });
  const languages = derived(() => {
    if (!props.metadata.language) return [];
    const langs = Array.isArray(props.metadata.language)
      ? props.metadata.language
      : [props.metadata.language];
    return langs.slice(0, 3); // Show max 3 languages in header
  });
  const moreLanguages = derived(() => {
    if (!props.metadata.language) return 0;
    const langs = Array.isArray(props.metadata.language)
      ? props.metadata.language
      : [props.metadata.language];
    return Math.max(0, langs.length - 3);
  });
  const pipelineTag = derived(() => {
    return props.metadata.pipeline_tag
      ? getPipelineTagName(props.metadata.pipeline_tag)
      : null;
  });
  const taskCategories = derived(() => {
    if (!props.metadata.task_categories) return [];
    const tasks = Array.isArray(props.metadata.task_categories)
      ? props.metadata.task_categories
      : [props.metadata.task_categories];
    return tasks.slice(0, 2); // Show max 2 tasks
  });
  const moreTasks = derived(() => {
    if (!props.metadata.task_categories) return 0;
    const tasks = Array.isArray(props.metadata.task_categories)
      ? props.metadata.task_categories
      : [props.metadata.task_categories];
    return Math.max(0, tasks.length - 2);
  });
  const sizeCategory = derived(() => {
    if (!props.metadata.size_categories) return null;
    const size = Array.isArray(props.metadata.size_categories)
      ? props.metadata.size_categories[0]
      : props.metadata.size_categories;
    return size;
  });
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get emit() {
        return emit;
      },
      get licenseName() {
        return licenseName;
      },
      get languages() {
        return languages;
      },
      get moreLanguages() {
        return moreLanguages;
      },
      get pipelineTag() {
        return pipelineTag;
      },
      get taskCategories() {
        return taskCategories;
      },
      get moreTasks() {
        return moreTasks;
      },
      get sizeCategory() {
        return sizeCategory;
      },
      get getLicenseName() {
        return getLicenseName;
      },
      get getPipelineTagName() {
        return getPipelineTagName;
      },
      get getLanguageName() {
        return getLanguageName;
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
      <div
        data-rca03fa7f={""}
        className={classes(
          "metadata-header bg-gray-50 dark:bg-gray-800/50 rounded-lg p-4 mb-4",
        )}
      >
        <div
          data-rca03fa7f={""}
          className={classes("flex flex-wrap items-center gap-2")}
        >
          {_ctx.licenseName ? (
            <ElTag data-rca03fa7f={""} type={"info"} size={"small"}>
              <div
                data-rca03fa7f={""}
                className={classes("i-carbon-document inline-block mr-1")}
              ></div>

              {display(_ctx.licenseName)}
            </ElTag>
          ) : null}
          <>
            {each(
              _ctx.languages,
              (lang, ___index) => (
                <ElTag
                  data-rca03fa7f={""}
                  key={lang}
                  type={"primary"}
                  size={"small"}
                  effect={"plain"}
                >
                  <div
                    data-rca03fa7f={""}
                    className={classes("i-carbon-language inline-block mr-1")}
                  ></div>

                  {display(_ctx.getLanguageName(lang))}
                </ElTag>
              ),
              undefined,
            )}
          </>
          {_ctx.moreLanguages > 0 ? (
            <ElTag
              data-rca03fa7f={""}
              size={"small"}
              effect={"plain"}
              className={classes(
                "cursor-pointer hover:bg-blue-100 dark:hover:bg-blue-900/30",
              )}
              onClick={(_$event) => {
                _ctx.emit("navigate-to-metadata");
              }}
            >
              {" +"}
              {display(_ctx.moreLanguages)}
              {" more "}
            </ElTag>
          ) : null}
          {_ctx.repoType === "model" && _ctx.metadata.library_name ? (
            <ElTag data-rca03fa7f={""} type={"success"} size={"small"}>
              <div
                data-rca03fa7f={""}
                className={classes("i-carbon-cube inline-block mr-1")}
              ></div>

              {display(_ctx.metadata.library_name)}
            </ElTag>
          ) : null}
          {_ctx.repoType === "model" && _ctx.pipelineTag ? (
            <ElTag data-rca03fa7f={""} type={"warning"} size={"small"}>
              <div
                data-rca03fa7f={""}
                className={classes("i-carbon-task inline-block mr-1")}
              ></div>

              {display(_ctx.pipelineTag)}
            </ElTag>
          ) : null}
          {_ctx.repoType === "dataset" && _ctx.sizeCategory ? (
            <ElTag data-rca03fa7f={""} type={"danger"} size={"small"}>
              <div
                data-rca03fa7f={""}
                className={classes("i-carbon-data-volume inline-block mr-1")}
              ></div>

              {display(_ctx.sizeCategory)}
            </ElTag>
          ) : null}
          {_ctx.repoType === "dataset" ? (
            <>
              {each(
                _ctx.taskCategories,
                (task, ___index) => (
                  <ElTag
                    data-rca03fa7f={""}
                    key={task}
                    type={"success"}
                    size={"small"}
                  >
                    <div
                      data-rca03fa7f={""}
                      className={classes(
                        "i-carbon-checkbox-checked inline-block mr-1",
                      )}
                    ></div>

                    {display(task)}
                  </ElTag>
                ),
                undefined,
              )}
            </>
          ) : null}
          {_ctx.moreTasks > 0 ? (
            <ElTag
              data-rca03fa7f={""}
              size={"small"}
              effect={"plain"}
              className={classes(
                "cursor-pointer hover:bg-blue-100 dark:hover:bg-blue-900/30",
              )}
              onClick={(_$event) => {
                _ctx.emit("navigate-to-metadata");
              }}
            >
              {" +"}
              {display(_ctx.moreTasks)}
              {" more "}
            </ElTag>
          ) : null}
        </div>
      </div>
    </>
  );
});

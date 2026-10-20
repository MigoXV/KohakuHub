import {
  view,
  bindings,
  withDefaults,
  classes,
  display,
  each,
} from "@shared/state";
import * as UI from "@shared/ui";
const { ElTag } = UI;
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
export default view(function Page_RepoList({
  props: __props,
  lifecycle: ___life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  dayjs.extend(relativeTime);

  /**
   * @typedef {Object} Props
   * @property {Array} repos - Repository list
   * @property {'model'|'dataset'|'space'} type - Repository type
   */
  const props = withDefaults(__props, {
    repos: {
      type: Array,
      default: () => [],
    },
    type: {
      type: String,
      default: "model",
      validator: (v) => ["model", "dataset", "space"].includes(v),
    },
  });
  const router = $router;
  function getIconClass(type) {
    const icons = {
      model: "i-carbon-model text-blue-500",
      dataset: "i-carbon-data-table text-green-500",
      space: "i-carbon-application text-purple-500",
    };
    return icons[type] || icons.model;
  }
  function formatDate(date) {
    return dayjs(date).fromNow();
  }
  function goToRepo(repo) {
    const [namespace, name] = repo.id.split("/");
    router.push(`/${props.type}s/${namespace}/${name}`);
  }
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get router() {
        return router;
      },
      get getIconClass() {
        return getIconClass;
      },
      get formatDate() {
        return formatDate;
      },
      get goToRepo() {
        return goToRepo;
      },
      get dayjs() {
        return dayjs;
      },
      get relativeTime() {
        return relativeTime;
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
      <div data-r993b5e51={""} className={classes("space-y-4")}>
        <>
          {each(
            _ctx.repos,
            (repo, ___index) => (
              <div
                data-r993b5e51={""}
                key={repo.id}
                className={classes(
                  "card hover:shadow-md transition-shadow cursor-pointer",
                )}
                onClick={(_$event) => {
                  _ctx.goToRepo(repo);
                }}
              >
                <div
                  data-r993b5e51={""}
                  className={classes(
                    "flex flex-col sm:flex-row items-start justify-between gap-3",
                  )}
                >
                  <div data-r993b5e51={""} className={classes("flex-1 w-full")}>
                    <div
                      data-r993b5e51={""}
                      className={classes(
                        "flex items-center gap-2 mb-2 flex-wrap",
                      )}
                    >
                      <div
                        data-r993b5e51={""}
                        className={classes(_ctx.getIconClass(_ctx.type))}
                      ></div>
                      <h3
                        data-r993b5e51={""}
                        className={classes(
                          "text-base sm:text-lg font-semibold text-blue-600 dark:text-blue-400 hover:underline break-all",
                        )}
                      >
                        {display(repo.id)}
                      </h3>
                      {repo.private ? (
                        <ElTag
                          data-r993b5e51={""}
                          size={"small"}
                          type={"warning"}
                        >
                          {" Private "}
                        </ElTag>
                      ) : null}
                    </div>
                    <div
                      data-r993b5e51={""}
                      className={classes(
                        "text-xs sm:text-sm text-gray-600 dark:text-gray-400 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4",
                      )}
                    >
                      <span data-r993b5e51={""}>
                        {"by "}
                        {display(repo.author)}
                      </span>
                      {repo.lastModified ? (
                        <span data-r993b5e51={""}>
                          {" Updated "}
                          {display(_ctx.formatDate(repo.lastModified))}
                        </span>
                      ) : null}
                    </div>
                    {repo.tags && repo.tags.length ? (
                      <div
                        data-r993b5e51={""}
                        className={classes("mt-2 flex gap-2 flex-wrap")}
                      >
                        <>
                          {each(
                            repo.tags.slice(0, 3),
                            (tag, ___index) => (
                              <ElTag
                                data-r993b5e51={""}
                                key={tag}
                                size={"small"}
                                effect={"plain"}
                              >
                                {display(tag)}
                              </ElTag>
                            ),
                            undefined,
                          )}
                        </>
                      </div>
                    ) : null}
                  </div>
                  <div
                    data-r993b5e51={""}
                    className={classes(
                      "flex items-center gap-4 text-xs sm:text-sm text-gray-500 dark:text-gray-400 w-full sm:w-auto justify-end",
                    )}
                  >
                    <div
                      data-r993b5e51={""}
                      className={classes("flex items-center gap-1")}
                    >
                      <div
                        data-r993b5e51={""}
                        className={classes("i-carbon-download")}
                      ></div>

                      {display(repo.downloads || 0)}
                    </div>
                    <div
                      data-r993b5e51={""}
                      className={classes("flex items-center gap-1")}
                    >
                      <div
                        data-r993b5e51={""}
                        className={classes("i-carbon-favorite")}
                      ></div>

                      {display(repo.likes || 0)}
                    </div>
                  </div>
                </div>
              </div>
            ),
            undefined,
          )}
        </>
        {!_ctx.repos || _ctx.repos.length === 0 ? (
          <div
            data-r993b5e51={""}
            className={classes(
              "text-center py-12 text-gray-500 dark:text-gray-400",
            )}
          >
            {" No repositories found "}
          </div>
        ) : null}
      </div>
    </>
  );
});

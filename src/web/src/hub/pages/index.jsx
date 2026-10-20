import {
  view,
  bindings,
  cell,
  storeFields,
  classes,
  display,
  each,
} from "@shared/state";
import * as UI from "@shared/ui";
const { ElButton, ElTag } = UI;
import { repoAPI } from "@/utils/api";
import { useAuthStore } from "@/stores/auth";
import { ElMessage } from "@shared/ui";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
export default view(function Page_index({
  props: __props,
  lifecycle: __life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  dayjs.extend(relativeTime);
  const router = $router;
  const route = $route;
  const authStore = useAuthStore();
  const { isAuthenticated } = storeFields(authStore);
  const stats = cell({
    models: 0,
    datasets: 0,
    spaces: 0,
  });
  const recentModels = cell([]);
  const recentDatasets = cell([]);
  const recentSpaces = cell([]);
  function formatDate(date) {
    return dayjs(date).fromNow();
  }
  function goToRepo(type, repo) {
    const [namespace, name] = repo.id.split("/");
    router.push(`/${type}s/${namespace}/${name}`);
  }
  async function loadStats() {
    try {
      const [models, datasets, spaces] = await Promise.all([
        repoAPI.listRepos("model", {
          limit: 100,
          sort: "trending",
          fallback: false,
        }),
        repoAPI.listRepos("dataset", {
          limit: 100,
          sort: "trending",
          fallback: false,
        }),
        repoAPI.listRepos("space", {
          limit: 100,
          sort: "trending",
          fallback: false,
        }),
      ]);
      stats.value = {
        models: models.data.length,
        datasets: datasets.data.length,
        spaces: spaces.data.length,
      };

      // Get top 3 trending repos for each type (already sorted by backend)
      recentModels.value = models.data.slice(0, 3);
      recentDatasets.value = datasets.data.slice(0, 3);
      recentSpaces.value = spaces.data.slice(0, 3);
    } catch (err) {
      console.error("Failed to load stats:", err);
    }
  }
  __life.onMount(() => {
    // Check for verification error messages in query params
    if (route.query.error) {
      const errorType = route.query.error;
      const message = route.query.message || "An error occurred";
      if (errorType === "invalid_token") {
        ElMessage.error(decodeURIComponent(message));
        // Clean up URL
        router.replace("/");
      } else if (errorType === "user_not_found") {
        ElMessage.error("User account not found");
        router.replace("/");
      }
    }
    loadStats();
  });
  const _ctx = bindings(
    {
      get router() {
        return router;
      },
      get route() {
        return route;
      },
      get authStore() {
        return authStore;
      },
      get isAuthenticated() {
        return isAuthenticated;
      },
      get stats() {
        return stats;
      },
      get recentModels() {
        return recentModels;
      },
      get recentDatasets() {
        return recentDatasets;
      },
      get recentSpaces() {
        return recentSpaces;
      },
      get formatDate() {
        return formatDate;
      },
      get goToRepo() {
        return goToRepo;
      },
      get loadStats() {
        return loadStats;
      },
      get repoAPI() {
        return repoAPI;
      },
      get useAuthStore() {
        return useAuthStore;
      },
      get ElMessage() {
        return ElMessage;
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
      <div data-r42ccdf44={""}>
        <div
          data-r42ccdf44={""}
          className={classes(
            "bg-gradient-to-r from-blue-500 to-purple-600 text-white",
          )}
        >
          <div
            data-r42ccdf44={""}
            className={classes("container-main py-8 md:py-16 text-center")}
          >
            <h1
              data-r42ccdf44={""}
              className={classes(
                "text-3xl md:text-4xl lg:text-5xl font-bold mb-4",
              )}
            >
              {" Welcome to KohakuHub "}
            </h1>
            <p
              data-r42ccdf44={""}
              className={classes(
                "text-base md:text-lg lg:text-xl mb-6 md:mb-8 px-4",
              )}
            >
              {
                " Self-hosted HuggingFace Hub alternative for your AI models and datasets "
              }
            </p>
            <div
              data-r42ccdf44={""}
              className={classes(
                "flex flex-col sm:flex-row gap-2 justify-center px-4",
              )}
            >
              <ElButton
                data-r42ccdf44={""}
                size={"large"}
                type={"default"}
                className={classes(
                  "!bg-white !text-gray-900 hover:!bg-gray-100 !font-semibold !shadow-lg",
                )}
                onClick={(_$event) => {
                  _ctx.$router.push("/get-started");
                }}
              >
                {" Get Started "}
              </ElButton>
              <div
                data-r42ccdf44={""}
                className={classes("w-0 h-0 p-0 m-0")}
              ></div>
              <ElButton
                data-r42ccdf44={""}
                size={"large"}
                className={classes(
                  "!bg-transparent !text-white !border-white !border-2 hover:!bg-white/20 !font-semibold",
                )}
                onClick={(_$event) => {
                  _ctx.$router.push("/self-hosted");
                }}
              >
                {" Host Your Own Hub "}
              </ElButton>
            </div>
          </div>
        </div>
        <div data-r42ccdf44={""} className={classes("container-main py-8")}>
          <h2
            data-r42ccdf44={""}
            className={classes("text-2xl md:text-3xl font-bold mb-6 md:mb-8")}
          >
            {"🔥 Trending"}
          </h2>
          <div
            data-r42ccdf44={""}
            className={classes(
              "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6",
            )}
          >
            <div data-r42ccdf44={""}>
              <div
                data-r42ccdf44={""}
                className={classes(
                  "flex items-center justify-between mb-4 pb-3 border-b-2 border-blue-500",
                )}
              >
                <div
                  data-r42ccdf44={""}
                  className={classes("flex items-center gap-2")}
                >
                  <div
                    data-r42ccdf44={""}
                    className={classes("i-carbon-model text-blue-500 text-2xl")}
                  ></div>
                  <h3
                    data-r42ccdf44={""}
                    className={classes("text-xl font-bold")}
                  >
                    {"Models"}
                  </h3>
                </div>
                <ElTag data-r42ccdf44={""} type={"info"} size={"large"}>
                  {display(_ctx.stats.models)}
                </ElTag>
              </div>
              <div data-r42ccdf44={""} className={classes("space-y-3")}>
                <>
                  {each(
                    _ctx.recentModels,
                    (repo, ___index) => (
                      <div
                        data-r42ccdf44={""}
                        key={repo.id}
                        className={classes(
                          "card hover:shadow-md transition-shadow cursor-pointer",
                        )}
                        onClick={(_$event) => {
                          _ctx.goToRepo("model", repo);
                        }}
                      >
                        <div
                          data-r42ccdf44={""}
                          className={classes("flex items-start gap-2 mb-2")}
                        >
                          <div
                            data-r42ccdf44={""}
                            className={classes(
                              "i-carbon-model text-blue-500 flex-shrink-0",
                            )}
                          ></div>
                          <div
                            data-r42ccdf44={""}
                            className={classes("flex-1 min-w-0")}
                          >
                            <h4
                              data-r42ccdf44={""}
                              className={classes(
                                "font-semibold text-sm text-blue-600 hover:underline truncate",
                              )}
                            >
                              {display(repo.id)}
                            </h4>
                            <div
                              data-r42ccdf44={""}
                              className={classes(
                                "text-xs text-gray-600 dark:text-gray-400 mt-1",
                              )}
                            >
                              {display(_ctx.formatDate(repo.lastModified))}
                            </div>
                          </div>
                        </div>
                        <div
                          data-r42ccdf44={""}
                          className={classes(
                            "flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400 mt-2",
                          )}
                        >
                          <div
                            data-r42ccdf44={""}
                            className={classes("flex items-center gap-1")}
                          >
                            <div
                              data-r42ccdf44={""}
                              className={classes("i-carbon-download")}
                            ></div>

                            {display(repo.downloads || 0)}
                          </div>
                          <div
                            data-r42ccdf44={""}
                            className={classes("flex items-center gap-1")}
                          >
                            <div
                              data-r42ccdf44={""}
                              className={classes("i-carbon-favorite")}
                            ></div>

                            {display(repo.likes || 0)}
                          </div>
                        </div>
                      </div>
                    ),
                    undefined,
                  )}
                </>
                <ElButton
                  data-r42ccdf44={""}
                  className={classes("w-full !bg-transparent")}
                  onClick={(_$event) => {
                    _ctx.$router.push("/models");
                  }}
                >
                  {" View all models -> "}
                </ElButton>
              </div>
            </div>
            <div data-r42ccdf44={""}>
              <div
                data-r42ccdf44={""}
                className={classes(
                  "flex items-center justify-between mb-4 pb-3 border-b-2 border-green-500",
                )}
              >
                <div
                  data-r42ccdf44={""}
                  className={classes("flex items-center gap-2")}
                >
                  <div
                    data-r42ccdf44={""}
                    className={classes(
                      "i-carbon-data-table text-green-500 text-2xl",
                    )}
                  ></div>
                  <h3
                    data-r42ccdf44={""}
                    className={classes("text-xl font-bold")}
                  >
                    {"Datasets"}
                  </h3>
                </div>
                <ElTag data-r42ccdf44={""} type={"success"} size={"large"}>
                  {display(_ctx.stats.datasets)}
                </ElTag>
              </div>
              <div data-r42ccdf44={""} className={classes("space-y-3")}>
                <>
                  {each(
                    _ctx.recentDatasets,
                    (repo, ___index) => (
                      <div
                        data-r42ccdf44={""}
                        key={repo.id}
                        className={classes(
                          "card hover:shadow-md transition-shadow cursor-pointer",
                        )}
                        onClick={(_$event) => {
                          _ctx.goToRepo("dataset", repo);
                        }}
                      >
                        <div
                          data-r42ccdf44={""}
                          className={classes("flex items-start gap-2 mb-2")}
                        >
                          <div
                            data-r42ccdf44={""}
                            className={classes(
                              "i-carbon-data-table text-green-500 flex-shrink-0",
                            )}
                          ></div>
                          <div
                            data-r42ccdf44={""}
                            className={classes("flex-1 min-w-0")}
                          >
                            <h4
                              data-r42ccdf44={""}
                              className={classes(
                                "font-semibold text-sm text-green-600 hover:underline truncate",
                              )}
                            >
                              {display(repo.id)}
                            </h4>
                            <div
                              data-r42ccdf44={""}
                              className={classes(
                                "text-xs text-gray-600 dark:text-gray-400 mt-1",
                              )}
                            >
                              {display(_ctx.formatDate(repo.lastModified))}
                            </div>
                          </div>
                        </div>
                        <div
                          data-r42ccdf44={""}
                          className={classes(
                            "flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400 mt-2",
                          )}
                        >
                          <div
                            data-r42ccdf44={""}
                            className={classes("flex items-center gap-1")}
                          >
                            <div
                              data-r42ccdf44={""}
                              className={classes("i-carbon-download")}
                            ></div>

                            {display(repo.downloads || 0)}
                          </div>
                          <div
                            data-r42ccdf44={""}
                            className={classes("flex items-center gap-1")}
                          >
                            <div
                              data-r42ccdf44={""}
                              className={classes("i-carbon-favorite")}
                            ></div>

                            {display(repo.likes || 0)}
                          </div>
                        </div>
                      </div>
                    ),
                    undefined,
                  )}
                </>
                <ElButton
                  data-r42ccdf44={""}
                  className={classes("w-full !bg-transparent")}
                  onClick={(_$event) => {
                    _ctx.$router.push("/datasets");
                  }}
                >
                  {" View all datasets -> "}
                </ElButton>
              </div>
            </div>
            <div data-r42ccdf44={""}>
              <div
                data-r42ccdf44={""}
                className={classes(
                  "flex items-center justify-between mb-4 pb-3 border-b-2 border-purple-500",
                )}
              >
                <div
                  data-r42ccdf44={""}
                  className={classes("flex items-center gap-2")}
                >
                  <div
                    data-r42ccdf44={""}
                    className={classes(
                      "i-carbon-application text-purple-500 text-2xl",
                    )}
                  ></div>
                  <h3
                    data-r42ccdf44={""}
                    className={classes("text-xl font-bold")}
                  >
                    {"Spaces"}
                  </h3>
                </div>
                <ElTag data-r42ccdf44={""} type={"warning"} size={"large"}>
                  {display(_ctx.stats.spaces)}
                </ElTag>
              </div>
              <div data-r42ccdf44={""} className={classes("space-y-3")}>
                <>
                  {each(
                    _ctx.recentSpaces,
                    (repo, ___index) => (
                      <div
                        data-r42ccdf44={""}
                        key={repo.id}
                        className={classes(
                          "card hover:shadow-md transition-shadow cursor-pointer",
                        )}
                        onClick={(_$event) => {
                          _ctx.goToRepo("space", repo);
                        }}
                      >
                        <div
                          data-r42ccdf44={""}
                          className={classes("flex items-start gap-2 mb-2")}
                        >
                          <div
                            data-r42ccdf44={""}
                            className={classes(
                              "i-carbon-application text-purple-500 flex-shrink-0",
                            )}
                          ></div>
                          <div
                            data-r42ccdf44={""}
                            className={classes("flex-1 min-w-0")}
                          >
                            <h4
                              data-r42ccdf44={""}
                              className={classes(
                                "font-semibold text-sm text-purple-600 hover:underline truncate",
                              )}
                            >
                              {display(repo.id)}
                            </h4>
                            <div
                              data-r42ccdf44={""}
                              className={classes(
                                "text-xs text-gray-600 dark:text-gray-400 mt-1",
                              )}
                            >
                              {display(_ctx.formatDate(repo.lastModified))}
                            </div>
                          </div>
                        </div>
                        <div
                          data-r42ccdf44={""}
                          className={classes(
                            "flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400 mt-2",
                          )}
                        >
                          <div
                            data-r42ccdf44={""}
                            className={classes("flex items-center gap-1")}
                          >
                            <div
                              data-r42ccdf44={""}
                              className={classes("i-carbon-download")}
                            ></div>

                            {display(repo.downloads || 0)}
                          </div>
                          <div
                            data-r42ccdf44={""}
                            className={classes("flex items-center gap-1")}
                          >
                            <div
                              data-r42ccdf44={""}
                              className={classes("i-carbon-favorite")}
                            ></div>

                            {display(repo.likes || 0)}
                          </div>
                        </div>
                      </div>
                    ),
                    undefined,
                  )}
                </>
                <ElButton
                  data-r42ccdf44={""}
                  className={classes("w-full !bg-transparent")}
                  onClick={(_$event) => {
                    _ctx.$router.push("/spaces");
                  }}
                >
                  {" View all spaces -> "}
                </ElButton>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
});

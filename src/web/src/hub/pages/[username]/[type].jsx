import {
  view,
  bindings,
  cell,
  derived,
  classes,
  styleObject,
  display,
  each,
  withEvent,
} from "@shared/state";
import { RouterLink } from "@shared/router";
import * as UI from "@shared/ui";
const { ElButton, ElTag, ElSelect, ElOption, ElInput } = UI;
import { repoAPI, orgAPI } from "@/utils/api";
import axios from "axios";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
export default view(function Page__type_({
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
  const route = $route;
  const router = $router;
  const username = derived(() => route.params.username);
  const currentType = derived(() => route.params.type); // 'models', 'datasets', or 'spaces'

  const loading = cell(true);
  const userNotFound = cell(false);
  const userInfo = cell(null);
  const repos = cell({
    model: [],
    dataset: [],
    space: [],
  });
  const searchQuery = cell("");
  const sortBy = cell("recent");

  // Map route type to API type
  const repoType = derived(() => {
    if (currentType.value === "models") return "model";
    if (currentType.value === "datasets") return "dataset";
    if (currentType.value === "spaces") return "space";
    return "model";
  });
  const filteredRepos = derived(() => {
    const query = searchQuery.value.toLowerCase();
    const allRepos = repos.value[repoType.value] || [];
    if (!query) return allRepos;
    return allRepos.filter(
      (repo) =>
        repo.id.toLowerCase().includes(query) ||
        repo.author?.toLowerCase().includes(query) ||
        repo.tags?.some((tag) => tag.toLowerCase().includes(query)),
    );
  });
  function getCount(type) {
    return repos.value[type]?.length || 0;
  }
  function formatDate(date) {
    return date ? dayjs(date).fromNow() : "never";
  }
  function goToRepo(type, repo) {
    const [namespace, name] = repo.id.split("/");
    router.push(`/${type}s/${namespace}/${name}`);
  }
  function openExternalRepo(repo) {
    if (!repo._source_url) return;

    // Check if source is HuggingFace
    const isHF =
      repo._source &&
      (repo._source.toLowerCase().includes("huggingface") ||
        repo._source_url.includes("huggingface.co"));
    let url;
    if (isHF) {
      // HuggingFace URLs: models have no prefix, datasets and spaces have prefix
      if (repoType.value === "model") {
        url = `${repo._source_url}/${repo.id}`;
      } else {
        const typeMap = {
          model: "models",
          dataset: "datasets",
          space: "spaces",
        };
        const typePlural = typeMap[repoType.value] || "models";
        url = `${repo._source_url}/${typePlural}/${repo.id}`;
      }
    } else {
      // KohakuHub and other sources: always use type prefix
      const typeMap = {
        model: "models",
        dataset: "datasets",
        space: "spaces",
      };
      const typePlural = typeMap[repoType.value] || "models";
      url = `${repo._source_url}/${typePlural}/${repo.id}`;
    }
    window.open(url, "_blank");
  }
  async function checkIfOrganization() {
    try {
      // Only check local org (no fallback)
      await axios.get(`/org/${username.value}`, {
        params: {
          fallback: false,
        },
      });
      // Found local org - redirect
      router.replace(`/organizations/${username.value}/${currentType.value}`);
      return true;
    } catch {
      // Not a local org - continue as user
      return false;
    }
  }
  async function checkUserExists() {
    try {
      // Check if user exists by calling profile endpoint (WITH fallback to check all sources)
      const { data } = await axios.get(`/api/users/${username.value}/profile`, {
        params: {
          fallback: true,
        },
      });
      userInfo.value = data;
      return true;
    } catch (err) {
      if (err.response?.status === 404) {
        // User doesn't exist in local or any fallback source
        userNotFound.value = true;
        return false;
      }
      // Other errors - continue anyway
      console.error("Failed to check user existence:", err);
      return true;
    }
  }
  async function loadRepos() {
    try {
      const [models, datasets, spaces] = await Promise.all([
        repoAPI.listRepos("model", {
          author: username.value,
          sort: sortBy.value,
          limit: 100000, // Very high limit to get all repos
        }),
        repoAPI.listRepos("dataset", {
          author: username.value,
          sort: sortBy.value,
          limit: 100000,
        }),
        repoAPI.listRepos("space", {
          author: username.value,
          sort: sortBy.value,
          limit: 100000,
        }),
      ]);
      repos.value = {
        model: models.data,
        dataset: datasets.data,
        space: spaces.data,
      };
    } catch (err) {
      console.error("Failed to load repos:", err);
    }
  }

  // Reload when sort changes
  __life.observe(sortBy, () => {
    loadRepos();
  });

  // Reset search when type changes
  __life.observe(currentType, () => {
    searchQuery.value = "";
  });
  __life.onMount(async () => {
    try {
      loading.value = true;

      // Validate type parameter (must be models, datasets, or spaces)
      if (!["models", "datasets", "spaces"].includes(currentType.value)) {
        // Invalid type - redirect to user index page
        router.replace(`/${username.value}`);
        return;
      }

      // Check if this is actually a local organization
      const isOrg = await checkIfOrganization();
      if (isOrg) return; // Already redirected

      // Check if user exists (loads profile with fallback=true)
      const userExists = await checkUserExists();
      if (!userExists) {
        // userNotFound already set to true
        return;
      }

      // User exists - load repos
      await loadRepos();
    } finally {
      loading.value = false;
    }
  });
  const _ctx = bindings(
    {
      get route() {
        return route;
      },
      get router() {
        return router;
      },
      get username() {
        return username;
      },
      get currentType() {
        return currentType;
      },
      get loading() {
        return loading;
      },
      get userNotFound() {
        return userNotFound;
      },
      get userInfo() {
        return userInfo;
      },
      get repos() {
        return repos;
      },
      get searchQuery() {
        return searchQuery;
      },
      get sortBy() {
        return sortBy;
      },
      get repoType() {
        return repoType;
      },
      get filteredRepos() {
        return filteredRepos;
      },
      get getCount() {
        return getCount;
      },
      get formatDate() {
        return formatDate;
      },
      get goToRepo() {
        return goToRepo;
      },
      get openExternalRepo() {
        return openExternalRepo;
      },
      get checkIfOrganization() {
        return checkIfOrganization;
      },
      get checkUserExists() {
        return checkUserExists;
      },
      get loadRepos() {
        return loadRepos;
      },
      get repoAPI() {
        return repoAPI;
      },
      get orgAPI() {
        return orgAPI;
      },
      get axios() {
        return axios;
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
      <div data-r341ec345={""} className={classes("container-main")}>
        {_ctx.loading ? (
          <div data-r341ec345={""} className={classes("text-center py-20")}>
            <div
              data-r341ec345={""}
              className={classes(
                "inline-block animate-spin rounded-full h-16 w-16 border-4 border-gray-300 border-t-blue-600 mb-4",
              )}
            ></div>
            <p
              data-r341ec345={""}
              className={classes("text-xl text-gray-600 dark:text-gray-400")}
            >
              {" Loading repositories... "}
            </p>
          </div>
        ) : _ctx.userNotFound ? (
          <div data-r341ec345={""} className={classes("text-center py-20")}>
            <div
              data-r341ec345={""}
              className={classes(
                "i-carbon-user-avatar-filled text-8xl text-gray-300 dark:text-gray-600 mb-6 inline-block",
              )}
            ></div>
            <h1
              data-r341ec345={""}
              className={classes("text-4xl font-bold mb-4")}
            >
              {"User Not Found"}
            </h1>
            <p
              data-r341ec345={""}
              className={classes(
                "text-xl text-gray-600 dark:text-gray-400 mb-8",
              )}
            >
              {' The user "'}
              <span
                data-r341ec345={""}
                className={classes(
                  "font-mono text-blue-600 dark:text-blue-400",
                )}
              >
                {display(_ctx.username)}
              </span>
              {'" does not exist. '}
            </p>
            <ElButton
              data-r341ec345={""}
              type={"primary"}
              onClick={(_$event) => {
                _ctx.$router.push("/");
              }}
            >
              <div
                data-r341ec345={""}
                className={classes("i-carbon-home mr-2")}
              ></div>
              {" Go to Homepage "}
            </ElButton>
          </div>
        ) : (
          <div
            data-r341ec345={""}
            className={classes("grid grid-cols-[280px_1fr] gap-6")}
          >
            <aside data-r341ec345={""} className={classes("space-y-4")}>
              <div data-r341ec345={""} className={classes("card")}>
                <div
                  data-r341ec345={""}
                  className={classes("flex items-center gap-3 mb-4")}
                >
                  <div
                    data-r341ec345={""}
                    className={classes(
                      "i-carbon-user-avatar text-5xl text-gray-400",
                    )}
                  ></div>
                  <div data-r341ec345={""}>
                    <h2
                      data-r341ec345={""}
                      className={classes("text-xl font-bold")}
                    >
                      {display(_ctx.username)}
                    </h2>
                    <p
                      data-r341ec345={""}
                      className={classes(
                        "text-sm text-gray-600 dark:text-gray-400",
                      )}
                    >
                      {"User"}
                    </p>
                  </div>
                </div>
                <div
                  data-r341ec345={""}
                  className={classes("space-y-2 text-sm")}
                >
                  <div
                    data-r341ec345={""}
                    className={classes(
                      "flex items-center gap-2 text-gray-600 dark:text-gray-400",
                    )}
                  >
                    <div
                      data-r341ec345={""}
                      className={classes("i-carbon-calendar")}
                    ></div>
                    {" Joined "}
                    {display(_ctx.formatDate(_ctx.userInfo?.created_at))}
                  </div>
                </div>
              </div>
              <div data-r341ec345={""} className={classes("card")}>
                <h3
                  data-r341ec345={""}
                  className={classes("font-semibold mb-3")}
                >
                  {"Repositories"}
                </h3>
                <div data-r341ec345={""} className={classes("space-y-1")}>
                  <RouterLink
                    data-r341ec345={""}
                    to={`/${_ctx.username}`}
                    className={classes([
                      "flex items-center justify-between px-3 py-2 rounded cursor-pointer transition-colors block",
                      !_ctx.currentType
                        ? "bg-gray-100 dark:bg-gray-700"
                        : "hover:bg-gray-100 dark:hover:bg-gray-700",
                    ])}
                  >
                    <div
                      data-r341ec345={""}
                      className={classes("flex items-center gap-2 text-sm")}
                    >
                      <div
                        data-r341ec345={""}
                        className={classes(
                          "i-carbon-grid text-gray-500 dark:text-gray-400",
                        )}
                      ></div>
                      <span
                        data-r341ec345={""}
                        className={classes(
                          !_ctx.currentType ? "font-semibold" : "",
                        )}
                      >
                        {"Overview"}
                      </span>
                    </div>
                  </RouterLink>
                  <RouterLink
                    data-r341ec345={""}
                    to={`/${_ctx.username}/models`}
                    className={classes([
                      "flex items-center justify-between px-3 py-2 rounded cursor-pointer transition-colors block",
                      _ctx.currentType === "models"
                        ? "bg-blue-50 dark:bg-blue-900/30"
                        : "hover:bg-gray-100 dark:hover:bg-gray-700",
                    ])}
                  >
                    <div
                      data-r341ec345={""}
                      className={classes("flex items-center gap-2 text-sm")}
                    >
                      <div
                        data-r341ec345={""}
                        className={classes("i-carbon-model text-blue-500")}
                      ></div>
                      <span
                        data-r341ec345={""}
                        className={classes(
                          _ctx.currentType === "models"
                            ? "font-semibold text-blue-600 dark:text-blue-400"
                            : "",
                        )}
                      >
                        {"Models"}
                      </span>
                    </div>
                    <span
                      data-r341ec345={""}
                      className={classes([
                        "text-sm font-semibold",
                        _ctx.currentType === "models"
                          ? "text-blue-600 dark:text-blue-400"
                          : "text-gray-600 dark:text-gray-400",
                      ])}
                    >
                      {display(_ctx.getCount("model"))}
                    </span>
                  </RouterLink>
                  <RouterLink
                    data-r341ec345={""}
                    to={`/${_ctx.username}/datasets`}
                    className={classes([
                      "flex items-center justify-between px-3 py-2 rounded cursor-pointer transition-colors block",
                      _ctx.currentType === "datasets"
                        ? "bg-green-50 dark:bg-green-900/30"
                        : "hover:bg-gray-100 dark:hover:bg-gray-700",
                    ])}
                  >
                    <div
                      data-r341ec345={""}
                      className={classes("flex items-center gap-2 text-sm")}
                    >
                      <div
                        data-r341ec345={""}
                        className={classes(
                          "i-carbon-data-table text-green-500",
                        )}
                      ></div>
                      <span
                        data-r341ec345={""}
                        className={classes(
                          _ctx.currentType === "datasets"
                            ? "font-semibold text-green-600 dark:text-green-400"
                            : "",
                        )}
                      >
                        {"Datasets"}
                      </span>
                    </div>
                    <span
                      data-r341ec345={""}
                      className={classes([
                        "text-sm font-semibold",
                        _ctx.currentType === "datasets"
                          ? "text-green-600 dark:text-green-400"
                          : "text-gray-600 dark:text-gray-400",
                      ])}
                    >
                      {display(_ctx.getCount("dataset"))}
                    </span>
                  </RouterLink>
                  <RouterLink
                    data-r341ec345={""}
                    to={`/${_ctx.username}/spaces`}
                    className={classes([
                      "flex items-center justify-between px-3 py-2 rounded cursor-pointer transition-colors block",
                      _ctx.currentType === "spaces"
                        ? "bg-purple-50 dark:bg-purple-900/30"
                        : "hover:bg-gray-100 dark:hover:bg-gray-700",
                    ])}
                  >
                    <div
                      data-r341ec345={""}
                      className={classes("flex items-center gap-2 text-sm")}
                    >
                      <div
                        data-r341ec345={""}
                        className={classes(
                          "i-carbon-application text-purple-500",
                        )}
                      ></div>
                      <span
                        data-r341ec345={""}
                        className={classes(
                          _ctx.currentType === "spaces"
                            ? "font-semibold text-purple-600 dark:text-purple-400"
                            : "",
                        )}
                      >
                        {"Spaces"}
                      </span>
                    </div>
                    <span
                      data-r341ec345={""}
                      className={classes([
                        "text-sm font-semibold",
                        _ctx.currentType === "spaces"
                          ? "text-purple-600 dark:text-purple-400"
                          : "text-gray-600 dark:text-gray-400",
                      ])}
                    >
                      {display(_ctx.getCount("space"))}
                    </span>
                  </RouterLink>
                </div>
              </div>
            </aside>
            <main data-r341ec345={""}>
              {_ctx.repoType === "model" ? (
                <div data-r341ec345={""}>
                  <div
                    data-r341ec345={""}
                    className={classes(
                      "flex items-center justify-between mb-6",
                    )}
                  >
                    <div
                      data-r341ec345={""}
                      className={classes("flex items-center gap-3")}
                    >
                      <div
                        data-r341ec345={""}
                        className={classes(
                          "i-carbon-model text-blue-500 text-3xl",
                        )}
                      ></div>
                      <h1
                        data-r341ec345={""}
                        className={classes("text-3xl font-bold")}
                      >
                        {"All Models"}
                      </h1>
                      <ElTag data-r341ec345={""} type={"info"} size={"large"}>
                        {display(_ctx.getCount("model"))}
                      </ElTag>
                    </div>
                    <div data-r341ec345={""} className={classes("flex gap-3")}>
                      <ElSelect
                        data-r341ec345={""}
                        modelValue={_ctx.sortBy ?? undefined}
                        onUpdateModelValue={($event) => {
                          _ctx.sortBy = $event;
                        }}
                        placeholder={"Sort by"}
                        style={styleObject("width: 200px")}
                      >
                        <ElOption
                          data-r341ec345={""}
                          label={"Recently Updated"}
                          value={"recent"}
                        ></ElOption>
                        <ElOption
                          data-r341ec345={""}
                          label={"Most Downloads"}
                          value={"downloads"}
                        ></ElOption>
                        <ElOption
                          data-r341ec345={""}
                          label={"Most Likes"}
                          value={"likes"}
                        ></ElOption>
                      </ElSelect>
                      <ElInput
                        data-r341ec345={""}
                        modelValue={_ctx.searchQuery ?? undefined}
                        onUpdateModelValue={($event) => {
                          _ctx.searchQuery = $event;
                        }}
                        placeholder={"Search models..."}
                        style={styleObject("width: 300px")}
                        clearable={true}
                        slots={{
                          prefix: (__slot) => (
                            <>
                              <div
                                data-r341ec345={""}
                                className={classes("i-carbon-search")}
                              ></div>
                            </>
                          ),
                        }}
                      ></ElInput>
                    </div>
                  </div>
                  {_ctx.filteredRepos.length > 0 ? (
                    <div
                      data-r341ec345={""}
                      className={classes("grid grid-cols-2 gap-4")}
                    >
                      <>
                        {each(
                          _ctx.filteredRepos,
                          (repo, ___index) => (
                            <div
                              data-r341ec345={""}
                              key={repo.id}
                              className={classes(
                                "card hover:shadow-md transition-shadow cursor-pointer",
                              )}
                              onClick={(_$event) => {
                                _ctx.goToRepo("model", repo);
                              }}
                            >
                              <div
                                data-r341ec345={""}
                                className={classes(
                                  "flex items-start gap-2 mb-2",
                                )}
                              >
                                <div
                                  data-r341ec345={""}
                                  className={classes(
                                    "i-carbon-model text-blue-500 text-xl flex-shrink-0",
                                  )}
                                ></div>
                                <div
                                  data-r341ec345={""}
                                  className={classes("flex-1 min-w-0")}
                                >
                                  <h3
                                    data-r341ec345={""}
                                    className={classes(
                                      "font-semibold text-blue-600 dark:text-blue-400 hover:underline truncate",
                                    )}
                                  >
                                    {display(repo.id)}
                                  </h3>
                                  <div
                                    data-r341ec345={""}
                                    className={classes(
                                      "text-xs text-gray-600 dark:text-gray-400 mt-1",
                                    )}
                                  >
                                    {" Updated "}
                                    {display(
                                      _ctx.formatDate(repo.lastModified),
                                    )}
                                  </div>
                                </div>
                              </div>
                              {repo.tags && repo.tags.length ? (
                                <div
                                  data-r341ec345={""}
                                  className={classes(
                                    "flex gap-1 mb-2 flex-wrap",
                                  )}
                                >
                                  <>
                                    {each(
                                      repo.tags.slice(0, 2),
                                      (tag, ___index) => (
                                        <ElTag
                                          data-r341ec345={""}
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
                              {repo._source && repo._source !== "local" ? (
                                <div
                                  data-r341ec345={""}
                                  className={classes("mb-2")}
                                >
                                  <ElButton
                                    data-r341ec345={""}
                                    size={"small"}
                                    type={"primary"}
                                    plain={true}
                                    onClick={withEvent(
                                      (_$event) => {
                                        _ctx.openExternalRepo(repo);
                                      },
                                      ["stop"],
                                    )}
                                  >
                                    <div
                                      data-r341ec345={""}
                                      className={classes(
                                        "i-carbon-launch inline-block mr-1",
                                      )}
                                    ></div>
                                    {" View on "}
                                    {display(repo._source)}
                                  </ElButton>
                                </div>
                              ) : null}
                              <div
                                data-r341ec345={""}
                                className={classes(
                                  "flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400",
                                )}
                              >
                                <div
                                  data-r341ec345={""}
                                  className={classes("flex items-center gap-1")}
                                >
                                  <div
                                    data-r341ec345={""}
                                    className={classes("i-carbon-download")}
                                  ></div>

                                  {display(repo.downloads || 0)}
                                </div>
                                <div
                                  data-r341ec345={""}
                                  className={classes("flex items-center gap-1")}
                                >
                                  <div
                                    data-r341ec345={""}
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
                    </div>
                  ) : (
                    <div
                      data-r341ec345={""}
                      className={classes(
                        "text-center py-20 text-gray-500 dark:text-gray-400",
                      )}
                    >
                      <div
                        data-r341ec345={""}
                        className={classes(
                          "i-carbon-search text-6xl mb-4 inline-block",
                        )}
                      ></div>
                      <p data-r341ec345={""}>{"No models found"}</p>
                    </div>
                  )}
                </div>
              ) : null}
              {_ctx.repoType === "dataset" ? (
                <div data-r341ec345={""}>
                  <div
                    data-r341ec345={""}
                    className={classes(
                      "flex items-center justify-between mb-6",
                    )}
                  >
                    <div
                      data-r341ec345={""}
                      className={classes("flex items-center gap-3")}
                    >
                      <div
                        data-r341ec345={""}
                        className={classes(
                          "i-carbon-data-table text-green-500 text-3xl",
                        )}
                      ></div>
                      <h1
                        data-r341ec345={""}
                        className={classes("text-3xl font-bold")}
                      >
                        {"All Datasets"}
                      </h1>
                      <ElTag
                        data-r341ec345={""}
                        type={"success"}
                        size={"large"}
                      >
                        {display(_ctx.getCount("dataset"))}
                      </ElTag>
                    </div>
                    <div data-r341ec345={""} className={classes("flex gap-3")}>
                      <ElSelect
                        data-r341ec345={""}
                        modelValue={_ctx.sortBy ?? undefined}
                        onUpdateModelValue={($event) => {
                          _ctx.sortBy = $event;
                        }}
                        placeholder={"Sort by"}
                        style={styleObject("width: 200px")}
                      >
                        <ElOption
                          data-r341ec345={""}
                          label={"Recently Updated"}
                          value={"recent"}
                        ></ElOption>
                        <ElOption
                          data-r341ec345={""}
                          label={"Most Downloads"}
                          value={"downloads"}
                        ></ElOption>
                        <ElOption
                          data-r341ec345={""}
                          label={"Most Likes"}
                          value={"likes"}
                        ></ElOption>
                      </ElSelect>
                      <ElInput
                        data-r341ec345={""}
                        modelValue={_ctx.searchQuery ?? undefined}
                        onUpdateModelValue={($event) => {
                          _ctx.searchQuery = $event;
                        }}
                        placeholder={"Search datasets..."}
                        style={styleObject("width: 300px")}
                        clearable={true}
                        slots={{
                          prefix: (__slot) => (
                            <>
                              <div
                                data-r341ec345={""}
                                className={classes("i-carbon-search")}
                              ></div>
                            </>
                          ),
                        }}
                      ></ElInput>
                    </div>
                  </div>
                  {_ctx.filteredRepos.length > 0 ? (
                    <div
                      data-r341ec345={""}
                      className={classes("grid grid-cols-2 gap-4")}
                    >
                      <>
                        {each(
                          _ctx.filteredRepos,
                          (repo, ___index) => (
                            <div
                              data-r341ec345={""}
                              key={repo.id}
                              className={classes(
                                "card hover:shadow-md transition-shadow cursor-pointer",
                              )}
                              onClick={(_$event) => {
                                _ctx.goToRepo("dataset", repo);
                              }}
                            >
                              <div
                                data-r341ec345={""}
                                className={classes(
                                  "flex items-start gap-2 mb-2",
                                )}
                              >
                                <div
                                  data-r341ec345={""}
                                  className={classes(
                                    "i-carbon-data-table text-green-500 text-xl flex-shrink-0",
                                  )}
                                ></div>
                                <div
                                  data-r341ec345={""}
                                  className={classes("flex-1 min-w-0")}
                                >
                                  <h3
                                    data-r341ec345={""}
                                    className={classes(
                                      "font-semibold text-green-600 dark:text-green-400 hover:underline truncate",
                                    )}
                                  >
                                    {display(repo.id)}
                                  </h3>
                                  <div
                                    data-r341ec345={""}
                                    className={classes(
                                      "text-xs text-gray-600 mt-1",
                                    )}
                                  >
                                    {" Updated "}
                                    {display(
                                      _ctx.formatDate(repo.lastModified),
                                    )}
                                  </div>
                                </div>
                              </div>
                              {repo.tags && repo.tags.length ? (
                                <div
                                  data-r341ec345={""}
                                  className={classes(
                                    "flex gap-1 mb-2 flex-wrap",
                                  )}
                                >
                                  <>
                                    {each(
                                      repo.tags.slice(0, 2),
                                      (tag, ___index) => (
                                        <ElTag
                                          data-r341ec345={""}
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
                              <div
                                data-r341ec345={""}
                                className={classes(
                                  "flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400",
                                )}
                              >
                                <div
                                  data-r341ec345={""}
                                  className={classes("flex items-center gap-1")}
                                >
                                  <div
                                    data-r341ec345={""}
                                    className={classes("i-carbon-download")}
                                  ></div>

                                  {display(repo.downloads || 0)}
                                </div>
                                <div
                                  data-r341ec345={""}
                                  className={classes("flex items-center gap-1")}
                                >
                                  <div
                                    data-r341ec345={""}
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
                    </div>
                  ) : (
                    <div
                      data-r341ec345={""}
                      className={classes(
                        "text-center py-20 text-gray-500 dark:text-gray-400",
                      )}
                    >
                      <div
                        data-r341ec345={""}
                        className={classes(
                          "i-carbon-search text-6xl mb-4 inline-block",
                        )}
                      ></div>
                      <p data-r341ec345={""}>{"No datasets found"}</p>
                    </div>
                  )}
                </div>
              ) : null}
              {_ctx.repoType === "space" ? (
                <div data-r341ec345={""}>
                  <div
                    data-r341ec345={""}
                    className={classes(
                      "flex items-center justify-between mb-6",
                    )}
                  >
                    <div
                      data-r341ec345={""}
                      className={classes("flex items-center gap-3")}
                    >
                      <div
                        data-r341ec345={""}
                        className={classes(
                          "i-carbon-application text-purple-500 text-3xl",
                        )}
                      ></div>
                      <h1
                        data-r341ec345={""}
                        className={classes("text-3xl font-bold")}
                      >
                        {"All Spaces"}
                      </h1>
                      <ElTag
                        data-r341ec345={""}
                        type={"warning"}
                        size={"large"}
                      >
                        {display(_ctx.getCount("space"))}
                      </ElTag>
                    </div>
                    <div data-r341ec345={""} className={classes("flex gap-3")}>
                      <ElSelect
                        data-r341ec345={""}
                        modelValue={_ctx.sortBy ?? undefined}
                        onUpdateModelValue={($event) => {
                          _ctx.sortBy = $event;
                        }}
                        placeholder={"Sort by"}
                        style={styleObject("width: 200px")}
                      >
                        <ElOption
                          data-r341ec345={""}
                          label={"Recently Updated"}
                          value={"recent"}
                        ></ElOption>
                        <ElOption
                          data-r341ec345={""}
                          label={"Most Downloads"}
                          value={"downloads"}
                        ></ElOption>
                        <ElOption
                          data-r341ec345={""}
                          label={"Most Likes"}
                          value={"likes"}
                        ></ElOption>
                      </ElSelect>
                      <ElInput
                        data-r341ec345={""}
                        modelValue={_ctx.searchQuery ?? undefined}
                        onUpdateModelValue={($event) => {
                          _ctx.searchQuery = $event;
                        }}
                        placeholder={"Search spaces..."}
                        style={styleObject("width: 300px")}
                        clearable={true}
                        slots={{
                          prefix: (__slot) => (
                            <>
                              <div
                                data-r341ec345={""}
                                className={classes("i-carbon-search")}
                              ></div>
                            </>
                          ),
                        }}
                      ></ElInput>
                    </div>
                  </div>
                  {_ctx.filteredRepos.length > 0 ? (
                    <div
                      data-r341ec345={""}
                      className={classes("grid grid-cols-2 gap-4")}
                    >
                      <>
                        {each(
                          _ctx.filteredRepos,
                          (repo, ___index) => (
                            <div
                              data-r341ec345={""}
                              key={repo.id}
                              className={classes(
                                "card hover:shadow-md transition-shadow cursor-pointer",
                              )}
                              onClick={(_$event) => {
                                _ctx.goToRepo("space", repo);
                              }}
                            >
                              <div
                                data-r341ec345={""}
                                className={classes(
                                  "flex items-start gap-2 mb-2",
                                )}
                              >
                                <div
                                  data-r341ec345={""}
                                  className={classes(
                                    "i-carbon-application text-purple-500 text-xl flex-shrink-0",
                                  )}
                                ></div>
                                <div
                                  data-r341ec345={""}
                                  className={classes("flex-1 min-w-0")}
                                >
                                  <h3
                                    data-r341ec345={""}
                                    className={classes(
                                      "font-semibold text-purple-600 dark:text-purple-400 hover:underline truncate",
                                    )}
                                  >
                                    {display(repo.id)}
                                  </h3>
                                  <div
                                    data-r341ec345={""}
                                    className={classes(
                                      "text-xs text-gray-600 mt-1",
                                    )}
                                  >
                                    {" Updated "}
                                    {display(
                                      _ctx.formatDate(repo.lastModified),
                                    )}
                                  </div>
                                </div>
                              </div>
                              {repo.tags && repo.tags.length ? (
                                <div
                                  data-r341ec345={""}
                                  className={classes(
                                    "flex gap-1 mb-2 flex-wrap",
                                  )}
                                >
                                  <>
                                    {each(
                                      repo.tags.slice(0, 2),
                                      (tag, ___index) => (
                                        <ElTag
                                          data-r341ec345={""}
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
                              <div
                                data-r341ec345={""}
                                className={classes(
                                  "flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400",
                                )}
                              >
                                <div
                                  data-r341ec345={""}
                                  className={classes("flex items-center gap-1")}
                                >
                                  <div
                                    data-r341ec345={""}
                                    className={classes("i-carbon-download")}
                                  ></div>

                                  {display(repo.downloads || 0)}
                                </div>
                                <div
                                  data-r341ec345={""}
                                  className={classes("flex items-center gap-1")}
                                >
                                  <div
                                    data-r341ec345={""}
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
                    </div>
                  ) : (
                    <div
                      data-r341ec345={""}
                      className={classes(
                        "text-center py-20 text-gray-500 dark:text-gray-400",
                      )}
                    >
                      <div
                        data-r341ec345={""}
                        className={classes(
                          "i-carbon-search text-6xl mb-4 inline-block",
                        )}
                      ></div>
                      <p data-r341ec345={""}>{"No spaces found"}</p>
                    </div>
                  )}
                </div>
              ) : null}
            </main>
          </div>
        )}
      </div>
    </>
  );
});

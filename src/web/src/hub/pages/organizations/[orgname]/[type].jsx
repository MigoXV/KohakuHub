import {
  view,
  bindings,
  cell,
  derived,
  classes,
  display,
  each,
  withEvent,
} from "@shared/state";
import { RouterLink } from "@shared/router";
import * as UI from "@shared/ui";
const { ElButton, ElTag } = UI;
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
  const orgname = derived(() => route.params.orgname);
  const currentType = derived(() => route.params.type);
  const loading = cell(true);
  const orgNotFound = cell(false);
  const orgInfo = cell(null);
  const members = cell([]);
  const repos = cell({
    model: [],
    dataset: [],
    space: [],
  });
  const typeMapping = {
    models: "model",
    datasets: "dataset",
    spaces: "space",
  };
  const currentRepos = derived(() => {
    const type = typeMapping[currentType.value] || "model";
    return repos.value[type] || [];
  });
  const repoCount = derived(() => currentRepos.value.length);
  const typeTitle = derived(() => {
    return (
      currentType.value.charAt(0).toUpperCase() + currentType.value.slice(1)
    );
  });
  const iconClass = derived(() => {
    switch (currentType.value) {
      case "models":
        return "i-carbon-model text-blue-500";
      case "datasets":
        return "i-carbon-data-table text-green-500";
      case "spaces":
        return "i-carbon-application text-purple-500";
      default:
        return "i-carbon-model text-blue-500";
    }
  });
  const titleColor = derived(() => {
    switch (currentType.value) {
      case "models":
        return "text-blue-600 dark:text-blue-400";
      case "datasets":
        return "text-green-600 dark:text-green-400";
      case "spaces":
        return "text-purple-600 dark:text-purple-400";
      default:
        return "text-blue-600 dark:text-blue-400";
    }
  });
  const borderColor = derived(() => {
    switch (currentType.value) {
      case "models":
        return "border-blue-500";
      case "datasets":
        return "border-green-500";
      case "spaces":
        return "border-purple-500";
      default:
        return "border-blue-500";
    }
  });
  const tagType = derived(() => {
    switch (currentType.value) {
      case "models":
        return "info";
      case "datasets":
        return "success";
      case "spaces":
        return "warning";
      default:
        return "info";
    }
  });
  function formatDate(date) {
    return date ? dayjs(date).fromNow() : "never";
  }
  function goToRepo(repo) {
    const type = typeMapping[currentType.value] || "model";
    const [namespace, name] = repo.id.split("/");
    router.push(`/${type}s/${namespace}/${name}`);
  }
  function goToUser(username) {
    router.push(`/${username}`);
  }
  function openExternalRepo(repo) {
    if (!repo._source_url) return;

    // Check if source is HuggingFace
    const isHF =
      repo._source &&
      (repo._source.toLowerCase().includes("huggingface") ||
        repo._source_url.includes("huggingface.co"));
    const typeMapping = {
      models: "model",
      datasets: "dataset",
      spaces: "space",
    };
    const repoType = typeMapping[currentType.value] || "model";
    let url;
    if (isHF) {
      // HuggingFace URLs: models have no prefix, datasets and spaces have prefix
      if (repoType === "model") {
        url = `${repo._source_url}/${repo.id}`;
      } else {
        url = `${repo._source_url}/${currentType.value}/${repo.id}`;
      }
    } else {
      // KohakuHub and other sources: always use type prefix
      url = `${repo._source_url}/${currentType.value}/${repo.id}`;
    }
    window.open(url, "_blank");
  }
  async function checkOrgExists() {
    try {
      // Check org exists (WITH fallback to check all sources)
      const { data } = await axios.get(`/org/${orgname.value}`, {
        params: {
          fallback: true,
        },
      });
      orgInfo.value = data;
      return true;
    } catch (err) {
      if (err.response?.status === 404) {
        // Not found in local or any fallback source
        orgNotFound.value = true;
        return false;
      }
      console.error("Failed to load org info:", err);
      return true; // Continue on non-404 errors
    }
  }
  async function loadMembers() {
    try {
      const { data } = await orgAPI.listMembers(orgname.value);
      members.value = data.members || [];
    } catch (err) {
      console.error("Failed to load members:", err);
    }
  }
  async function loadRepos() {
    try {
      const [models, datasets, spaces] = await Promise.all([
        repoAPI.listRepos("model", {
          author: orgname.value,
          limit: 100000,
        }),
        repoAPI.listRepos("dataset", {
          author: orgname.value,
          limit: 100000,
        }),
        repoAPI.listRepos("space", {
          author: orgname.value,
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
  __life.onMount(async () => {
    try {
      loading.value = true;

      // Validate type parameter (must be models, datasets, or spaces)
      if (!["models", "datasets", "spaces"].includes(currentType.value)) {
        // Invalid type - redirect to org index page
        router.replace(`/organizations/${orgname.value}`);
        return;
      }

      // Check if org exists (with fallback)
      const orgExists = await checkOrgExists();
      if (!orgExists) {
        // Organization not found - stop loading other data
        return;
      }

      // Organization exists - load members and repos
      loadMembers();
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
      get orgname() {
        return orgname;
      },
      get currentType() {
        return currentType;
      },
      get loading() {
        return loading;
      },
      get orgNotFound() {
        return orgNotFound;
      },
      get orgInfo() {
        return orgInfo;
      },
      get members() {
        return members;
      },
      get repos() {
        return repos;
      },
      get typeMapping() {
        return typeMapping;
      },
      get currentRepos() {
        return currentRepos;
      },
      get repoCount() {
        return repoCount;
      },
      get typeTitle() {
        return typeTitle;
      },
      get iconClass() {
        return iconClass;
      },
      get titleColor() {
        return titleColor;
      },
      get borderColor() {
        return borderColor;
      },
      get tagType() {
        return tagType;
      },
      get formatDate() {
        return formatDate;
      },
      get goToRepo() {
        return goToRepo;
      },
      get goToUser() {
        return goToUser;
      },
      get openExternalRepo() {
        return openExternalRepo;
      },
      get checkOrgExists() {
        return checkOrgExists;
      },
      get loadMembers() {
        return loadMembers;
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
      <div data-r662dde74={""} className={classes("container-main")}>
        {_ctx.loading ? (
          <div data-r662dde74={""} className={classes("text-center py-20")}>
            <div
              data-r662dde74={""}
              className={classes(
                "inline-block animate-spin rounded-full h-16 w-16 border-4 border-gray-300 border-t-blue-600 mb-4",
              )}
            ></div>
            <p
              data-r662dde74={""}
              className={classes("text-xl text-gray-600 dark:text-gray-400")}
            >
              {" Loading repositories... "}
            </p>
          </div>
        ) : _ctx.orgNotFound ? (
          <div data-r662dde74={""} className={classes("text-center py-20")}>
            <div
              data-r662dde74={""}
              className={classes(
                "i-carbon-group text-8xl text-gray-300 dark:text-gray-600 mb-6 inline-block",
              )}
            ></div>
            <h1
              data-r662dde74={""}
              className={classes("text-4xl font-bold mb-4")}
            >
              {"Organization Not Found"}
            </h1>
            <p
              data-r662dde74={""}
              className={classes(
                "text-xl text-gray-600 dark:text-gray-400 mb-8",
              )}
            >
              {' The organization "'}
              <span
                data-r662dde74={""}
                className={classes(
                  "font-mono text-blue-600 dark:text-blue-400",
                )}
              >
                {display(_ctx.orgname)}
              </span>
              {'" does not exist. '}
            </p>
            <ElButton
              data-r662dde74={""}
              type={"primary"}
              onClick={(_$event) => {
                _ctx.$router.push("/");
              }}
            >
              <div
                data-r662dde74={""}
                className={classes("i-carbon-home mr-2")}
              ></div>
              {" Go to Homepage "}
            </ElButton>
          </div>
        ) : (
          <div
            data-r662dde74={""}
            className={classes(
              "grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6",
            )}
          >
            <aside
              data-r662dde74={""}
              className={classes("space-y-4 lg:sticky lg:top-20 lg:self-start")}
            >
              <div data-r662dde74={""} className={classes("card")}>
                <div
                  data-r662dde74={""}
                  className={classes("flex items-center gap-3 mb-4")}
                >
                  <div
                    data-r662dde74={""}
                    className={classes("i-carbon-group text-5xl text-gray-400")}
                  ></div>
                  <div data-r662dde74={""}>
                    <h2
                      data-r662dde74={""}
                      className={classes("text-xl font-bold")}
                    >
                      {display(_ctx.orgname)}
                    </h2>
                    <p
                      data-r662dde74={""}
                      className={classes(
                        "text-sm text-gray-600 dark:text-gray-400",
                      )}
                    >
                      {" Organization "}
                    </p>
                  </div>
                </div>
                {_ctx.orgInfo ? (
                  <div
                    data-r662dde74={""}
                    className={classes("space-y-2 text-sm")}
                  >
                    <div
                      data-r662dde74={""}
                      className={classes("text-gray-600 dark:text-gray-400")}
                    >
                      {display(_ctx.orgInfo.description || "No description")}
                    </div>
                    <div
                      data-r662dde74={""}
                      className={classes(
                        "flex items-center gap-2 text-gray-600 dark:text-gray-400",
                      )}
                    >
                      <div
                        data-r662dde74={""}
                        className={classes("i-carbon-calendar")}
                      ></div>
                      {" Created "}
                      {display(_ctx.formatDate(_ctx.orgInfo.created_at))}
                    </div>
                  </div>
                ) : null}
              </div>
              <div data-r662dde74={""} className={classes("card")}>
                <h3
                  data-r662dde74={""}
                  className={classes(
                    "font-semibold mb-3 flex items-center gap-2",
                  )}
                >
                  <div
                    data-r662dde74={""}
                    className={classes("i-carbon-user-multiple")}
                  ></div>
                  {" Members "}
                  <span
                    data-r662dde74={""}
                    className={classes("text-sm text-gray-500")}
                  >
                    {"("}
                    {display(_ctx.members.length || 0)}
                    {")"}
                  </span>
                </h3>
                {_ctx.members.length > 0 ? (
                  <div data-r662dde74={""} className={classes("space-y-2")}>
                    <>
                      {each(
                        _ctx.members,
                        (member, ___index) => (
                          <div
                            data-r662dde74={""}
                            key={member.user}
                            className={classes(
                              "flex items-center gap-2 p-2 rounded hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors cursor-pointer",
                            )}
                            onClick={(_$event) => {
                              _ctx.goToUser(member.user);
                            }}
                          >
                            <div
                              data-r662dde74={""}
                              className={classes(
                                "i-carbon-user-avatar text-2xl text-gray-400",
                              )}
                            ></div>
                            <div
                              data-r662dde74={""}
                              className={classes("flex-1 min-w-0")}
                            >
                              <div
                                data-r662dde74={""}
                                className={classes(
                                  "text-sm font-medium truncate",
                                )}
                              >
                                {display(member.user)}
                              </div>
                              <div
                                data-r662dde74={""}
                                className={classes("text-xs text-gray-500")}
                              >
                                {display(member.role)}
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
                    data-r662dde74={""}
                    className={classes(
                      "text-center py-4 text-sm text-gray-500 dark:text-gray-400",
                    )}
                  >
                    {" No members yet "}
                  </div>
                )}
              </div>
              <div data-r662dde74={""} className={classes("card")}>
                <h3
                  data-r662dde74={""}
                  className={classes("font-semibold mb-3")}
                >
                  {"Repositories"}
                </h3>
                <div data-r662dde74={""} className={classes("space-y-1")}>
                  <RouterLink
                    data-r662dde74={""}
                    to={`/organizations/${_ctx.orgname}`}
                    className={classes([
                      "flex items-center justify-between px-3 py-2 rounded cursor-pointer transition-colors block",
                      "hover:bg-gray-100 dark:hover:bg-gray-700",
                    ])}
                  >
                    <div
                      data-r662dde74={""}
                      className={classes("flex items-center gap-2 text-sm")}
                    >
                      <div
                        data-r662dde74={""}
                        className={classes(
                          "i-carbon-grid text-gray-500 dark:text-gray-400",
                        )}
                      ></div>
                      <span data-r662dde74={""}>{"Overview"}</span>
                    </div>
                  </RouterLink>
                  <RouterLink
                    data-r662dde74={""}
                    to={`/organizations/${_ctx.orgname}/models`}
                    className={classes([
                      "flex items-center justify-between px-3 py-2 rounded cursor-pointer transition-colors block",
                      _ctx.currentType === "models"
                        ? "bg-gray-100 dark:bg-gray-700"
                        : "hover:bg-gray-100 dark:hover:bg-gray-700",
                    ])}
                  >
                    <div
                      data-r662dde74={""}
                      className={classes("flex items-center gap-2 text-sm")}
                    >
                      <div
                        data-r662dde74={""}
                        className={classes("i-carbon-model text-blue-500")}
                      ></div>
                      <span
                        data-r662dde74={""}
                        className={classes(
                          _ctx.currentType === "models" ? "font-semibold" : "",
                        )}
                      >
                        {"Models"}
                      </span>
                    </div>
                    <span
                      data-r662dde74={""}
                      className={classes(
                        "text-sm font-semibold text-gray-600 dark:text-gray-400",
                      )}
                    >
                      {display(_ctx.repos.model?.length || 0)}
                    </span>
                  </RouterLink>
                  <RouterLink
                    data-r662dde74={""}
                    to={`/organizations/${_ctx.orgname}/datasets`}
                    className={classes([
                      "flex items-center justify-between px-3 py-2 rounded cursor-pointer transition-colors block",
                      _ctx.currentType === "datasets"
                        ? "bg-gray-100 dark:bg-gray-700"
                        : "hover:bg-gray-100 dark:hover:bg-gray-700",
                    ])}
                  >
                    <div
                      data-r662dde74={""}
                      className={classes("flex items-center gap-2 text-sm")}
                    >
                      <div
                        data-r662dde74={""}
                        className={classes(
                          "i-carbon-data-table text-green-500",
                        )}
                      ></div>
                      <span
                        data-r662dde74={""}
                        className={classes(
                          _ctx.currentType === "datasets"
                            ? "font-semibold"
                            : "",
                        )}
                      >
                        {"Datasets"}
                      </span>
                    </div>
                    <span
                      data-r662dde74={""}
                      className={classes(
                        "text-sm font-semibold text-gray-600 dark:text-gray-400",
                      )}
                    >
                      {display(_ctx.repos.dataset?.length || 0)}
                    </span>
                  </RouterLink>
                  <RouterLink
                    data-r662dde74={""}
                    to={`/organizations/${_ctx.orgname}/spaces`}
                    className={classes([
                      "flex items-center justify-between px-3 py-2 rounded cursor-pointer transition-colors block",
                      _ctx.currentType === "spaces"
                        ? "bg-gray-100 dark:bg-gray-700"
                        : "hover:bg-gray-100 dark:hover:bg-gray-700",
                    ])}
                  >
                    <div
                      data-r662dde74={""}
                      className={classes("flex items-center gap-2 text-sm")}
                    >
                      <div
                        data-r662dde74={""}
                        className={classes(
                          "i-carbon-application text-purple-500",
                        )}
                      ></div>
                      <span
                        data-r662dde74={""}
                        className={classes(
                          _ctx.currentType === "spaces" ? "font-semibold" : "",
                        )}
                      >
                        {"Spaces"}
                      </span>
                    </div>
                    <span
                      data-r662dde74={""}
                      className={classes(
                        "text-sm font-semibold text-gray-600 dark:text-gray-400",
                      )}
                    >
                      {display(_ctx.repos.space?.length || 0)}
                    </span>
                  </RouterLink>
                </div>
              </div>
            </aside>
            <main data-r662dde74={""} className={classes("space-y-8")}>
              <section data-r662dde74={""}>
                <div
                  data-r662dde74={""}
                  className={classes([
                    "flex items-center justify-between mb-4 pb-3 border-b-2",
                    _ctx.borderColor,
                  ])}
                >
                  <div
                    data-r662dde74={""}
                    className={classes("flex items-center gap-2")}
                  >
                    <div
                      data-r662dde74={""}
                      className={classes("text-xl md:text-2xl")}
                    ></div>
                    <h2
                      data-r662dde74={""}
                      className={classes("text-xl md:text-2xl font-bold")}
                    >
                      {display(_ctx.typeTitle)}
                    </h2>
                  </div>
                  <ElTag data-r662dde74={""} type={_ctx.tagType} size={"large"}>
                    {display(_ctx.repoCount)}
                  </ElTag>
                </div>
                {_ctx.repoCount > 0 ? (
                  <div data-r662dde74={""} className={classes("space-y-4")}>
                    <div
                      data-r662dde74={""}
                      className={classes(
                        "grid grid-cols-1 sm:grid-cols-2 gap-4",
                      )}
                    >
                      <>
                        {each(
                          _ctx.currentRepos,
                          (repo, ___index) => (
                            <div
                              data-r662dde74={""}
                              key={repo.id}
                              className={classes(
                                "card hover:shadow-md transition-shadow cursor-pointer",
                              )}
                              onClick={(_$event) => {
                                _ctx.goToRepo(repo);
                              }}
                            >
                              <div
                                data-r662dde74={""}
                                className={classes(
                                  "flex items-start gap-2 mb-2",
                                )}
                              >
                                <div
                                  data-r662dde74={""}
                                  className={classes("text-xl flex-shrink-0")}
                                ></div>
                                <div
                                  data-r662dde74={""}
                                  className={classes("flex-1 min-w-0")}
                                >
                                  <h3
                                    data-r662dde74={""}
                                    className={classes([
                                      "font-semibold hover:underline truncate",
                                      _ctx.titleColor,
                                    ])}
                                  >
                                    {display(repo.id)}
                                  </h3>
                                  <div
                                    data-r662dde74={""}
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
                                  data-r662dde74={""}
                                  className={classes(
                                    "flex gap-1 mb-2 flex-wrap",
                                  )}
                                >
                                  <>
                                    {each(
                                      repo.tags.slice(0, 2),
                                      (tag, ___index) => (
                                        <ElTag
                                          data-r662dde74={""}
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
                                  data-r662dde74={""}
                                  className={classes("mb-2")}
                                >
                                  <ElButton
                                    data-r662dde74={""}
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
                                      data-r662dde74={""}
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
                                data-r662dde74={""}
                                className={classes(
                                  "flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400",
                                )}
                              >
                                <div
                                  data-r662dde74={""}
                                  className={classes("flex items-center gap-1")}
                                >
                                  <div
                                    data-r662dde74={""}
                                    className={classes("i-carbon-download")}
                                  ></div>

                                  {display(repo.downloads || 0)}
                                </div>
                                <div
                                  data-r662dde74={""}
                                  className={classes("flex items-center gap-1")}
                                >
                                  <div
                                    data-r662dde74={""}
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
                  </div>
                ) : (
                  <div
                    data-r662dde74={""}
                    className={classes(
                      "text-center py-12 text-gray-500 dark:text-gray-400",
                    )}
                  >
                    <div
                      data-r662dde74={""}
                      className={classes(
                        "i-carbon-document-blank text-6xl mb-4 inline-block",
                      )}
                    ></div>
                    <p data-r662dde74={""}>
                      {"No "}
                      {display(_ctx.currentType)}
                      {" yet"}
                    </p>
                  </div>
                )}
              </section>
            </main>
          </div>
        )}
      </div>
    </>
  );
});

import {
  view,
  bindings,
  cell,
  derived,
  classes,
  display,
  each,
} from "@shared/state";
import * as UI from "@shared/ui";
const {
  ElBreadcrumb,
  ElBreadcrumbItem,
  ElButton,
  ElIcon,
  ElInput,
  ElTag,
  ElProgress,
} = UI;
import { quotaAPI } from "@/utils/api";
import { ElMessage } from "@shared/ui";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
export default view(function Page_storage({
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
  const loading = cell(true);
  const error = cell(null);
  const storageData = cell(null);
  const searchQuery = cell("");
  const filteredRepos = derived(() => {
    if (!storageData.value?.repositories) return [];
    if (!searchQuery.value) return storageData.value.repositories;
    const query = searchQuery.value.toLowerCase();
    return storageData.value.repositories.filter((repo) =>
      repo.name.toLowerCase().includes(query),
    );
  });
  const totalStorage = derived(() => {
    if (!storageData.value?.repositories) return "0 B";
    const total = storageData.value.repositories.reduce(
      (sum, repo) => sum + repo.used_bytes,
      0,
    );
    return formatSize(total);
  });
  const largestRepoSize = derived(() => {
    if (
      !storageData.value?.repositories ||
      storageData.value.repositories.length === 0
    ) {
      return "0 B";
    }
    const largest = storageData.value.repositories[0]; // Already sorted
    return formatSize(largest.used_bytes);
  });
  function formatSize(bytes) {
    if (!bytes || bytes === 0) return "0 B";
    if (bytes < 1000) return bytes + " B";
    if (bytes < 1000 * 1000) return (bytes / 1000).toFixed(1) + " KB";
    if (bytes < 1000 * 1000 * 1000)
      return (bytes / (1000 * 1000)).toFixed(1) + " MB";
    return (bytes / (1000 * 1000 * 1000)).toFixed(2) + " GB";
  }
  function formatDate(dateStr) {
    if (!dateStr) return "Unknown";
    return dayjs(dateStr).fromNow();
  }
  function getRepoIcon(type) {
    const icons = {
      model: "i-carbon-model text-blue-500",
      dataset: "i-carbon-data-table text-green-500",
      space: "i-carbon-application text-purple-500",
    };
    return icons[type] || icons.model;
  }
  function getProgressColor(percentage) {
    if (percentage >= 90) return "#f56c6c"; // Red
    if (percentage >= 75) return "#e6a23c"; // Orange
    return "#67c23a"; // Green
  }
  function goToRepo(repo) {
    const [namespace, name] = repo.repo_id.split("/");
    router.push(`/${repo.repo_type}s/${namespace}/${name}`);
  }
  async function loadStorageData() {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await quotaAPI.getNamespaceRepoStorage(orgname.value);
      storageData.value = data;
    } catch (err) {
      console.error("Failed to load storage data:", err);
      if (err.response?.status === 403) {
        error.value =
          "You don't have permission to view this storage breakdown";
      } else if (err.response?.status === 404) {
        error.value = "Organization not found";
      } else {
        error.value =
          err.response?.data?.detail?.error || "Failed to load storage data";
      }
    } finally {
      loading.value = false;
    }
  }
  __life.onMount(() => {
    loadStorageData();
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
      get loading() {
        return loading;
      },
      get error() {
        return error;
      },
      get storageData() {
        return storageData;
      },
      get searchQuery() {
        return searchQuery;
      },
      get filteredRepos() {
        return filteredRepos;
      },
      get totalStorage() {
        return totalStorage;
      },
      get largestRepoSize() {
        return largestRepoSize;
      },
      get formatSize() {
        return formatSize;
      },
      get formatDate() {
        return formatDate;
      },
      get getRepoIcon() {
        return getRepoIcon;
      },
      get getProgressColor() {
        return getProgressColor;
      },
      get goToRepo() {
        return goToRepo;
      },
      get loadStorageData() {
        return loadStorageData;
      },
      get quotaAPI() {
        return quotaAPI;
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
      <div data-r3a62ba71={""} className={classes("container-main")}>
        <ElBreadcrumb
          data-r3a62ba71={""}
          separator={"/"}
          className={classes("mb-6 text-gray-700 dark:text-gray-300")}
        >
          <ElBreadcrumbItem
            data-r3a62ba71={""}
            to={{
              path: "/",
            }}
          >
            {"Home"}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem
            data-r3a62ba71={""}
            to={{
              path: "/organizations",
            }}
          >
            {" Organizations "}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem
            data-r3a62ba71={""}
            to={{
              path: `/organizations/${_ctx.orgname}`,
            }}
          >
            {display(_ctx.orgname)}
          </ElBreadcrumbItem>
          <ElBreadcrumbItem data-r3a62ba71={""}>{"Storage"}</ElBreadcrumbItem>
        </ElBreadcrumb>
        <div
          data-r3a62ba71={""}
          className={classes("flex items-center justify-between mb-6")}
        >
          <h1 data-r3a62ba71={""} className={classes("text-3xl font-bold")}>
            {"Storage Breakdown"}
          </h1>
          <ElButton
            data-r3a62ba71={""}
            onClick={(_$event) => {
              _ctx.$router.push(`/organizations/${_ctx.orgname}`);
            }}
          >
            <div
              data-r3a62ba71={""}
              className={classes("i-carbon-arrow-left inline-block mr-1")}
            ></div>
            {" Back to Organization "}
          </ElButton>
        </div>
        {_ctx.loading ? (
          <div data-r3a62ba71={""} className={classes("text-center py-20")}>
            <ElIcon
              data-r3a62ba71={""}
              className={classes("is-loading")}
              size={40}
            >
              <div
                data-r3a62ba71={""}
                className={classes("i-carbon-loading")}
              ></div>
            </ElIcon>
            <p
              data-r3a62ba71={""}
              className={classes("mt-4 text-gray-500 dark:text-gray-400")}
            >
              {" Loading storage information... "}
            </p>
          </div>
        ) : _ctx.error ? (
          <div data-r3a62ba71={""} className={classes("text-center py-20")}>
            <div
              data-r3a62ba71={""}
              className={classes("i-carbon-warning text-6xl text-red-500 mb-4")}
            ></div>
            <h2
              data-r3a62ba71={""}
              className={classes("text-2xl font-bold mb-2")}
            >
              {"Error"}
            </h2>
            <p data-r3a62ba71={""} className={classes("text-gray-600 mb-4")}>
              {display(_ctx.error)}
            </p>
            <ElButton
              data-r3a62ba71={""}
              onClick={(_$event) => {
                _ctx.$router.push(`/organizations/${_ctx.orgname}`);
              }}
            >
              <div
                data-r3a62ba71={""}
                className={classes("i-carbon-arrow-left inline-block mr-1")}
              ></div>
              {" Back to Organization "}
            </ElButton>
          </div>
        ) : (
          <div data-r3a62ba71={""}>
            <div data-r3a62ba71={""} className={classes("card mb-6")}>
              <h2
                data-r3a62ba71={""}
                className={classes("text-xl font-semibold mb-4")}
              >
                {"Summary"}
              </h2>
              <div
                data-r3a62ba71={""}
                className={classes("grid grid-cols-1 sm:grid-cols-3 gap-4")}
              >
                <div data-r3a62ba71={""}>
                  <div
                    data-r3a62ba71={""}
                    className={classes(
                      "text-sm text-gray-600 dark:text-gray-400",
                    )}
                  >
                    {" Total Repositories "}
                  </div>
                  <div
                    data-r3a62ba71={""}
                    className={classes("text-2xl font-bold")}
                  >
                    {display(_ctx.storageData?.total_repos || 0)}
                  </div>
                </div>
                <div data-r3a62ba71={""}>
                  <div
                    data-r3a62ba71={""}
                    className={classes(
                      "text-sm text-gray-600 dark:text-gray-400",
                    )}
                  >
                    {" Total Storage Used "}
                  </div>
                  <div
                    data-r3a62ba71={""}
                    className={classes("text-2xl font-bold")}
                  >
                    {display(_ctx.totalStorage)}
                  </div>
                </div>
                <div data-r3a62ba71={""}>
                  <div
                    data-r3a62ba71={""}
                    className={classes(
                      "text-sm text-gray-600 dark:text-gray-400",
                    )}
                  >
                    {" Largest Repository "}
                  </div>
                  <div
                    data-r3a62ba71={""}
                    className={classes("text-2xl font-bold")}
                  >
                    {display(_ctx.largestRepoSize)}
                  </div>
                </div>
              </div>
            </div>
            <div data-r3a62ba71={""} className={classes("card")}>
              <div
                data-r3a62ba71={""}
                className={classes("flex items-center justify-between mb-4")}
              >
                <h2
                  data-r3a62ba71={""}
                  className={classes("text-xl font-semibold")}
                >
                  {"Repositories by Storage"}
                </h2>
                <ElInput
                  data-r3a62ba71={""}
                  modelValue={_ctx.searchQuery ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.searchQuery = $event;
                  }}
                  placeholder={"Search repositories..."}
                  className={classes("w-64")}
                  clearable={true}
                  slots={{
                    prefix: (__slot) => (
                      <>
                        <div
                          data-r3a62ba71={""}
                          className={classes("i-carbon-search")}
                        ></div>
                      </>
                    ),
                  }}
                ></ElInput>
              </div>
              <div data-r3a62ba71={""} className={classes("overflow-x-auto")}>
                <table
                  data-r3a62ba71={""}
                  className={classes("w-full text-sm")}
                >
                  <thead
                    data-r3a62ba71={""}
                    className={classes("bg-gray-50 dark:bg-gray-800 border-b")}
                  >
                    <tr data-r3a62ba71={""}>
                      <th
                        data-r3a62ba71={""}
                        className={classes("px-4 py-3 text-left font-semibold")}
                      >
                        {"Repository"}
                      </th>
                      <th
                        data-r3a62ba71={""}
                        className={classes("px-4 py-3 text-left font-semibold")}
                      >
                        {"Type"}
                      </th>
                      <th
                        data-r3a62ba71={""}
                        className={classes("px-4 py-3 text-left font-semibold")}
                      >
                        {"Visibility"}
                      </th>
                      <th
                        data-r3a62ba71={""}
                        className={classes(
                          "px-4 py-3 text-right font-semibold",
                        )}
                      >
                        {"Storage Used"}
                      </th>
                      <th
                        data-r3a62ba71={""}
                        className={classes(
                          "px-4 py-3 text-right font-semibold",
                        )}
                      >
                        {"Quota"}
                      </th>
                      <th
                        data-r3a62ba71={""}
                        className={classes(
                          "px-4 py-3 text-right font-semibold",
                        )}
                      >
                        {"% Used"}
                      </th>
                      <th
                        data-r3a62ba71={""}
                        className={classes("px-4 py-3 text-left font-semibold")}
                      >
                        {"Created"}
                      </th>
                    </tr>
                  </thead>
                  <tbody data-r3a62ba71={""}>
                    <>
                      {each(
                        _ctx.filteredRepos,
                        (repo, ___index) => (
                          <tr
                            data-r3a62ba71={""}
                            key={repo.repo_id}
                            className={classes(
                              "border-b hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer",
                            )}
                            onClick={(_$event) => {
                              _ctx.goToRepo(repo);
                            }}
                          >
                            <td
                              data-r3a62ba71={""}
                              className={classes("px-4 py-3")}
                            >
                              <div
                                data-r3a62ba71={""}
                                className={classes("flex items-center gap-2")}
                              >
                                <div
                                  data-r3a62ba71={""}
                                  className={classes("text-lg flex-shrink-0")}
                                ></div>
                                <div data-r3a62ba71={""}>
                                  <div
                                    data-r3a62ba71={""}
                                    className={classes("font-medium")}
                                  >
                                    {display(repo.name)}
                                  </div>
                                  {repo.is_inheriting ? (
                                    <div
                                      data-r3a62ba71={""}
                                      className={classes(
                                        "text-xs text-gray-500",
                                      )}
                                    >
                                      <div
                                        data-r3a62ba71={""}
                                        className={classes(
                                          "i-carbon-information inline-block mr-1",
                                        )}
                                      ></div>
                                      {" Inheriting quota "}
                                    </div>
                                  ) : null}
                                </div>
                              </div>
                            </td>
                            <td
                              data-r3a62ba71={""}
                              className={classes(
                                "px-4 py-3 text-gray-600 dark:text-gray-400",
                              )}
                            >
                              <ElTag data-r3a62ba71={""} size={"small"}>
                                {display(repo.repo_type)}
                              </ElTag>
                            </td>
                            <td
                              data-r3a62ba71={""}
                              className={classes("px-4 py-3")}
                            >
                              {repo.private ? (
                                <ElTag
                                  data-r3a62ba71={""}
                                  type={"warning"}
                                  size={"small"}
                                >
                                  <div
                                    data-r3a62ba71={""}
                                    className={classes(
                                      "i-carbon-locked inline-block mr-1",
                                    )}
                                  ></div>
                                  {" Private "}
                                </ElTag>
                              ) : (
                                <ElTag
                                  data-r3a62ba71={""}
                                  type={"success"}
                                  size={"small"}
                                >
                                  <div
                                    data-r3a62ba71={""}
                                    className={classes(
                                      "i-carbon-unlocked inline-block mr-1",
                                    )}
                                  ></div>
                                  {" Public "}
                                </ElTag>
                              )}
                            </td>
                            <td
                              data-r3a62ba71={""}
                              className={classes(
                                "px-4 py-3 text-right font-mono",
                              )}
                            >
                              {display(_ctx.formatSize(repo.used_bytes))}
                            </td>
                            <td
                              data-r3a62ba71={""}
                              className={classes(
                                "px-4 py-3 text-right font-mono text-gray-600 dark:text-gray-400",
                              )}
                            >
                              {repo.quota_bytes ? (
                                <span data-r3a62ba71={""}>
                                  {display(_ctx.formatSize(repo.quota_bytes))}
                                </span>
                              ) : (
                                <span
                                  data-r3a62ba71={""}
                                  className={classes("text-gray-400")}
                                >
                                  {"Inherit"}
                                </span>
                              )}
                            </td>
                            <td
                              data-r3a62ba71={""}
                              className={classes("px-4 py-3 text-right")}
                            >
                              {repo.percentage_used !== null &&
                              repo.percentage_used !== undefined ? (
                                <div data-r3a62ba71={""}>
                                  <div
                                    data-r3a62ba71={""}
                                    className={classes(
                                      "flex items-center justify-end gap-2",
                                    )}
                                  >
                                    <div
                                      data-r3a62ba71={""}
                                      className={classes("w-20")}
                                    >
                                      <ElProgress
                                        data-r3a62ba71={""}
                                        percentage={Math.min(
                                          100,
                                          Math.round(
                                            repo.percentage_used * 100,
                                          ) / 100,
                                        )}
                                        color={_ctx.getProgressColor(
                                          repo.percentage_used,
                                        )}
                                        strokeWidth={6}
                                        showText={false}
                                      ></ElProgress>
                                    </div>
                                    <span
                                      data-r3a62ba71={""}
                                      className={classes(
                                        "font-mono text-xs w-14 text-right",
                                      )}
                                    >
                                      {display(repo.percentage_used.toFixed(2))}
                                      {"% "}
                                    </span>
                                  </div>
                                </div>
                              ) : (
                                <span
                                  data-r3a62ba71={""}
                                  className={classes("text-gray-400")}
                                >
                                  {"-"}
                                </span>
                              )}
                            </td>
                            <td
                              data-r3a62ba71={""}
                              className={classes(
                                "px-4 py-3 text-gray-600 dark:text-gray-400",
                              )}
                            >
                              {display(_ctx.formatDate(repo.created_at))}
                            </td>
                          </tr>
                        ),
                        undefined,
                      )}
                    </>
                    {_ctx.filteredRepos.length === 0 ? (
                      <tr data-r3a62ba71={""}>
                        <td
                          data-r3a62ba71={""}
                          colSpan={"7"}
                          className={classes(
                            "px-4 py-12 text-center text-gray-500 dark:text-gray-400",
                          )}
                        >
                          <div
                            data-r3a62ba71={""}
                            className={classes(
                              "i-carbon-document-blank text-6xl mb-4 inline-block",
                            )}
                          ></div>
                          <p data-r3a62ba71={""}>{"No repositories found"}</p>
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
});

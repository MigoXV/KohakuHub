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
const { ElButton, ElTag, ElProgress, ElSelect, ElOption } = UI;
import { repoAPI, orgAPI, settingsAPI } from "@/utils/api";
import MarkdownViewer from "@/components/common/MarkdownViewer.jsx";
import SocialLinks from "@/components/profile/SocialLinks.jsx";
import axios from "axios";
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
  const route = $route;
  const router = $router;
  const username = derived(() => route.params.username);
  const loading = cell(true);
  const userInfo = cell(null);
  const profileInfo = cell(null);
  const repos = cell({
    models: [],
    datasets: [],
    spaces: [],
  });
  const userCard = cell("");
  const userNotFound = cell(false);
  const quotaInfo = cell(null);
  const hasAvatar = cell(true); // Assume avatar exists, will be set to false on error
  const sortBy = cell("recent"); // Sort option

  const MAX_DISPLAYED = 6; // 2 per row × 3 rows

  // External user detection (check both profile and repos)
  const isExternalUser = derived(() => {
    // Check profile first
    if (profileInfo.value?._source && profileInfo.value._source !== "local") {
      return true;
    }
    // Check repos if profile doesn't have _source
    // If any repo has _source (and it's not local), user is external
    for (const repoType of ["models", "datasets", "spaces"]) {
      const repoList = repos.value[repoType] || [];
      for (const repo of repoList) {
        if (repo._source && repo._source !== "local") {
          return true;
        }
      }
    }
    return false;
  });
  const externalSourceName = derived(() => {
    // Try profile first
    if (profileInfo.value?._source) {
      return profileInfo.value._source;
    }
    // Try first repo with _source
    for (const repoType of ["models", "datasets", "spaces"]) {
      const repoList = repos.value[repoType] || [];
      for (const repo of repoList) {
        if (repo._source && repo._source !== "local") {
          return repo._source;
        }
      }
    }
    return "external source";
  });
  const externalSourceUrl = derived(() => {
    // Try profile first
    if (profileInfo.value?._source_url) {
      return profileInfo.value._source_url;
    }
    // Try first repo with _source_url
    for (const repoType of ["models", "datasets", "spaces"]) {
      const repoList = repos.value[repoType] || [];
      for (const repo of repoList) {
        if (repo._source_url) {
          return repo._source_url;
        }
      }
    }
    return "";
  });
  const hasPartialProfile = derived(() => {
    return profileInfo.value?._partial === true;
  });
  const externalAvatarUrl = derived(() => {
    return profileInfo.value?._avatar_url;
  });

  // Helper to convert singular type to plural key
  function getPluralKey(type) {
    return type + "s";
  }
  function getCount(type) {
    return repos.value[getPluralKey(type)]?.length || 0;
  }
  function displayedRepos(type) {
    return (repos.value[getPluralKey(type)] || []).slice(0, MAX_DISPLAYED);
  }
  function hasMoreRepos(type) {
    return getCount(type) > MAX_DISPLAYED;
  }
  function formatDate(date) {
    return date ? dayjs(date).fromNow() : "never";
  }
  function formatBytes(bytes) {
    if (bytes === null || bytes === undefined) return "Unlimited";
    if (bytes === 0) return "0 B";
    const k = 1000;
    const sizes = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  }
  function getQuotaStatus(percentage) {
    if (percentage === null || percentage === undefined) return "";
    if (percentage >= 90) return "exception";
    if (percentage >= 75) return "warning";
    return "success";
  }
  function goToRepo(type, repo) {
    const [namespace, name] = repo.id.split("/");
    router.push(`/${type}s/${namespace}/${name}`);
  }
  function openExternalRepo(repo, type) {
    if (!repo._source_url) return;

    // Check if source is HuggingFace
    const isHF =
      repo._source &&
      (repo._source.toLowerCase().includes("huggingface") ||
        repo._source_url.includes("huggingface.co"));
    let url;
    if (isHF) {
      // HuggingFace URLs: models have no prefix, datasets and spaces have prefix
      if (type === "model") {
        url = `${repo._source_url}/${repo.id}`;
      } else {
        url = `${repo._source_url}/${type}s/${repo.id}`;
      }
    } else {
      // KohakuHub and other sources: always use type prefix
      url = `${repo._source_url}/${type}s/${repo.id}`;
    }
    window.open(url, "_blank");
  }
  async function checkIfOrganization() {
    try {
      // Only check local org (no fallback)
      const { data: _localData } = await axios.get(`/org/${username.value}`, {
        params: {
          fallback: false,
        },
      });

      // Found local org - redirect
      router.replace(`/organizations/${username.value}`);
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
      profileInfo.value = data;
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
  async function loadUserData() {
    try {
      // Get user overview which returns all repos (use very high limit to get all repos)
      const response = await repoAPI.getUserOverview(
        username.value,
        sortBy.value,
        100000, // Very high limit to get all repos
      );
      repos.value = response.data;
      return true;
    } catch (err) {
      // Even if repos fail to load, if user exists we show empty state
      console.error("Failed to load user repos:", err);
      repos.value = {
        models: [],
        datasets: [],
        spaces: [],
      };
      return true;
    }
  }

  // Watch sortBy changes and reload
  __life.observe(sortBy, () => {
    loadUserData();
  });
  async function loadUserCard() {
    try {
      // Try to fetch README from Username/Username space repo
      const url = `/spaces/${username.value}/${username.value}/resolve/main/README.md`;
      const response = await axios.get(url);
      userCard.value = response.data;
    } catch {
      // No user card available - this is fine
      userCard.value = "";
    }
  }
  async function loadQuotaInfo() {
    try {
      const response = await axios.get(`/api/quota/${username.value}/public`, {
        withCredentials: true,
      });
      quotaInfo.value = response.data;
    } catch (err) {
      console.error("Failed to load quota info:", err);
      // Don't show error to user - quota info is optional
      quotaInfo.value = null;
    }
  }
  __life.onMount(async () => {
    try {
      loading.value = true;

      // Check if this is actually an organization
      const isOrg = await checkIfOrganization();
      if (isOrg) return; // Already redirected

      // Check if user exists (loads profile with fallback=true)
      const userExists = await checkUserExists();
      if (!userExists) {
        // userNotFound already set to true in checkUserExists
        return;
      }

      // User exists - load repos and other data
      await loadUserData();
      loadUserCard();

      // Only load quota for local users (not external)
      if (!isExternalUser.value) {
        loadQuotaInfo();
      }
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
      get loading() {
        return loading;
      },
      get userInfo() {
        return userInfo;
      },
      get profileInfo() {
        return profileInfo;
      },
      get repos() {
        return repos;
      },
      get userCard() {
        return userCard;
      },
      get userNotFound() {
        return userNotFound;
      },
      get quotaInfo() {
        return quotaInfo;
      },
      get hasAvatar() {
        return hasAvatar;
      },
      get sortBy() {
        return sortBy;
      },
      get MAX_DISPLAYED() {
        return MAX_DISPLAYED;
      },
      get isExternalUser() {
        return isExternalUser;
      },
      get externalSourceName() {
        return externalSourceName;
      },
      get externalSourceUrl() {
        return externalSourceUrl;
      },
      get hasPartialProfile() {
        return hasPartialProfile;
      },
      get externalAvatarUrl() {
        return externalAvatarUrl;
      },
      get getPluralKey() {
        return getPluralKey;
      },
      get getCount() {
        return getCount;
      },
      get displayedRepos() {
        return displayedRepos;
      },
      get hasMoreRepos() {
        return hasMoreRepos;
      },
      get formatDate() {
        return formatDate;
      },
      get formatBytes() {
        return formatBytes;
      },
      get getQuotaStatus() {
        return getQuotaStatus;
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
      get loadUserData() {
        return loadUserData;
      },
      get loadUserCard() {
        return loadUserCard;
      },
      get loadQuotaInfo() {
        return loadQuotaInfo;
      },
      get repoAPI() {
        return repoAPI;
      },
      get orgAPI() {
        return orgAPI;
      },
      get settingsAPI() {
        return settingsAPI;
      },
      get MarkdownViewer() {
        return MarkdownViewer;
      },
      get SocialLinks() {
        return SocialLinks;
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
      <div data-rd80d4e81={""} className={classes("container-main")}>
        {_ctx.loading ? (
          <div data-rd80d4e81={""} className={classes("text-center py-20")}>
            <div
              data-rd80d4e81={""}
              className={classes(
                "inline-block animate-spin rounded-full h-16 w-16 border-4 border-gray-300 border-t-blue-600 mb-4",
              )}
            ></div>
            <p
              data-rd80d4e81={""}
              className={classes("text-xl text-gray-600 dark:text-gray-400")}
            >
              {" Loading user profile... "}
            </p>
          </div>
        ) : _ctx.userNotFound ? (
          <div data-rd80d4e81={""} className={classes("text-center py-20")}>
            <div
              data-rd80d4e81={""}
              className={classes(
                "i-carbon-user-avatar-filled text-8xl text-gray-300 dark:text-gray-600 mb-6 inline-block",
              )}
            ></div>
            <h1
              data-rd80d4e81={""}
              className={classes("text-4xl font-bold mb-4")}
            >
              {"User Not Found"}
            </h1>
            <p
              data-rd80d4e81={""}
              className={classes(
                "text-xl text-gray-600 dark:text-gray-400 mb-8",
              )}
            >
              {' The user "'}
              <span
                data-rd80d4e81={""}
                className={classes(
                  "font-mono text-blue-600 dark:text-blue-400",
                )}
              >
                {display(_ctx.username)}
              </span>
              {'" does not exist. '}
            </p>
            <ElButton
              data-rd80d4e81={""}
              type={"primary"}
              onClick={(_$event) => {
                _ctx.$router.push("/");
              }}
            >
              <div
                data-rd80d4e81={""}
                className={classes("i-carbon-home mr-2")}
              ></div>
              {" Go to Homepage "}
            </ElButton>
          </div>
        ) : (
          <div data-rd80d4e81={""}>
            <div
              data-rd80d4e81={""}
              className={classes(
                "grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6",
              )}
            >
              <aside
                data-rd80d4e81={""}
                className={classes(
                  "space-y-4 lg:sticky lg:top-20 lg:self-start",
                )}
              >
                <div data-rd80d4e81={""} className={classes("card")}>
                  <div
                    data-rd80d4e81={""}
                    className={classes("flex items-center gap-3 mb-4")}
                  >
                    {_ctx.hasAvatar ? (
                      <img
                        data-rd80d4e81={""}
                        src={`/api/users/${_ctx.username}/avatar?t=${Date.now()}`}
                        alt={`${_ctx.username} avatar`}
                        className={classes(
                          "w-20 h-20 rounded-full object-cover",
                        )}
                        onError={(_$event) => {
                          _ctx.hasAvatar = false;
                        }}
                      />
                    ) : (
                      <div
                        data-rd80d4e81={""}
                        className={classes(
                          "i-carbon-user-avatar text-5xl text-gray-400",
                        )}
                      ></div>
                    )}
                    <div data-rd80d4e81={""}>
                      <h2
                        data-rd80d4e81={""}
                        className={classes("text-xl font-bold")}
                      >
                        {display(_ctx.username)}
                      </h2>
                      <p
                        data-rd80d4e81={""}
                        className={classes(
                          "text-sm text-gray-600 dark:text-gray-400",
                        )}
                      >
                        {display(_ctx.profileInfo?.full_name || "User")}
                      </p>
                      {_ctx.isExternalUser ? (
                        <ElTag
                          data-rd80d4e81={""}
                          size={"small"}
                          type={"info"}
                          className={classes("mt-1")}
                        >
                          <div
                            data-rd80d4e81={""}
                            className={classes(
                              "i-carbon-cloud inline-block mr-1",
                            )}
                          ></div>

                          {display(_ctx.externalSourceName)}
                        </ElTag>
                      ) : null}
                    </div>
                  </div>
                  {_ctx.profileInfo ? (
                    <div
                      data-rd80d4e81={""}
                      className={classes("space-y-3 text-sm")}
                    >
                      {_ctx.profileInfo.bio ? (
                        <p
                          data-rd80d4e81={""}
                          className={classes(
                            "text-gray-700 dark:text-gray-300 whitespace-pre-wrap",
                          )}
                        >
                          {display(_ctx.profileInfo.bio)}
                        </p>
                      ) : null}
                      {_ctx.profileInfo.website ||
                      _ctx.profileInfo.social_media ? (
                        <div
                          data-rd80d4e81={""}
                          className={classes("flex gap-3")}
                        >
                          <div
                            data-rd80d4e81={""}
                            className={classes(
                              "flex flex-col gap-2 w-10% min-w-8",
                            )}
                          >
                            {_ctx.profileInfo.website ? (
                              <div
                                data-rd80d4e81={""}
                                className={classes(
                                  "flex items-center justify-center h-6",
                                )}
                              >
                                <div
                                  data-rd80d4e81={""}
                                  className={classes(
                                    "i-carbon-link w-4 h-4 text-gray-600 dark:text-gray-400",
                                  )}
                                ></div>
                              </div>
                            ) : null}
                            {_ctx.profileInfo.social_media?.twitter_x ? (
                              <div
                                data-rd80d4e81={""}
                                className={classes(
                                  "flex items-center justify-center h-6",
                                )}
                              >
                                <div
                                  data-rd80d4e81={""}
                                  className={classes(
                                    "i-carbon-logo-x w-4 h-4 text-gray-600 dark:text-gray-400",
                                  )}
                                ></div>
                              </div>
                            ) : null}
                            {_ctx.profileInfo.social_media?.threads ? (
                              <div
                                data-rd80d4e81={""}
                                className={classes(
                                  "flex items-center justify-center h-6",
                                )}
                              >
                                <div
                                  data-rd80d4e81={""}
                                  className={classes(
                                    "i-carbon-logo-instagram w-4 h-4 text-gray-600 dark:text-gray-400",
                                  )}
                                ></div>
                              </div>
                            ) : null}
                            {_ctx.profileInfo.social_media?.github ? (
                              <div
                                data-rd80d4e81={""}
                                className={classes(
                                  "flex items-center justify-center h-6",
                                )}
                              >
                                <div
                                  data-rd80d4e81={""}
                                  className={classes(
                                    "i-carbon-logo-github w-4 h-4 text-gray-600 dark:text-gray-400",
                                  )}
                                ></div>
                              </div>
                            ) : null}
                            {_ctx.profileInfo.social_media?.huggingface ? (
                              <div
                                data-rd80d4e81={""}
                                className={classes(
                                  "flex items-center justify-center h-6",
                                )}
                              >
                                <span
                                  data-rd80d4e81={""}
                                  className={classes("text-base")}
                                >
                                  {"🤗"}
                                </span>
                              </div>
                            ) : null}
                          </div>
                          <div
                            data-rd80d4e81={""}
                            className={classes("flex flex-col gap-2 flex-1")}
                          >
                            {_ctx.profileInfo.website ? (
                              <a
                                data-rd80d4e81={""}
                                href={_ctx.profileInfo.website}
                                target={"_blank"}
                                rel={"noopener noreferrer"}
                                className={classes(
                                  "flex items-center h-6 text-sm text-blue-600 dark:text-blue-400 hover:underline transition-colors truncate",
                                )}
                                title={"Website"}
                              >
                                {display(
                                  _ctx.profileInfo.website.replace(
                                    /^https?:\/\//,
                                    "",
                                  ),
                                )}
                              </a>
                            ) : null}
                            {_ctx.profileInfo.social_media?.twitter_x ? (
                              <a
                                data-rd80d4e81={""}
                                href={`https://twitter.com/${_ctx.profileInfo.social_media.twitter_x}`}
                                target={"_blank"}
                                rel={"noopener noreferrer"}
                                className={classes(
                                  "flex items-center h-6 text-sm text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors truncate",
                                )}
                                title={"Twitter/X"}
                              >
                                {" @"}
                                {display(
                                  _ctx.profileInfo.social_media.twitter_x,
                                )}
                              </a>
                            ) : null}
                            {_ctx.profileInfo.social_media?.threads ? (
                              <a
                                data-rd80d4e81={""}
                                href={`https://www.threads.net/@${_ctx.profileInfo.social_media.threads}`}
                                target={"_blank"}
                                rel={"noopener noreferrer"}
                                className={classes(
                                  "flex items-center h-6 text-sm text-gray-700 dark:text-gray-300 hover:text-purple-600 dark:hover:text-purple-400 transition-colors truncate",
                                )}
                                title={"Threads"}
                              >
                                {" @"}
                                {display(_ctx.profileInfo.social_media.threads)}
                              </a>
                            ) : null}
                            {_ctx.profileInfo.social_media?.github ? (
                              <a
                                data-rd80d4e81={""}
                                href={`https://github.com/${_ctx.profileInfo.social_media.github}`}
                                target={"_blank"}
                                rel={"noopener noreferrer"}
                                className={classes(
                                  "flex items-center h-6 text-sm text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white transition-colors truncate",
                                )}
                                title={"GitHub"}
                              >
                                {display(_ctx.profileInfo.social_media.github)}
                              </a>
                            ) : null}
                            {_ctx.profileInfo.social_media?.huggingface ? (
                              <a
                                data-rd80d4e81={""}
                                href={`https://huggingface.co/${_ctx.profileInfo.social_media.huggingface}`}
                                target={"_blank"}
                                rel={"noopener noreferrer"}
                                className={classes(
                                  "flex items-center h-6 text-sm text-gray-700 dark:text-gray-300 hover:text-yellow-600 dark:hover:text-yellow-400 transition-colors truncate",
                                )}
                                title={"HuggingFace"}
                              >
                                {display(
                                  _ctx.profileInfo.social_media.huggingface,
                                )}
                              </a>
                            ) : null}
                          </div>
                        </div>
                      ) : null}
                      <div
                        data-rd80d4e81={""}
                        className={classes(
                          "flex items-center gap-2 text-gray-600 dark:text-gray-400 pt-2 border-t",
                        )}
                      >
                        <div
                          data-rd80d4e81={""}
                          className={classes("i-carbon-calendar")}
                        ></div>
                        {" Joined "}
                        {display(_ctx.formatDate(_ctx.profileInfo.created_at))}
                      </div>
                      {_ctx.hasPartialProfile ? (
                        <div
                          data-rd80d4e81={""}
                          className={classes(
                            "text-xs text-gray-500 dark:text-gray-400 italic pt-2 border-t",
                          )}
                        >
                          <div
                            data-rd80d4e81={""}
                            className={classes(
                              "i-carbon-information inline-block mr-1",
                            )}
                          ></div>
                          {" Limited profile from external source "}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                {_ctx.quotaInfo ? (
                  <div data-rd80d4e81={""} className={classes("card")}>
                    <h3
                      data-rd80d4e81={""}
                      className={classes(
                        "font-semibold mb-3 flex items-center gap-2",
                      )}
                    >
                      <div
                        data-rd80d4e81={""}
                        className={classes("i-carbon-data-base text-gray-500")}
                      ></div>
                      {" Storage Usage "}
                    </h3>
                    <div data-rd80d4e81={""} className={classes("mb-4")}>
                      <div
                        data-rd80d4e81={""}
                        className={classes(
                          "flex justify-between items-center mb-1",
                        )}
                      >
                        <span
                          data-rd80d4e81={""}
                          className={classes(
                            "text-sm text-gray-600 dark:text-gray-400",
                          )}
                        >
                          {"Public"}
                        </span>
                        <span
                          data-rd80d4e81={""}
                          className={classes("text-sm font-mono")}
                        >
                          {display(
                            _ctx.formatBytes(_ctx.quotaInfo.public_used_bytes),
                          )}

                          {_ctx.quotaInfo.public_quota_bytes !== null ? (
                            <span
                              data-rd80d4e81={""}
                              className={classes("text-gray-400")}
                            >
                              {" / "}
                              {display(
                                _ctx.formatBytes(
                                  _ctx.quotaInfo.public_quota_bytes,
                                ),
                              )}
                            </span>
                          ) : (
                            <span
                              data-rd80d4e81={""}
                              className={classes("text-gray-400")}
                            >
                              {"/ Unlimited"}
                            </span>
                          )}
                        </span>
                      </div>
                      {_ctx.quotaInfo.public_quota_bytes !== null ? (
                        <ElProgress
                          data-rd80d4e81={""}
                          percentage={Math.min(
                            100,
                            _ctx.quotaInfo.public_percentage_used || 0,
                          )}
                          status={_ctx.getQuotaStatus(
                            _ctx.quotaInfo.public_percentage_used,
                          )}
                          showText={false}
                        ></ElProgress>
                      ) : (
                        <div
                          data-rd80d4e81={""}
                          className={classes(
                            "h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full",
                          )}
                        ></div>
                      )}
                    </div>
                    {_ctx.quotaInfo.can_see_private ? (
                      <div data-rd80d4e81={""} className={classes("mb-2")}>
                        <div
                          data-rd80d4e81={""}
                          className={classes(
                            "flex justify-between items-center mb-1",
                          )}
                        >
                          <span
                            data-rd80d4e81={""}
                            className={classes(
                              "text-sm text-gray-600 dark:text-gray-400",
                            )}
                          >
                            {"Private"}
                          </span>
                          <span
                            data-rd80d4e81={""}
                            className={classes("text-sm font-mono")}
                          >
                            {display(
                              _ctx.formatBytes(
                                _ctx.quotaInfo.private_used_bytes,
                              ),
                            )}

                            {_ctx.quotaInfo.private_quota_bytes !== null ? (
                              <span
                                data-rd80d4e81={""}
                                className={classes("text-gray-400")}
                              >
                                {" / "}
                                {display(
                                  _ctx.formatBytes(
                                    _ctx.quotaInfo.private_quota_bytes,
                                  ),
                                )}
                              </span>
                            ) : (
                              <span
                                data-rd80d4e81={""}
                                className={classes("text-gray-400")}
                              >
                                {"/ Unlimited"}
                              </span>
                            )}
                          </span>
                        </div>
                        {_ctx.quotaInfo.private_quota_bytes !== null ? (
                          <ElProgress
                            data-rd80d4e81={""}
                            percentage={Math.min(
                              100,
                              _ctx.quotaInfo.private_percentage_used || 0,
                            )}
                            status={_ctx.getQuotaStatus(
                              _ctx.quotaInfo.private_percentage_used,
                            )}
                            showText={false}
                          ></ElProgress>
                        ) : (
                          <div
                            data-rd80d4e81={""}
                            className={classes(
                              "h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full",
                            )}
                          ></div>
                        )}
                      </div>
                    ) : null}
                    <div
                      data-rd80d4e81={""}
                      className={classes(
                        "pt-2 border-t border-gray-200 dark:border-gray-700",
                      )}
                    >
                      <div
                        data-rd80d4e81={""}
                        className={classes("flex justify-between items-center")}
                      >
                        <span
                          data-rd80d4e81={""}
                          className={classes("text-sm font-semibold")}
                        >
                          {"Total"}
                        </span>
                        <span
                          data-rd80d4e81={""}
                          className={classes("text-sm font-mono font-semibold")}
                        >
                          {display(
                            _ctx.formatBytes(_ctx.quotaInfo.total_used_bytes),
                          )}
                        </span>
                      </div>
                    </div>
                    {_ctx.quotaInfo.can_see_private ? (
                      <div data-rd80d4e81={""} className={classes("mt-4")}>
                        <ElButton
                          data-rd80d4e81={""}
                          size={"small"}
                          onClick={(_$event) => {
                            _ctx.$router.push(`/${_ctx.username}/storage`);
                          }}
                          className={classes("w-full")}
                        >
                          <div
                            data-rd80d4e81={""}
                            className={classes(
                              "i-carbon-chart-bar inline-block mr-1",
                            )}
                          ></div>
                          {" View Details "}
                        </ElButton>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                <div data-rd80d4e81={""} className={classes("card")}>
                  <h3
                    data-rd80d4e81={""}
                    className={classes("font-semibold mb-3")}
                  >
                    {"Repositories"}
                  </h3>
                  <div data-rd80d4e81={""} className={classes("space-y-1")}>
                    <RouterLink
                      data-rd80d4e81={""}
                      to={`/${_ctx.username}`}
                      className={classes([
                        "flex items-center justify-between px-3 py-2 rounded cursor-pointer transition-colors block",
                        "bg-gray-100 dark:bg-gray-700",
                      ])}
                    >
                      <div
                        data-rd80d4e81={""}
                        className={classes("flex items-center gap-2 text-sm")}
                      >
                        <div
                          data-rd80d4e81={""}
                          className={classes(
                            "i-carbon-grid text-gray-500 dark:text-gray-400",
                          )}
                        ></div>
                        <span
                          data-rd80d4e81={""}
                          className={classes("font-semibold")}
                        >
                          {"Overview"}
                        </span>
                      </div>
                    </RouterLink>
                    <RouterLink
                      data-rd80d4e81={""}
                      to={`/${_ctx.username}/models`}
                      className={classes([
                        "flex items-center justify-between px-3 py-2 rounded cursor-pointer transition-colors block",
                        "hover:bg-gray-100 dark:hover:bg-gray-700",
                      ])}
                    >
                      <div
                        data-rd80d4e81={""}
                        className={classes("flex items-center gap-2 text-sm")}
                      >
                        <div
                          data-rd80d4e81={""}
                          className={classes("i-carbon-model text-blue-500")}
                        ></div>
                        <span data-rd80d4e81={""}>{"Models"}</span>
                      </div>
                      <span
                        data-rd80d4e81={""}
                        className={classes(
                          "text-sm font-semibold text-gray-600 dark:text-gray-400",
                        )}
                      >
                        {display(_ctx.getCount("model"))}
                      </span>
                    </RouterLink>
                    <RouterLink
                      data-rd80d4e81={""}
                      to={`/${_ctx.username}/datasets`}
                      className={classes([
                        "flex items-center justify-between px-3 py-2 rounded cursor-pointer transition-colors block",
                        "hover:bg-gray-100 dark:hover:bg-gray-700",
                      ])}
                    >
                      <div
                        data-rd80d4e81={""}
                        className={classes("flex items-center gap-2 text-sm")}
                      >
                        <div
                          data-rd80d4e81={""}
                          className={classes(
                            "i-carbon-data-table text-green-500",
                          )}
                        ></div>
                        <span data-rd80d4e81={""}>{"Datasets"}</span>
                      </div>
                      <span
                        data-rd80d4e81={""}
                        className={classes(
                          "text-sm font-semibold text-gray-600 dark:text-gray-400",
                        )}
                      >
                        {display(_ctx.getCount("dataset"))}
                      </span>
                    </RouterLink>
                    <RouterLink
                      data-rd80d4e81={""}
                      to={`/${_ctx.username}/spaces`}
                      className={classes([
                        "flex items-center justify-between px-3 py-2 rounded cursor-pointer transition-colors block",
                        "hover:bg-gray-100 dark:hover:bg-gray-700",
                      ])}
                    >
                      <div
                        data-rd80d4e81={""}
                        className={classes("flex items-center gap-2 text-sm")}
                      >
                        <div
                          data-rd80d4e81={""}
                          className={classes(
                            "i-carbon-application text-purple-500",
                          )}
                        ></div>
                        <span data-rd80d4e81={""}>{"Spaces"}</span>
                      </div>
                      <span
                        data-rd80d4e81={""}
                        className={classes(
                          "text-sm font-semibold text-gray-600 dark:text-gray-400",
                        )}
                      >
                        {display(_ctx.getCount("space"))}
                      </span>
                    </RouterLink>
                  </div>
                </div>
              </aside>
              <main data-rd80d4e81={""} className={classes("space-y-8")}>
                <div data-rd80d4e81={""} className={classes("card")}>
                  <ElSelect
                    data-rd80d4e81={""}
                    modelValue={_ctx.sortBy ?? undefined}
                    onUpdateModelValue={($event) => {
                      _ctx.sortBy = $event;
                    }}
                    placeholder={"Sort by"}
                    className={classes("w-full sm:w-50")}
                  >
                    <ElOption
                      data-rd80d4e81={""}
                      label={"Recently Updated"}
                      value={"recent"}
                    ></ElOption>
                    <ElOption
                      data-rd80d4e81={""}
                      label={"Most Downloads"}
                      value={"downloads"}
                    ></ElOption>
                    <ElOption
                      data-rd80d4e81={""}
                      label={"Most Likes"}
                      value={"likes"}
                    ></ElOption>
                  </ElSelect>
                </div>
                {_ctx.userCard ? (
                  <section data-rd80d4e81={""} className={classes("card")}>
                    <div
                      data-rd80d4e81={""}
                      className={classes("markdown-body")}
                    >
                      <MarkdownViewer
                        data-rd80d4e81={""}
                        content={_ctx.userCard}
                      ></MarkdownViewer>
                    </div>
                  </section>
                ) : null}
                <section data-rd80d4e81={""} className={classes("mb-8")}>
                  <div
                    data-rd80d4e81={""}
                    className={classes(
                      "flex items-center justify-between mb-4 pb-3 border-b-2 border-blue-500",
                    )}
                  >
                    <div
                      data-rd80d4e81={""}
                      className={classes("flex items-center gap-2")}
                    >
                      <div
                        data-rd80d4e81={""}
                        className={classes(
                          "i-carbon-model text-blue-500 text-xl md:text-2xl",
                        )}
                      ></div>
                      <h2
                        data-rd80d4e81={""}
                        className={classes("text-xl md:text-2xl font-bold")}
                      >
                        {"Models"}
                      </h2>
                    </div>
                    <ElTag data-rd80d4e81={""} type={"info"} size={"large"}>
                      {display(_ctx.getCount("model"))}
                    </ElTag>
                  </div>
                  {_ctx.getCount("model") > 0 ? (
                    <div data-rd80d4e81={""} className={classes("space-y-4")}>
                      <div
                        data-rd80d4e81={""}
                        className={classes(
                          "grid grid-cols-1 sm:grid-cols-2 gap-4",
                        )}
                      >
                        <>
                          {each(
                            _ctx.displayedRepos("model"),
                            (repo, ___index) => (
                              <div
                                data-rd80d4e81={""}
                                key={repo.id}
                                className={classes(
                                  "card hover:shadow-md transition-shadow cursor-pointer",
                                )}
                                onClick={(_$event) => {
                                  _ctx.goToRepo("model", repo);
                                }}
                              >
                                <div
                                  data-rd80d4e81={""}
                                  className={classes(
                                    "flex items-start gap-2 mb-2",
                                  )}
                                >
                                  <div
                                    data-rd80d4e81={""}
                                    className={classes(
                                      "i-carbon-model text-blue-500 text-xl flex-shrink-0",
                                    )}
                                  ></div>
                                  <div
                                    data-rd80d4e81={""}
                                    className={classes("flex-1 min-w-0")}
                                  >
                                    <h3
                                      data-rd80d4e81={""}
                                      className={classes(
                                        "font-semibold text-blue-600 dark:text-blue-400 hover:underline truncate",
                                      )}
                                    >
                                      {display(repo.id)}
                                    </h3>
                                    <div
                                      data-rd80d4e81={""}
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
                                    data-rd80d4e81={""}
                                    className={classes(
                                      "flex gap-1 mb-2 flex-wrap",
                                    )}
                                  >
                                    <>
                                      {each(
                                        repo.tags.slice(0, 2),
                                        (tag, ___index) => (
                                          <ElTag
                                            data-rd80d4e81={""}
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
                                    data-rd80d4e81={""}
                                    className={classes("mb-2")}
                                  >
                                    <ElButton
                                      data-rd80d4e81={""}
                                      size={"small"}
                                      type={"primary"}
                                      plain={true}
                                      onClick={withEvent(
                                        (_$event) => {
                                          _ctx.openExternalRepo(repo, "model");
                                        },
                                        ["stop"],
                                      )}
                                    >
                                      <div
                                        data-rd80d4e81={""}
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
                                  data-rd80d4e81={""}
                                  className={classes(
                                    "flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400",
                                  )}
                                >
                                  <div
                                    data-rd80d4e81={""}
                                    className={classes(
                                      "flex items-center gap-1",
                                    )}
                                  >
                                    <div
                                      data-rd80d4e81={""}
                                      className={classes("i-carbon-download")}
                                    ></div>

                                    {display(repo.downloads || 0)}
                                  </div>
                                  <div
                                    data-rd80d4e81={""}
                                    className={classes(
                                      "flex items-center gap-1",
                                    )}
                                  >
                                    <div
                                      data-rd80d4e81={""}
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
                      <RouterLink
                        data-rd80d4e81={""}
                        to={`/${_ctx.username}/models`}
                        className={classes("block mt-4")}
                      >
                        {_ctx.hasMoreRepos("model") ? (
                          <ElButton
                            data-rd80d4e81={""}
                            className={classes("w-full")}
                          >
                            {" Show all "}
                            {display(_ctx.getCount("model"))}
                            {" models → "}
                          </ElButton>
                        ) : null}
                      </RouterLink>
                    </div>
                  ) : (
                    <div
                      data-rd80d4e81={""}
                      className={classes(
                        "text-center py-12 text-gray-500 dark:text-gray-400",
                      )}
                    >
                      <div
                        data-rd80d4e81={""}
                        className={classes(
                          "i-carbon-document-blank text-6xl mb-4 inline-block",
                        )}
                      ></div>
                      <p data-rd80d4e81={""}>{"No models yet"}</p>
                    </div>
                  )}
                </section>
                <section data-rd80d4e81={""} className={classes("mb-8")}>
                  <div
                    data-rd80d4e81={""}
                    className={classes(
                      "flex items-center justify-between mb-4 pb-3 border-b-2 border-green-500",
                    )}
                  >
                    <div
                      data-rd80d4e81={""}
                      className={classes("flex items-center gap-2")}
                    >
                      <div
                        data-rd80d4e81={""}
                        className={classes(
                          "i-carbon-data-table text-green-500 text-xl md:text-2xl",
                        )}
                      ></div>
                      <h2
                        data-rd80d4e81={""}
                        className={classes("text-xl md:text-2xl font-bold")}
                      >
                        {"Datasets"}
                      </h2>
                    </div>
                    <ElTag data-rd80d4e81={""} type={"success"} size={"large"}>
                      {display(_ctx.getCount("dataset"))}
                    </ElTag>
                  </div>
                  {_ctx.getCount("dataset") > 0 ? (
                    <div data-rd80d4e81={""} className={classes("space-y-4")}>
                      <div
                        data-rd80d4e81={""}
                        className={classes(
                          "grid grid-cols-1 sm:grid-cols-2 gap-4",
                        )}
                      >
                        <>
                          {each(
                            _ctx.displayedRepos("dataset"),
                            (repo, ___index) => (
                              <div
                                data-rd80d4e81={""}
                                key={repo.id}
                                className={classes(
                                  "card hover:shadow-md transition-shadow cursor-pointer",
                                )}
                                onClick={(_$event) => {
                                  _ctx.goToRepo("dataset", repo);
                                }}
                              >
                                <div
                                  data-rd80d4e81={""}
                                  className={classes(
                                    "flex items-start gap-2 mb-2",
                                  )}
                                >
                                  <div
                                    data-rd80d4e81={""}
                                    className={classes(
                                      "i-carbon-data-table text-green-500 text-xl flex-shrink-0",
                                    )}
                                  ></div>
                                  <div
                                    data-rd80d4e81={""}
                                    className={classes("flex-1 min-w-0")}
                                  >
                                    <h3
                                      data-rd80d4e81={""}
                                      className={classes(
                                        "font-semibold text-green-600 dark:text-green-400 hover:underline truncate",
                                      )}
                                    >
                                      {display(repo.id)}
                                    </h3>
                                    <div
                                      data-rd80d4e81={""}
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
                                    data-rd80d4e81={""}
                                    className={classes(
                                      "flex gap-1 mb-2 flex-wrap",
                                    )}
                                  >
                                    <>
                                      {each(
                                        repo.tags.slice(0, 2),
                                        (tag, ___index) => (
                                          <ElTag
                                            data-rd80d4e81={""}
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
                                    data-rd80d4e81={""}
                                    className={classes("mb-2")}
                                  >
                                    <ElButton
                                      data-rd80d4e81={""}
                                      size={"small"}
                                      type={"primary"}
                                      plain={true}
                                      onClick={withEvent(
                                        (_$event) => {
                                          _ctx.openExternalRepo(
                                            repo,
                                            "dataset",
                                          );
                                        },
                                        ["stop"],
                                      )}
                                    >
                                      <div
                                        data-rd80d4e81={""}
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
                                  data-rd80d4e81={""}
                                  className={classes(
                                    "flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400",
                                  )}
                                >
                                  <div
                                    data-rd80d4e81={""}
                                    className={classes(
                                      "flex items-center gap-1",
                                    )}
                                  >
                                    <div
                                      data-rd80d4e81={""}
                                      className={classes("i-carbon-download")}
                                    ></div>

                                    {display(repo.downloads || 0)}
                                  </div>
                                  <div
                                    data-rd80d4e81={""}
                                    className={classes(
                                      "flex items-center gap-1",
                                    )}
                                  >
                                    <div
                                      data-rd80d4e81={""}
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
                      <RouterLink
                        data-rd80d4e81={""}
                        to={`/${_ctx.username}/datasets`}
                        className={classes("block mt-4")}
                      >
                        {_ctx.hasMoreRepos("dataset") ? (
                          <ElButton
                            data-rd80d4e81={""}
                            className={classes("w-full")}
                          >
                            {" Show all "}
                            {display(_ctx.getCount("dataset"))}
                            {" datasets → "}
                          </ElButton>
                        ) : null}
                      </RouterLink>
                    </div>
                  ) : (
                    <div
                      data-rd80d4e81={""}
                      className={classes(
                        "text-center py-12 text-gray-500 dark:text-gray-400",
                      )}
                    >
                      <div
                        data-rd80d4e81={""}
                        className={classes(
                          "i-carbon-document-blank text-6xl mb-4 inline-block",
                        )}
                      ></div>
                      <p data-rd80d4e81={""}>{"No datasets yet"}</p>
                    </div>
                  )}
                </section>
                <section data-rd80d4e81={""}>
                  <div
                    data-rd80d4e81={""}
                    className={classes(
                      "flex items-center justify-between mb-4 pb-3 border-b-2 border-purple-500",
                    )}
                  >
                    <div
                      data-rd80d4e81={""}
                      className={classes("flex items-center gap-2")}
                    >
                      <div
                        data-rd80d4e81={""}
                        className={classes(
                          "i-carbon-application text-purple-500 text-xl md:text-2xl",
                        )}
                      ></div>
                      <h2
                        data-rd80d4e81={""}
                        className={classes("text-xl md:text-2xl font-bold")}
                      >
                        {"Spaces"}
                      </h2>
                    </div>
                    <ElTag data-rd80d4e81={""} type={"warning"} size={"large"}>
                      {display(_ctx.getCount("space"))}
                    </ElTag>
                  </div>
                  {_ctx.getCount("space") > 0 ? (
                    <div data-rd80d4e81={""} className={classes("space-y-4")}>
                      <div
                        data-rd80d4e81={""}
                        className={classes(
                          "grid grid-cols-1 sm:grid-cols-2 gap-4",
                        )}
                      >
                        <>
                          {each(
                            _ctx.displayedRepos("space"),
                            (repo, ___index) => (
                              <div
                                data-rd80d4e81={""}
                                key={repo.id}
                                className={classes(
                                  "card hover:shadow-md transition-shadow cursor-pointer",
                                )}
                                onClick={(_$event) => {
                                  _ctx.goToRepo("space", repo);
                                }}
                              >
                                <div
                                  data-rd80d4e81={""}
                                  className={classes(
                                    "flex items-start gap-2 mb-2",
                                  )}
                                >
                                  <div
                                    data-rd80d4e81={""}
                                    className={classes(
                                      "i-carbon-application text-purple-500 text-xl flex-shrink-0",
                                    )}
                                  ></div>
                                  <div
                                    data-rd80d4e81={""}
                                    className={classes("flex-1 min-w-0")}
                                  >
                                    <h3
                                      data-rd80d4e81={""}
                                      className={classes(
                                        "font-semibold text-purple-600 dark:text-purple-400 hover:underline truncate",
                                      )}
                                    >
                                      {display(repo.id)}
                                    </h3>
                                    <div
                                      data-rd80d4e81={""}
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
                                    data-rd80d4e81={""}
                                    className={classes(
                                      "flex gap-1 mb-2 flex-wrap",
                                    )}
                                  >
                                    <>
                                      {each(
                                        repo.tags.slice(0, 2),
                                        (tag, ___index) => (
                                          <ElTag
                                            data-rd80d4e81={""}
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
                                    data-rd80d4e81={""}
                                    className={classes("mb-2")}
                                  >
                                    <ElButton
                                      data-rd80d4e81={""}
                                      size={"small"}
                                      type={"primary"}
                                      plain={true}
                                      onClick={withEvent(
                                        (_$event) => {
                                          _ctx.openExternalRepo(repo, "space");
                                        },
                                        ["stop"],
                                      )}
                                    >
                                      <div
                                        data-rd80d4e81={""}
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
                                  data-rd80d4e81={""}
                                  className={classes(
                                    "flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400",
                                  )}
                                >
                                  <div
                                    data-rd80d4e81={""}
                                    className={classes(
                                      "flex items-center gap-1",
                                    )}
                                  >
                                    <div
                                      data-rd80d4e81={""}
                                      className={classes("i-carbon-download")}
                                    ></div>

                                    {display(repo.downloads || 0)}
                                  </div>
                                  <div
                                    data-rd80d4e81={""}
                                    className={classes(
                                      "flex items-center gap-1",
                                    )}
                                  >
                                    <div
                                      data-rd80d4e81={""}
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
                      <RouterLink
                        data-rd80d4e81={""}
                        to={`/${_ctx.username}/spaces`}
                        className={classes("block mt-4")}
                      >
                        {_ctx.hasMoreRepos("space") ? (
                          <ElButton
                            data-rd80d4e81={""}
                            className={classes("w-full")}
                          >
                            {" Show all "}
                            {display(_ctx.getCount("space"))}
                            {" spaces → "}
                          </ElButton>
                        ) : null}
                      </RouterLink>
                    </div>
                  ) : (
                    <div
                      data-rd80d4e81={""}
                      className={classes(
                        "text-center py-12 text-gray-500 dark:text-gray-400",
                      )}
                    >
                      <div
                        data-rd80d4e81={""}
                        className={classes(
                          "i-carbon-document-blank text-6xl mb-4 inline-block",
                        )}
                      ></div>
                      <p data-rd80d4e81={""}>{"No spaces yet"}</p>
                    </div>
                  )}
                </section>
              </main>
            </div>
          </div>
        )}
      </div>
    </>
  );
});

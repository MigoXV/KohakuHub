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
const { ElButton, ElTag, ElProgress } = UI;
import { repoAPI, orgAPI, settingsAPI } from "@/utils/api";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import MarkdownViewer from "@/components/common/MarkdownViewer.jsx";
import SocialLinks from "@/components/profile/SocialLinks.jsx";
import axios from "axios";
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
  const orgname = derived(() => route.params.orgname);
  const loading = cell(true);
  const orgInfo = cell(null);
  const profileInfo = cell(null);
  const members = cell([]);
  const repos = cell({
    model: [],
    dataset: [],
    space: [],
  });
  const orgCard = cell("");
  const quotaInfo = cell(null);
  const userRole = cell(null);
  const hasAvatar = cell(true); // Assume avatar exists, will be set to false on error
  const orgNotFound = cell(false);
  const MAX_DISPLAYED = 6; // 2 per row × 3 rows

  // External org detection
  const isExternalOrg = derived(() => {
    return orgInfo.value?._source && orgInfo.value._source !== "local";
  });
  const externalSourceName = derived(() => {
    return orgInfo.value?._source || "external source";
  });
  const externalSourceUrl = derived(() => {
    return orgInfo.value?._source_url || "";
  });
  const hasPartialProfile = derived(() => {
    return orgInfo.value?._partial === true;
  });
  const externalAvatarUrl = derived(() => {
    return orgInfo.value?._avatar_url;
  });
  const isAdmin = derived(() => {
    return userRole.value && ["admin", "super-admin"].includes(userRole.value);
  });
  function getCount(type) {
    return repos.value[type]?.length || 0;
  }
  function displayedRepos(type) {
    return (repos.value[type] || []).slice(0, MAX_DISPLAYED);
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
  function goToUser(username) {
    router.push(`/${username}`);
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
  async function loadOrgInfo() {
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
      return true;
    } catch (err) {
      console.error("Failed to load repos:", err);
      repos.value = {
        model: [],
        dataset: [],
        space: [],
      };
      return true; // Continue on error
    }
  }
  async function loadOrgCard() {
    try {
      // Try to fetch README from OrgName/OrgName space repo
      const url = `/spaces/${orgname.value}/${orgname.value}/resolve/main/README.md`;
      const response = await axios.get(url);
      orgCard.value = response.data;
    } catch {
      // No org card available - this is fine
      orgCard.value = "";
    }
  }
  async function loadQuotaInfo() {
    try {
      const response = await axios.get(`/api/quota/${orgname.value}/public`, {
        withCredentials: true,
      });
      quotaInfo.value = response.data;
    } catch (err) {
      console.error("Failed to load quota info:", err);
      // Don't show error to user - quota info is optional
      quotaInfo.value = null;
    }
  }
  async function loadProfileInfo() {
    try {
      const { data } = await settingsAPI.getOrgProfile(orgname.value);
      profileInfo.value = data;
    } catch (err) {
      console.error("Failed to load profile info:", err);
      // Profile info is optional
      profileInfo.value = null;
    }
  }
  async function checkUserRole() {
    try {
      const { data } = await settingsAPI.whoamiV2();
      const org = data.orgs?.find((o) => o.name === orgname.value);
      userRole.value = org?.roleInOrg || org?.role || null;
    } catch {
      // Not logged in or error - user is not a member
      userRole.value = null;
    }
  }
  __life.onMount(async () => {
    try {
      loading.value = true;

      // Load org info first to check if it exists (with fallback)
      const orgExists = await loadOrgInfo();
      if (!orgExists) {
        // Organization not found - stop loading other data
        return;
      }

      // Organization exists - load repos and other data
      await loadRepos();

      // Load other data in parallel
      checkUserRole();
      loadProfileInfo();
      loadMembers();
      loadOrgCard();
      loadQuotaInfo();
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
      get loading() {
        return loading;
      },
      get orgInfo() {
        return orgInfo;
      },
      get profileInfo() {
        return profileInfo;
      },
      get members() {
        return members;
      },
      get repos() {
        return repos;
      },
      get orgCard() {
        return orgCard;
      },
      get quotaInfo() {
        return quotaInfo;
      },
      get userRole() {
        return userRole;
      },
      get hasAvatar() {
        return hasAvatar;
      },
      get orgNotFound() {
        return orgNotFound;
      },
      get MAX_DISPLAYED() {
        return MAX_DISPLAYED;
      },
      get isExternalOrg() {
        return isExternalOrg;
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
      get isAdmin() {
        return isAdmin;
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
      get goToUser() {
        return goToUser;
      },
      get openExternalRepo() {
        return openExternalRepo;
      },
      get loadOrgInfo() {
        return loadOrgInfo;
      },
      get loadMembers() {
        return loadMembers;
      },
      get loadRepos() {
        return loadRepos;
      },
      get loadOrgCard() {
        return loadOrgCard;
      },
      get loadQuotaInfo() {
        return loadQuotaInfo;
      },
      get loadProfileInfo() {
        return loadProfileInfo;
      },
      get checkUserRole() {
        return checkUserRole;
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
      get dayjs() {
        return dayjs;
      },
      get relativeTime() {
        return relativeTime;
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
      <div data-r2e784005={""} className={classes("container-main")}>
        {_ctx.loading ? (
          <div data-r2e784005={""} className={classes("text-center py-20")}>
            <div
              data-r2e784005={""}
              className={classes(
                "inline-block animate-spin rounded-full h-16 w-16 border-4 border-gray-300 border-t-blue-600 mb-4",
              )}
            ></div>
            <p
              data-r2e784005={""}
              className={classes("text-xl text-gray-600 dark:text-gray-400")}
            >
              {" Loading organization... "}
            </p>
          </div>
        ) : _ctx.orgNotFound ? (
          <div data-r2e784005={""} className={classes("text-center py-20")}>
            <div
              data-r2e784005={""}
              className={classes(
                "i-carbon-group text-8xl text-gray-300 dark:text-gray-600 mb-6 inline-block",
              )}
            ></div>
            <h1
              data-r2e784005={""}
              className={classes("text-4xl font-bold mb-4")}
            >
              {"Organization Not Found"}
            </h1>
            <p
              data-r2e784005={""}
              className={classes(
                "text-xl text-gray-600 dark:text-gray-400 mb-8",
              )}
            >
              {' The organization "'}
              <span
                data-r2e784005={""}
                className={classes(
                  "font-mono text-blue-600 dark:text-blue-400",
                )}
              >
                {display(_ctx.orgname)}
              </span>
              {'" does not exist. '}
            </p>
            <ElButton
              data-r2e784005={""}
              type={"primary"}
              onClick={(_$event) => {
                _ctx.$router.push("/");
              }}
            >
              <div
                data-r2e784005={""}
                className={classes("i-carbon-home mr-2")}
              ></div>
              {" Go to Homepage "}
            </ElButton>
          </div>
        ) : (
          <div data-r2e784005={""}>
            {_ctx.isAdmin && !_ctx.isExternalOrg ? (
              <div
                data-r2e784005={""}
                className={classes("flex items-center justify-end mb-4")}
              >
                <ElButton
                  data-r2e784005={""}
                  type={"primary"}
                  size={"small"}
                  onClick={(_$event) => {
                    _ctx.$router.push(
                      `/organizations/${_ctx.orgname}/settings`,
                    );
                  }}
                >
                  <div
                    data-r2e784005={""}
                    className={classes("i-carbon-settings mr-1")}
                  ></div>
                  {" Organization Settings "}
                </ElButton>
              </div>
            ) : null}
            <div
              data-r2e784005={""}
              className={classes(
                "grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6",
              )}
            >
              <aside
                data-r2e784005={""}
                className={classes(
                  "space-y-4 lg:sticky lg:top-20 lg:self-start",
                )}
              >
                <div data-r2e784005={""} className={classes("card")}>
                  <div
                    data-r2e784005={""}
                    className={classes("flex items-center gap-3 mb-4")}
                  >
                    {_ctx.hasAvatar ? (
                      <img
                        data-r2e784005={""}
                        src={`/api/organizations/${_ctx.orgname}/avatar?t=${Date.now()}`}
                        alt={`${_ctx.orgname} avatar`}
                        className={classes(
                          "w-20 h-20 rounded-full object-cover",
                        )}
                        onError={(_$event) => {
                          _ctx.hasAvatar = false;
                        }}
                      />
                    ) : (
                      <div
                        data-r2e784005={""}
                        className={classes(
                          "i-carbon-group text-5xl text-gray-400",
                        )}
                      ></div>
                    )}
                    <div data-r2e784005={""}>
                      <h2
                        data-r2e784005={""}
                        className={classes("text-xl font-bold")}
                      >
                        {display(_ctx.orgname)}
                      </h2>
                      <p
                        data-r2e784005={""}
                        className={classes(
                          "text-sm text-gray-600 dark:text-gray-400",
                        )}
                      >
                        {" Organization "}
                      </p>
                      {_ctx.isExternalOrg ? (
                        <ElTag
                          data-r2e784005={""}
                          size={"small"}
                          type={"info"}
                          className={classes("mt-1")}
                        >
                          <div
                            data-r2e784005={""}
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
                      data-r2e784005={""}
                      className={classes("space-y-3 text-sm")}
                    >
                      {_ctx.profileInfo.description ? (
                        <p
                          data-r2e784005={""}
                          className={classes(
                            "text-gray-700 dark:text-gray-300",
                          )}
                        >
                          {display(_ctx.profileInfo.description)}
                        </p>
                      ) : null}
                      {_ctx.profileInfo.bio ? (
                        <p
                          data-r2e784005={""}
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
                          data-r2e784005={""}
                          className={classes("flex gap-3")}
                        >
                          <div
                            data-r2e784005={""}
                            className={classes(
                              "flex flex-col gap-2 w-10% min-w-8",
                            )}
                          >
                            {_ctx.profileInfo.website ? (
                              <div
                                data-r2e784005={""}
                                className={classes(
                                  "flex items-center justify-center h-6",
                                )}
                              >
                                <div
                                  data-r2e784005={""}
                                  className={classes(
                                    "i-carbon-link w-4 h-4 text-gray-600 dark:text-gray-400",
                                  )}
                                ></div>
                              </div>
                            ) : null}
                            {_ctx.profileInfo.social_media?.twitter_x ? (
                              <div
                                data-r2e784005={""}
                                className={classes(
                                  "flex items-center justify-center h-6",
                                )}
                              >
                                <div
                                  data-r2e784005={""}
                                  className={classes(
                                    "i-carbon-logo-x w-4 h-4 text-gray-600 dark:text-gray-400",
                                  )}
                                ></div>
                              </div>
                            ) : null}
                            {_ctx.profileInfo.social_media?.threads ? (
                              <div
                                data-r2e784005={""}
                                className={classes(
                                  "flex items-center justify-center h-6",
                                )}
                              >
                                <div
                                  data-r2e784005={""}
                                  className={classes(
                                    "i-carbon-logo-instagram w-4 h-4 text-gray-600 dark:text-gray-400",
                                  )}
                                ></div>
                              </div>
                            ) : null}
                            {_ctx.profileInfo.social_media?.github ? (
                              <div
                                data-r2e784005={""}
                                className={classes(
                                  "flex items-center justify-center h-6",
                                )}
                              >
                                <div
                                  data-r2e784005={""}
                                  className={classes(
                                    "i-carbon-logo-github w-4 h-4 text-gray-600 dark:text-gray-400",
                                  )}
                                ></div>
                              </div>
                            ) : null}
                            {_ctx.profileInfo.social_media?.huggingface ? (
                              <div
                                data-r2e784005={""}
                                className={classes(
                                  "flex items-center justify-center h-6",
                                )}
                              >
                                <span
                                  data-r2e784005={""}
                                  className={classes("text-base")}
                                >
                                  {"🤗"}
                                </span>
                              </div>
                            ) : null}
                          </div>
                          <div
                            data-r2e784005={""}
                            className={classes("flex flex-col gap-2 flex-1")}
                          >
                            {_ctx.profileInfo.website ? (
                              <a
                                data-r2e784005={""}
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
                                data-r2e784005={""}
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
                                data-r2e784005={""}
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
                                data-r2e784005={""}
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
                                data-r2e784005={""}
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
                        data-r2e784005={""}
                        className={classes(
                          "flex items-center gap-2 text-gray-600 dark:text-gray-400 pt-2 border-t",
                        )}
                      >
                        <div
                          data-r2e784005={""}
                          className={classes("i-carbon-calendar")}
                        ></div>
                        {" Created "}
                        {display(_ctx.formatDate(_ctx.profileInfo.created_at))}
                      </div>
                      <div
                        data-r2e784005={""}
                        className={classes(
                          "flex items-center gap-2 text-gray-600 dark:text-gray-400",
                        )}
                      >
                        <div
                          data-r2e784005={""}
                          className={classes("i-carbon-user-multiple")}
                        ></div>

                        {display(
                          _ctx.profileInfo.member_count || _ctx.members.length,
                        )}
                        {" member"}
                        {display(
                          (_ctx.profileInfo.member_count ||
                            _ctx.members.length) !== 1
                            ? "s"
                            : "",
                        )}
                      </div>
                    </div>
                  ) : null}
                </div>
                <div data-r2e784005={""} className={classes("card")}>
                  <h3
                    data-r2e784005={""}
                    className={classes(
                      "font-semibold mb-3 flex items-center gap-2",
                    )}
                  >
                    <div
                      data-r2e784005={""}
                      className={classes("i-carbon-user-multiple")}
                    ></div>
                    {" Members "}
                    <span
                      data-r2e784005={""}
                      className={classes("text-sm text-gray-500")}
                    >
                      {"("}
                      {display(_ctx.members.length || 0)}
                      {")"}
                    </span>
                  </h3>
                  {_ctx.members.length > 0 ? (
                    <div data-r2e784005={""} className={classes("space-y-2")}>
                      <>
                        {each(
                          _ctx.members,
                          (member, ___index) => (
                            <div
                              data-r2e784005={""}
                              key={member.user}
                              className={classes(
                                "flex items-center gap-2 p-2 rounded hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors cursor-pointer",
                              )}
                              onClick={(_$event) => {
                                _ctx.goToUser(member.user);
                              }}
                            >
                              <img
                                data-r2e784005={""}
                                src={`/api/users/${member.user}/avatar?t=${Date.now()}`}
                                alt={`${member.user} avatar`}
                                className={classes(
                                  "w-8 h-8 rounded-full object-cover border border-gray-300 dark:border-gray-600",
                                )}
                                onError={(_$event) => {
                                  (e) => {
                                    e.target.style.display = "none";
                                    e.target.nextElementSibling.style.display =
                                      "block";
                                  };
                                }}
                              />
                              <div
                                data-r2e784005={""}
                                className={classes(
                                  "i-carbon-user-avatar text-2xl text-gray-400",
                                )}
                                style={styleObject("display: none")}
                              ></div>
                              <div
                                data-r2e784005={""}
                                className={classes("flex-1 min-w-0")}
                              >
                                <div
                                  data-r2e784005={""}
                                  className={classes(
                                    "text-sm font-medium truncate",
                                  )}
                                >
                                  {display(member.user)}
                                </div>
                                <div
                                  data-r2e784005={""}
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
                      data-r2e784005={""}
                      className={classes(
                        "text-center py-4 text-sm text-gray-500 dark:text-gray-400",
                      )}
                    >
                      {" No members yet "}
                    </div>
                  )}
                </div>
                {_ctx.quotaInfo ? (
                  <div data-r2e784005={""} className={classes("card")}>
                    <h3
                      data-r2e784005={""}
                      className={classes(
                        "font-semibold mb-3 flex items-center gap-2",
                      )}
                    >
                      <div
                        data-r2e784005={""}
                        className={classes("i-carbon-data-base text-gray-500")}
                      ></div>
                      {" Storage Usage "}
                    </h3>
                    <div data-r2e784005={""} className={classes("mb-4")}>
                      <div
                        data-r2e784005={""}
                        className={classes(
                          "flex justify-between items-center mb-1",
                        )}
                      >
                        <span
                          data-r2e784005={""}
                          className={classes(
                            "text-sm text-gray-600 dark:text-gray-400",
                          )}
                        >
                          {"Public"}
                        </span>
                        <span
                          data-r2e784005={""}
                          className={classes("text-sm font-mono")}
                        >
                          {display(
                            _ctx.formatBytes(_ctx.quotaInfo.public_used_bytes),
                          )}

                          {_ctx.quotaInfo.public_quota_bytes !== null ? (
                            <span
                              data-r2e784005={""}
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
                              data-r2e784005={""}
                              className={classes("text-gray-400")}
                            >
                              {"/ Unlimited"}
                            </span>
                          )}
                        </span>
                      </div>
                      {_ctx.quotaInfo.public_quota_bytes !== null ? (
                        <ElProgress
                          data-r2e784005={""}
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
                          data-r2e784005={""}
                          className={classes(
                            "h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full",
                          )}
                        ></div>
                      )}
                    </div>
                    {_ctx.quotaInfo.can_see_private ? (
                      <div data-r2e784005={""} className={classes("mb-2")}>
                        <div
                          data-r2e784005={""}
                          className={classes(
                            "flex justify-between items-center mb-1",
                          )}
                        >
                          <span
                            data-r2e784005={""}
                            className={classes(
                              "text-sm text-gray-600 dark:text-gray-400",
                            )}
                          >
                            {"Private"}
                          </span>
                          <span
                            data-r2e784005={""}
                            className={classes("text-sm font-mono")}
                          >
                            {display(
                              _ctx.formatBytes(
                                _ctx.quotaInfo.private_used_bytes,
                              ),
                            )}

                            {_ctx.quotaInfo.private_quota_bytes !== null ? (
                              <span
                                data-r2e784005={""}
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
                                data-r2e784005={""}
                                className={classes("text-gray-400")}
                              >
                                {"/ Unlimited"}
                              </span>
                            )}
                          </span>
                        </div>
                        {_ctx.quotaInfo.private_quota_bytes !== null ? (
                          <ElProgress
                            data-r2e784005={""}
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
                            data-r2e784005={""}
                            className={classes(
                              "h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full",
                            )}
                          ></div>
                        )}
                      </div>
                    ) : null}
                    <div
                      data-r2e784005={""}
                      className={classes(
                        "pt-2 border-t border-gray-200 dark:border-gray-700",
                      )}
                    >
                      <div
                        data-r2e784005={""}
                        className={classes("flex justify-between items-center")}
                      >
                        <span
                          data-r2e784005={""}
                          className={classes("text-sm font-semibold")}
                        >
                          {"Total"}
                        </span>
                        <span
                          data-r2e784005={""}
                          className={classes("text-sm font-mono font-semibold")}
                        >
                          {display(
                            _ctx.formatBytes(_ctx.quotaInfo.total_used_bytes),
                          )}
                        </span>
                      </div>
                    </div>
                    {_ctx.quotaInfo.can_see_private ? (
                      <div data-r2e784005={""} className={classes("mt-4")}>
                        <ElButton
                          data-r2e784005={""}
                          size={"small"}
                          onClick={(_$event) => {
                            _ctx.$router.push(
                              `/organizations/${_ctx.orgname}/storage`,
                            );
                          }}
                          className={classes("w-full")}
                        >
                          <div
                            data-r2e784005={""}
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
                <div data-r2e784005={""} className={classes("card")}>
                  <h3
                    data-r2e784005={""}
                    className={classes("font-semibold mb-3")}
                  >
                    {"Repositories"}
                  </h3>
                  <div data-r2e784005={""} className={classes("space-y-1")}>
                    <RouterLink
                      data-r2e784005={""}
                      to={`/organizations/${_ctx.orgname}`}
                      className={classes([
                        "flex items-center justify-between px-3 py-2 rounded cursor-pointer transition-colors block",
                        "bg-gray-100 dark:bg-gray-700",
                      ])}
                    >
                      <div
                        data-r2e784005={""}
                        className={classes("flex items-center gap-2 text-sm")}
                      >
                        <div
                          data-r2e784005={""}
                          className={classes(
                            "i-carbon-grid text-gray-500 dark:text-gray-400",
                          )}
                        ></div>
                        <span
                          data-r2e784005={""}
                          className={classes("font-semibold")}
                        >
                          {"Overview"}
                        </span>
                      </div>
                    </RouterLink>
                    <RouterLink
                      data-r2e784005={""}
                      to={`/organizations/${_ctx.orgname}/models`}
                      className={classes([
                        "flex items-center justify-between px-3 py-2 rounded cursor-pointer transition-colors block",
                        "hover:bg-gray-100 dark:hover:bg-gray-700",
                      ])}
                    >
                      <div
                        data-r2e784005={""}
                        className={classes("flex items-center gap-2 text-sm")}
                      >
                        <div
                          data-r2e784005={""}
                          className={classes("i-carbon-model text-blue-500")}
                        ></div>
                        <span data-r2e784005={""}>{"Models"}</span>
                      </div>
                      <span
                        data-r2e784005={""}
                        className={classes(
                          "text-sm font-semibold text-gray-600 dark:text-gray-400",
                        )}
                      >
                        {display(_ctx.getCount("model"))}
                      </span>
                    </RouterLink>
                    <RouterLink
                      data-r2e784005={""}
                      to={`/organizations/${_ctx.orgname}/datasets`}
                      className={classes([
                        "flex items-center justify-between px-3 py-2 rounded cursor-pointer transition-colors block",
                        "hover:bg-gray-100 dark:hover:bg-gray-700",
                      ])}
                    >
                      <div
                        data-r2e784005={""}
                        className={classes("flex items-center gap-2 text-sm")}
                      >
                        <div
                          data-r2e784005={""}
                          className={classes(
                            "i-carbon-data-table text-green-500",
                          )}
                        ></div>
                        <span data-r2e784005={""}>{"Datasets"}</span>
                      </div>
                      <span
                        data-r2e784005={""}
                        className={classes(
                          "text-sm font-semibold text-gray-600 dark:text-gray-400",
                        )}
                      >
                        {display(_ctx.getCount("dataset"))}
                      </span>
                    </RouterLink>
                    <RouterLink
                      data-r2e784005={""}
                      to={`/organizations/${_ctx.orgname}/spaces`}
                      className={classes([
                        "flex items-center justify-between px-3 py-2 rounded cursor-pointer transition-colors block",
                        "hover:bg-gray-100 dark:hover:bg-gray-700",
                      ])}
                    >
                      <div
                        data-r2e784005={""}
                        className={classes("flex items-center gap-2 text-sm")}
                      >
                        <div
                          data-r2e784005={""}
                          className={classes(
                            "i-carbon-application text-purple-500",
                          )}
                        ></div>
                        <span data-r2e784005={""}>{"Spaces"}</span>
                      </div>
                      <span
                        data-r2e784005={""}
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
              <main data-r2e784005={""} className={classes("space-y-8")}>
                {_ctx.orgCard ? (
                  <section data-r2e784005={""} className={classes("card")}>
                    <div
                      data-r2e784005={""}
                      className={classes("markdown-body")}
                    >
                      <MarkdownViewer
                        data-r2e784005={""}
                        content={_ctx.orgCard}
                      ></MarkdownViewer>
                    </div>
                  </section>
                ) : null}
                <section data-r2e784005={""} className={classes("mb-8")}>
                  <div
                    data-r2e784005={""}
                    className={classes(
                      "flex items-center justify-between mb-4 pb-3 border-b-2 border-blue-500",
                    )}
                  >
                    <div
                      data-r2e784005={""}
                      className={classes("flex items-center gap-2")}
                    >
                      <div
                        data-r2e784005={""}
                        className={classes(
                          "i-carbon-model text-blue-500 text-xl md:text-2xl",
                        )}
                      ></div>
                      <h2
                        data-r2e784005={""}
                        className={classes("text-xl md:text-2xl font-bold")}
                      >
                        {"Models"}
                      </h2>
                    </div>
                    <ElTag data-r2e784005={""} type={"info"} size={"large"}>
                      {display(_ctx.getCount("model"))}
                    </ElTag>
                  </div>
                  {_ctx.getCount("model") > 0 ? (
                    <div data-r2e784005={""} className={classes("space-y-4")}>
                      <div
                        data-r2e784005={""}
                        className={classes(
                          "grid grid-cols-1 sm:grid-cols-2 gap-4",
                        )}
                      >
                        <>
                          {each(
                            _ctx.displayedRepos("model"),
                            (repo, ___index) => (
                              <div
                                data-r2e784005={""}
                                key={repo.id}
                                className={classes(
                                  "card hover:shadow-md transition-shadow cursor-pointer",
                                )}
                                onClick={(_$event) => {
                                  _ctx.goToRepo("model", repo);
                                }}
                              >
                                <div
                                  data-r2e784005={""}
                                  className={classes(
                                    "flex items-start gap-2 mb-2",
                                  )}
                                >
                                  <div
                                    data-r2e784005={""}
                                    className={classes(
                                      "i-carbon-model text-blue-500 text-xl flex-shrink-0",
                                    )}
                                  ></div>
                                  <div
                                    data-r2e784005={""}
                                    className={classes("flex-1 min-w-0")}
                                  >
                                    <h3
                                      data-r2e784005={""}
                                      className={classes(
                                        "font-semibold text-blue-600 dark:text-blue-400 hover:underline truncate",
                                      )}
                                    >
                                      {display(repo.id)}
                                    </h3>
                                    <div
                                      data-r2e784005={""}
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
                                    data-r2e784005={""}
                                    className={classes(
                                      "flex gap-1 mb-2 flex-wrap",
                                    )}
                                  >
                                    <>
                                      {each(
                                        repo.tags.slice(0, 2),
                                        (tag, ___index) => (
                                          <ElTag
                                            data-r2e784005={""}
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
                                    data-r2e784005={""}
                                    className={classes("mb-2")}
                                  >
                                    <ElButton
                                      data-r2e784005={""}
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
                                        data-r2e784005={""}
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
                                  data-r2e784005={""}
                                  className={classes(
                                    "flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400",
                                  )}
                                >
                                  <div
                                    data-r2e784005={""}
                                    className={classes(
                                      "flex items-center gap-1",
                                    )}
                                  >
                                    <div
                                      data-r2e784005={""}
                                      className={classes("i-carbon-download")}
                                    ></div>

                                    {display(repo.downloads || 0)}
                                  </div>
                                  <div
                                    data-r2e784005={""}
                                    className={classes(
                                      "flex items-center gap-1",
                                    )}
                                  >
                                    <div
                                      data-r2e784005={""}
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
                        data-r2e784005={""}
                        to={`/organizations/${_ctx.orgname}/models`}
                      >
                        {_ctx.hasMoreRepos("model") ? (
                          <ElButton
                            data-r2e784005={""}
                            className={classes("w-full")}
                          >
                            {" Show all "}
                            {display(_ctx.getCount("model"))}
                            {" models -> "}
                          </ElButton>
                        ) : null}
                      </RouterLink>
                    </div>
                  ) : (
                    <div
                      data-r2e784005={""}
                      className={classes(
                        "text-center py-12 text-gray-500 dark:text-gray-400",
                      )}
                    >
                      <div
                        data-r2e784005={""}
                        className={classes(
                          "i-carbon-document-blank text-6xl mb-4 inline-block",
                        )}
                      ></div>
                      <p data-r2e784005={""}>{"No models yet"}</p>
                    </div>
                  )}
                </section>
                <section data-r2e784005={""} className={classes("mb-8")}>
                  <div
                    data-r2e784005={""}
                    className={classes(
                      "flex items-center justify-between mb-4 pb-3 border-b-2 border-green-500",
                    )}
                  >
                    <div
                      data-r2e784005={""}
                      className={classes("flex items-center gap-2")}
                    >
                      <div
                        data-r2e784005={""}
                        className={classes(
                          "i-carbon-data-table text-green-500 text-xl md:text-2xl",
                        )}
                      ></div>
                      <h2
                        data-r2e784005={""}
                        className={classes("text-xl md:text-2xl font-bold")}
                      >
                        {"Datasets"}
                      </h2>
                    </div>
                    <ElTag data-r2e784005={""} type={"success"} size={"large"}>
                      {display(_ctx.getCount("dataset"))}
                    </ElTag>
                  </div>
                  {_ctx.getCount("dataset") > 0 ? (
                    <div data-r2e784005={""} className={classes("space-y-4")}>
                      <div
                        data-r2e784005={""}
                        className={classes(
                          "grid grid-cols-1 sm:grid-cols-2 gap-4",
                        )}
                      >
                        <>
                          {each(
                            _ctx.displayedRepos("dataset"),
                            (repo, ___index) => (
                              <div
                                data-r2e784005={""}
                                key={repo.id}
                                className={classes(
                                  "card hover:shadow-md transition-shadow cursor-pointer",
                                )}
                                onClick={(_$event) => {
                                  _ctx.goToRepo("dataset", repo);
                                }}
                              >
                                <div
                                  data-r2e784005={""}
                                  className={classes(
                                    "flex items-start gap-2 mb-2",
                                  )}
                                >
                                  <div
                                    data-r2e784005={""}
                                    className={classes(
                                      "i-carbon-data-table text-green-500 text-xl flex-shrink-0",
                                    )}
                                  ></div>
                                  <div
                                    data-r2e784005={""}
                                    className={classes("flex-1 min-w-0")}
                                  >
                                    <h3
                                      data-r2e784005={""}
                                      className={classes(
                                        "font-semibold text-green-600 dark:text-green-400 hover:underline truncate",
                                      )}
                                    >
                                      {display(repo.id)}
                                    </h3>
                                    <div
                                      data-r2e784005={""}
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
                                    data-r2e784005={""}
                                    className={classes(
                                      "flex gap-1 mb-2 flex-wrap",
                                    )}
                                  >
                                    <>
                                      {each(
                                        repo.tags.slice(0, 2),
                                        (tag, ___index) => (
                                          <ElTag
                                            data-r2e784005={""}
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
                                    data-r2e784005={""}
                                    className={classes("mb-2")}
                                  >
                                    <ElButton
                                      data-r2e784005={""}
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
                                        data-r2e784005={""}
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
                                  data-r2e784005={""}
                                  className={classes(
                                    "flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400",
                                  )}
                                >
                                  <div
                                    data-r2e784005={""}
                                    className={classes(
                                      "flex items-center gap-1",
                                    )}
                                  >
                                    <div
                                      data-r2e784005={""}
                                      className={classes("i-carbon-download")}
                                    ></div>

                                    {display(repo.downloads || 0)}
                                  </div>
                                  <div
                                    data-r2e784005={""}
                                    className={classes(
                                      "flex items-center gap-1",
                                    )}
                                  >
                                    <div
                                      data-r2e784005={""}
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
                        data-r2e784005={""}
                        to={`/organizations/${_ctx.orgname}/datasets`}
                      >
                        {_ctx.hasMoreRepos("dataset") ? (
                          <ElButton
                            data-r2e784005={""}
                            className={classes("w-full")}
                          >
                            {" Show all "}
                            {display(_ctx.getCount("dataset"))}
                            {" datasets -> "}
                          </ElButton>
                        ) : null}
                      </RouterLink>
                    </div>
                  ) : (
                    <div
                      data-r2e784005={""}
                      className={classes(
                        "text-center py-12 text-gray-500 dark:text-gray-400",
                      )}
                    >
                      <div
                        data-r2e784005={""}
                        className={classes(
                          "i-carbon-document-blank text-6xl mb-4 inline-block",
                        )}
                      ></div>
                      <p data-r2e784005={""}>{"No datasets yet"}</p>
                    </div>
                  )}
                </section>
                <section data-r2e784005={""}>
                  <div
                    data-r2e784005={""}
                    className={classes(
                      "flex items-center justify-between mb-4 pb-3 border-b-2 border-purple-500",
                    )}
                  >
                    <div
                      data-r2e784005={""}
                      className={classes("flex items-center gap-2")}
                    >
                      <div
                        data-r2e784005={""}
                        className={classes(
                          "i-carbon-application text-purple-500 text-xl md:text-2xl",
                        )}
                      ></div>
                      <h2
                        data-r2e784005={""}
                        className={classes("text-xl md:text-2xl font-bold")}
                      >
                        {"Spaces"}
                      </h2>
                    </div>
                    <ElTag data-r2e784005={""} type={"warning"} size={"large"}>
                      {display(_ctx.getCount("space"))}
                    </ElTag>
                  </div>
                  {_ctx.getCount("space") > 0 ? (
                    <div data-r2e784005={""} className={classes("space-y-4")}>
                      <div
                        data-r2e784005={""}
                        className={classes(
                          "grid grid-cols-1 sm:grid-cols-2 gap-4",
                        )}
                      >
                        <>
                          {each(
                            _ctx.displayedRepos("space"),
                            (repo, ___index) => (
                              <div
                                data-r2e784005={""}
                                key={repo.id}
                                className={classes(
                                  "card hover:shadow-md transition-shadow cursor-pointer",
                                )}
                                onClick={(_$event) => {
                                  _ctx.goToRepo("space", repo);
                                }}
                              >
                                <div
                                  data-r2e784005={""}
                                  className={classes(
                                    "flex items-start gap-2 mb-2",
                                  )}
                                >
                                  <div
                                    data-r2e784005={""}
                                    className={classes(
                                      "i-carbon-application text-purple-500 text-xl flex-shrink-0",
                                    )}
                                  ></div>
                                  <div
                                    data-r2e784005={""}
                                    className={classes("flex-1 min-w-0")}
                                  >
                                    <h3
                                      data-r2e784005={""}
                                      className={classes(
                                        "font-semibold text-purple-600 dark:text-purple-400 hover:underline truncate",
                                      )}
                                    >
                                      {display(repo.id)}
                                    </h3>
                                    <div
                                      data-r2e784005={""}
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
                                    data-r2e784005={""}
                                    className={classes(
                                      "flex gap-1 mb-2 flex-wrap",
                                    )}
                                  >
                                    <>
                                      {each(
                                        repo.tags.slice(0, 2),
                                        (tag, ___index) => (
                                          <ElTag
                                            data-r2e784005={""}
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
                                    data-r2e784005={""}
                                    className={classes("mb-2")}
                                  >
                                    <ElButton
                                      data-r2e784005={""}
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
                                        data-r2e784005={""}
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
                                  data-r2e784005={""}
                                  className={classes(
                                    "flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400",
                                  )}
                                >
                                  <div
                                    data-r2e784005={""}
                                    className={classes(
                                      "flex items-center gap-1",
                                    )}
                                  >
                                    <div
                                      data-r2e784005={""}
                                      className={classes("i-carbon-download")}
                                    ></div>

                                    {display(repo.downloads || 0)}
                                  </div>
                                  <div
                                    data-r2e784005={""}
                                    className={classes(
                                      "flex items-center gap-1",
                                    )}
                                  >
                                    <div
                                      data-r2e784005={""}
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
                        data-r2e784005={""}
                        to={`/organizations/${_ctx.orgname}/spaces`}
                      >
                        {_ctx.hasMoreRepos("space") ? (
                          <ElButton
                            data-r2e784005={""}
                            className={classes("w-full")}
                          >
                            {" Show all "}
                            {display(_ctx.getCount("space"))}
                            {" spaces -> "}
                          </ElButton>
                        ) : null}
                      </RouterLink>
                    </div>
                  ) : (
                    <div
                      data-r2e784005={""}
                      className={classes(
                        "text-center py-12 text-gray-500 dark:text-gray-400",
                      )}
                    >
                      <div
                        data-r2e784005={""}
                        className={classes(
                          "i-carbon-document-blank text-6xl mb-4 inline-block",
                        )}
                      ></div>
                      <p data-r2e784005={""}>{"No spaces yet"}</p>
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

import {
  ProfileTabs,
  ProfileIdentity,
  StorageSummary,
} from "@/components/profile/Workspace.jsx";
import RepoList from "@/components/repo/RepoList.jsx";
import { view, bindings, cell, derived } from "@shared/state";
import { RouterLink } from "@shared/router";
import * as UI from "@shared/ui";
const { ElButton, ElSelect, ElOption } = UI;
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
    <div className="container-main profile-overview">
      {_ctx.loading ? (
        <p role="status" className="directory-empty">
          正在加载用户主页…
        </p>
      ) : _ctx.userNotFound ? (
        <div className="directory-empty">
          <h1>用户不存在</h1>
          <ElButton onClick={() => _ctx.router.push("/")}>返回首页</ElButton>
        </div>
      ) : (
        <>
          <ProfileIdentity
            name={_ctx.username}
            fullName={_ctx.profileInfo?.full_name}
            joined={
              _ctx.userInfo?.created_at &&
              _ctx.formatDate(_ctx.userInfo.created_at)
            }
            avatar={
              _ctx.hasAvatar
                ? _ctx.externalAvatarUrl ||
                  "/api/users/" + _ctx.username + "/avatar"
                : null
            }
            onAvatarError={() => {
              _ctx.hasAvatar = false;
            }}
            description={_ctx.profileInfo?.bio}
          >
            {_ctx.profileInfo?.website && (
              <a
                href={_ctx.profileInfo.website}
                target="_blank"
                rel="noreferrer"
              >
                {_ctx.profileInfo.website}
              </a>
            )}
          </ProfileIdentity>
          <StorageSummary
            quota={_ctx.quotaInfo}
            formatBytes={_ctx.formatBytes}
            onDetails={() => _ctx.router.push("/" + _ctx.username + "/storage")}
          />
          <ProfileTabs base={"/" + _ctx.username} />
          <div className="profile-overview-content">
            <ElSelect
              className="profile-overview-sort"
              aria-label="排序方式"
              modelValue={_ctx.sortBy}
              onUpdateModelValue={(v) => {
                _ctx.sortBy = v;
              }}
            >
              <ElOption value="recent" label="最近更新" />
              <ElOption value="downloads" label="最多下载" />
              <ElOption value="likes" label="最多喜欢" />
            </ElSelect>
            {_ctx.userCard && <MarkdownViewer content={_ctx.userCard} />}
            {[
              ["模型", "模型", "模型"],
              ["数据集", "数据集", "数据集"],
              ["应用空间", "应用空间", "应用空间"],
            ].map(([type, key, label]) => (
              <section className="profile-resource-section" key={type}>
                <div className="profile-section-heading">
                  <h2>{label}</h2>
                  <span className="profile-count">{_ctx.getCount(key)}</span>
                </div>
                <RepoList
                  repos={_ctx.displayedRepos(key)}
                  type={type}
                  variant="compact"
                />
                {_ctx.hasMoreRepos(key) && (
                  <RouterLink
                    className="profile-view-all"
                    to={"/" + _ctx.username + "/" + key}
                  >
                    查看全部{label}
                  </RouterLink>
                )}
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
});

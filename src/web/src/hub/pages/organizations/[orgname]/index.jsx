import {
  ProfileTabs,
  StorageSummary,
} from "@/components/profile/Workspace.jsx";
import RepoList from "@/components/repo/RepoList.jsx";
import { view, bindings, cell, derived } from "@shared/state";
import { RouterLink } from "@shared/router";
import * as UI from "@shared/ui";
const { ElButton } = UI;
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
    <div className="container-main organization-overview">
      {_ctx.loading ? (
        <p role="status" className="directory-empty">
          正在加载组织主页…
        </p>
      ) : _ctx.orgNotFound ? (
        <div className="directory-empty">
          <h1>组织不存在</h1>
          <ElButton onClick={() => _ctx.router.push("/organizations")}>
            返回组织列表
          </ElButton>
        </div>
      ) : (
        <>
          <div className="discovery-heading">
            <div>
              <h1>{_ctx.orgname}</h1>
              <p>{_ctx.orgInfo?.description}</p>
            </div>
            {_ctx.isAdmin && (
              <ElButton
                type="primary"
                onClick={() =>
                  _ctx.router.push(
                    "/organizations/" + _ctx.orgname + "/settings",
                  )
                }
              >
                组织设置
              </ElButton>
            )}
          </div>
          <p className="organization-created">
            组织 ·{" "}
            {_ctx.orgInfo?.created_at
              ? _ctx.formatDate(_ctx.orgInfo.created_at) + "创建"
              : ""}
          </p>
          <ProfileTabs
            base={"/organizations/" + _ctx.orgname}
            counts={{
              model: _ctx.repos.model.length,
              dataset: _ctx.repos.dataset.length,
              space: _ctx.repos.space.length,
            }}
          />
          <div className="organization-workspace">
            <div>
              {_ctx.orgCard && <MarkdownViewer content={_ctx.orgCard} />}
              {[
                ["模型", "模型"],
                ["数据集", "数据集"],
                ["应用空间", "应用空间"],
              ].map(([type, label]) => (
                <section className="profile-resource-section" key={type}>
                  <div className="profile-section-heading">
                    <h2>{label}</h2>
                  </div>
                  <RepoList
                    repos={_ctx.displayedRepos(type)}
                    type={type}
                    variant="summary"
                  />
                  {_ctx.hasMoreRepos(type) && (
                    <RouterLink
                      className="profile-view-all"
                      to={"/organizations/" + _ctx.orgname + "/" + type + "s"}
                    >
                      查看全部{label}
                    </RouterLink>
                  )}
                </section>
              ))}
            </div>
            <aside>
              <section className="organization-members">
                <h2>成员</h2>
                {_ctx.members.map((member) => (
                  <div key={member.username || member.name}>
                    <RouterLink to={"/" + (member.username || member.name)}>
                      {member.username || member.name}
                    </RouterLink>
                    <span>
                      {{
                        "super-admin": "超级管理员",
                        admin: "管理员",
                        member: "成员",
                      }[member.role] || member.role}
                    </span>
                  </div>
                ))}
              </section>
              <section className="organization-details">
                <h2>组织详情</h2>
                {_ctx.profileInfo?.website && (
                  <a
                    href={_ctx.profileInfo.website}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {_ctx.profileInfo.website}
                  </a>
                )}
                {_ctx.profileInfo?.bio && <p>{_ctx.profileInfo.bio}</p>}
              </section>
              <StorageSummary
                quota={_ctx.quotaInfo}
                formatBytes={_ctx.formatBytes}
                onDetails={() =>
                  _ctx.router.push(
                    "/organizations/" + _ctx.orgname + "/storage",
                  )
                }
              />
            </aside>
          </div>
        </>
      )}
    </div>
  );
});

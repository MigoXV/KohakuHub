import { Button, Loading } from "@eacsu/mina-ui";

import { ChoiceField, ModelInput } from "@shared/ui";
import {
  ProfileTabs,
  ProfileIdentity,
} from "@/components/profile/Workspace.jsx";
import RepositoryRows from "@/components/pages/RepositoryRows.jsx";
import { view, bindings, cell, derived } from "@shared/state";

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
    <div className="container-main profile-directory">
      {_ctx.loading ? (
        <p className={"directory-empty"}>
          <Loading label="正在加载资源…" />
        </p>
      ) : _ctx.userNotFound ? (
        <div className="directory-empty">
          <h1>用户不存在</h1>
          <Button onClick={() => _ctx.router.push("/")}>返回首页</Button>
        </div>
      ) : (
        <>
          <aside className="profile-owner">
            <ProfileIdentity
              name={_ctx.username}
              fullName={_ctx.userInfo?.full_name}
              description={_ctx.userInfo?.bio}
              joined={
                _ctx.userInfo?.created_at &&
                _ctx.formatDate(_ctx.userInfo.created_at)
              }
            />
          </aside>
          <div className="profile-repositories">
            <ProfileTabs
              base={"/" + _ctx.username}
              current={_ctx.currentType}
            />
            <div className="profile-directory-toolbar">
              <h2>
                全部
                {
                  { model: "模型", dataset: "数据集", space: "应用空间" }[
                    _ctx.repoType
                  ]
                }{" "}
                <small>{_ctx.filteredRepos.length} 个仓库</small>
              </h2>
              <div>
                <ChoiceField
                  label={"排序方式"}
                  value={_ctx.sortBy}
                  onValueChange={(v) => {
                    _ctx.sortBy = v;
                  }}
                  options={[
                    { value: "recent", label: "最近更新" },
                    { value: "downloads", label: "最多下载" },
                    { value: "likes", label: "最多喜欢" },
                  ]}
                />
                <ModelInput
                  aria-label="搜索资源"
                  value={_ctx.searchQuery}
                  onValueChange={(v) => {
                    _ctx.searchQuery = v;
                  }}
                  placeholder={
                    "搜索" +
                    { model: "模型", dataset: "数据集", space: "应用空间" }[
                      _ctx.repoType
                    ] +
                    "…"
                  }
                  clearable
                />
              </div>
            </div>
            <RepositoryRows
              repos={_ctx.filteredRepos}
              kind={_ctx.repoType + "s"}
            />
          </div>
        </>
      )}
    </div>
  );
});

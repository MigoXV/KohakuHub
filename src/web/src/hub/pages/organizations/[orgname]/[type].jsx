import { ProfileTabs } from "@/components/profile/Workspace.jsx";
import RepoList from "@/components/repo/RepoList.jsx";
import { view, bindings, cell, derived } from "@shared/state";

import * as UI from "@shared/ui";
const { ElButton } = UI;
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
        return "i-carbon-model text-accent";
      case "datasets":
        return "i-carbon-data-table text-accent";
      case "spaces":
        return "i-carbon-application text-accent";
      default:
        return "i-carbon-model text-accent";
    }
  });
  const titleColor = derived(() => {
    switch (currentType.value) {
      case "models":
        return "text-accent dark:text-accent";
      case "datasets":
        return "text-accent dark:text-accent";
      case "spaces":
        return "text-accent dark:text-accent";
      default:
        return "text-accent dark:text-accent";
    }
  });
  const borderColor = derived(() => {
    switch (currentType.value) {
      case "models":
        return "border-emphasis";
      case "datasets":
        return "border-emphasis";
      case "spaces":
        return "border-emphasis";
      default:
        return "border-emphasis";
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
    <div className="container-main profile-directory">
      {_ctx.loading ? (
        <p role="status" className="directory-empty">
          正在加载资源…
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
          <div className="section-heading">
            <h1>{_ctx.orgname}</h1>
            <p>{_ctx.orgInfo?.description}</p>
          </div>
          <ProfileTabs
            base={"/organizations/" + _ctx.orgname}
            current={_ctx.currentType}
            counts={{
              model: _ctx.repos.model.length,
              dataset: _ctx.repos.dataset.length,
              space: _ctx.repos.space.length,
            }}
          />
          <h2 className="profile-list-heading">
            全部
            {
              { models: "模型", datasets: "数据集", spaces: "应用空间" }[
                _ctx.currentType
              ]
            }{" "}
            <span className="profile-count">{_ctx.repoCount}</span>
          </h2>
          <RepoList
            repos={_ctx.currentRepos}
            type={_ctx.typeMapping[_ctx.currentType] || "model"}
            variant="summary"
          />
        </>
      )}
    </div>
  );
});

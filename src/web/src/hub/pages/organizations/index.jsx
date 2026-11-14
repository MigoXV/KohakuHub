import { view, bindings, cell, derived } from "@shared/state";
import * as UI from "@shared/ui";
const { ElButton, ElInput, ElSkeleton, ElTag } = UI;
import { useAuthStore } from "@/stores/auth";
import { orgAPI, repoAPI, settingsAPI } from "@/utils/api";
import { ElMessage } from "@shared/ui";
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
  const router = $router;
  const authStore = useAuthStore();
  const loading = cell(true);
  const searchQuery = cell("");
  const organizations = cell([]);
  const filteredOrganizations = derived(() => {
    if (!searchQuery.value) {
      return organizations.value;
    }
    const query = searchQuery.value.toLowerCase();
    return organizations.value.filter(
      (org) =>
        org.name.toLowerCase().includes(query) ||
        (org.description && org.description.toLowerCase().includes(query)),
    );
  });
  function getRoleType(role) {
    switch (role) {
      case "super-admin":
        return "danger";
      case "admin":
        return "warning";
      case "member":
        return "info";
      default:
        return "";
    }
  }
  function goToOrganization(orgName) {
    router.push(`/organizations/${orgName}`);
  }
  async function loadOrganizations() {
    loading.value = true;
    try {
      // If user is authenticated, get their organizations with roles
      if (authStore.isAuthenticated) {
        const { data } = await settingsAPI.whoamiV2();
        const userOrgs = data.orgs || [];

        // Fetch detailed info for each organization
        const orgsWithDetails = await Promise.all(
          userOrgs.map(async (org) => {
            try {
              const [orgInfo, members, repos] = await Promise.all([
                orgAPI.get(org.name),
                orgAPI.listMembers(org.name),
                fetchOrgRepoCount(org.name),
              ]);
              return {
                name: org.name,
                description: orgInfo.data.description,
                role: org.roleInOrg || org.role,
                memberCount: members.data.members?.length || 0,
                repoCount: repos,
                created_at: orgInfo.data.created_at,
              };
            } catch (err) {
              console.error(`Failed to load details for ${org.name}:`, err);
              return {
                name: org.name,
                role: org.roleInOrg || org.role,
                description: "",
                memberCount: 0,
                repoCount: 0,
              };
            }
          }),
        );
        organizations.value = orgsWithDetails;
      } else {
        // For non-authenticated users, we could show public organizations
        // For now, show empty list
        organizations.value = [];
      }
    } catch (err) {
      console.error("Failed to load organizations:", err);
      ElMessage.error("Failed to load organizations");
    } finally {
      loading.value = false;
    }
  }
  async function fetchOrgRepoCount(orgName) {
    try {
      const [models, datasets, spaces] = await Promise.all([
        repoAPI.listRepos("model", {
          author: orgName,
          limit: 1000,
        }),
        repoAPI.listRepos("dataset", {
          author: orgName,
          limit: 1000,
        }),
        repoAPI.listRepos("space", {
          author: orgName,
          limit: 1000,
        }),
      ]);
      return (
        (models.data?.length || 0) +
        (datasets.data?.length || 0) +
        (spaces.data?.length || 0)
      );
    } catch {
      return 0;
    }
  }
  __life.onMount(() => {
    loadOrganizations();
  });
  const _ctx = bindings(
    {
      get router() {
        return router;
      },
      get authStore() {
        return authStore;
      },
      get loading() {
        return loading;
      },
      get searchQuery() {
        return searchQuery;
      },
      get organizations() {
        return organizations;
      },
      get filteredOrganizations() {
        return filteredOrganizations;
      },
      get getRoleType() {
        return getRoleType;
      },
      get goToOrganization() {
        return goToOrganization;
      },
      get loadOrganizations() {
        return loadOrganizations;
      },
      get fetchOrgRepoCount() {
        return fetchOrgRepoCount;
      },
      get useAuthStore() {
        return useAuthStore;
      },
      get orgAPI() {
        return orgAPI;
      },
      get repoAPI() {
        return repoAPI;
      },
      get settingsAPI() {
        return settingsAPI;
      },
      get ElMessage() {
        return ElMessage;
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
    <div className="container-main organization-directory">
      <div className="discovery-heading">
        <div>
          <h1>组织</h1>
          <p>协作管理仓库与团队访问权限。</p>
        </div>
        {_ctx.authStore.isAuthenticated && (
          <ElButton
            type="primary"
            onClick={() => _ctx.router.push("/organizations/new")}
          >
            创建组织
          </ElButton>
        )}
      </div>
      <ElInput
        aria-label="搜索组织"
        modelValue={_ctx.searchQuery}
        onUpdateModelValue={(v) => {
          _ctx.searchQuery = v;
        }}
        placeholder="搜索组织…"
        clearable
      />
      <ElSkeleton loading={_ctx.loading} rows={4} animated>
        {_ctx.filteredOrganizations.length ? (
          _ctx.filteredOrganizations.map((org) => (
            <button
              key={org.name}
              className="organization-row"
              onClick={() => _ctx.goToOrganization(org.name)}
            >
              <div>
                <h2>{org.name}</h2>
                <p>{org.description}</p>
                <small>
                  {org.memberCount} 位成员 · {org.repoCount} 个仓库
                </small>
              </div>
              <ElTag>
                {{
                  "super-admin": "超级管理员",
                  admin: "管理员",
                  member: "成员",
                }[org.role] || org.role}
              </ElTag>
            </button>
          ))
        ) : (
          <p className="directory-empty">
            {_ctx.authStore.isAuthenticated
              ? "暂无组织，创建一个组织开始协作。"
              : "登录后查看你参与的组织。"}
          </p>
        )}
      </ElSkeleton>
    </div>
  );
});

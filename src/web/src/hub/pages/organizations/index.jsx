import {
  view,
  bindings,
  cell,
  derived,
  classes,
  styleObject,
  display,
  each,
} from "@shared/state";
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
    <>
      <div data-rec4c02d3={""} className={classes("container-main")}>
        <div
          data-rec4c02d3={""}
          className={classes("flex items-center justify-between mb-6")}
        >
          <h1 data-rec4c02d3={""} className={classes("text-3xl font-bold")}>
            {"Organizations"}
          </h1>
          {_ctx.authStore.isAuthenticated ? (
            <ElButton
              data-rec4c02d3={""}
              type={"primary"}
              onClick={(_$event) => {
                _ctx.router.push("/organizations/new");
              }}
            >
              <div
                data-rec4c02d3={""}
                className={classes("i-carbon-add mr-2")}
              ></div>
              {" Create Organization "}
            </ElButton>
          ) : null}
        </div>
        <div data-rec4c02d3={""} className={classes("card mb-6")}>
          <ElInput
            data-rec4c02d3={""}
            modelValue={_ctx.searchQuery ?? undefined}
            onUpdateModelValue={($event) => {
              _ctx.searchQuery = $event;
            }}
            placeholder={"Search organizations..."}
            clearable={true}
            className={classes("max-w-md")}
            slots={{
              prefix: (__slot) => (
                <>
                  <div
                    data-rec4c02d3={""}
                    className={classes("i-carbon-search")}
                  ></div>
                </>
              ),
            }}
          ></ElInput>
        </div>
        {_ctx.loading ? (
          <div data-rec4c02d3={""} className={classes("text-center py-12")}>
            <ElSkeleton
              data-rec4c02d3={""}
              rows={5}
              animated={true}
            ></ElSkeleton>
          </div>
        ) : _ctx.filteredOrganizations.length > 0 ? (
          <div data-rec4c02d3={""}>
            <div
              data-rec4c02d3={""}
              className={classes(
                "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4",
              )}
            >
              <>
                {each(
                  _ctx.filteredOrganizations,
                  (org, ___index) => (
                    <div
                      data-rec4c02d3={""}
                      key={org.name}
                      className={classes(
                        "card hover:shadow-lg transition-shadow cursor-pointer",
                      )}
                      onClick={(_$event) => {
                        _ctx.goToOrganization(org.name);
                      }}
                    >
                      <div
                        data-rec4c02d3={""}
                        className={classes("flex items-start gap-3 mb-3")}
                      >
                        <img
                          data-rec4c02d3={""}
                          src={`/api/organizations/${org.name}/avatar?t=${Date.now()}`}
                          alt={`${org.name} avatar`}
                          className={classes(
                            "w-16 h-16 rounded-full object-cover border-2 border-gray-200 dark:border-gray-600 flex-shrink-0",
                          )}
                          onError={(_$event) => {
                            (e) => {
                              e.target.style.display = "none";
                              e.target.nextElementSibling.style.display =
                                "flex";
                            };
                          }}
                        />
                        <div
                          data-rec4c02d3={""}
                          className={classes(
                            "i-carbon-group text-4xl text-blue-500 flex-shrink-0",
                          )}
                          style={styleObject("display: none")}
                        ></div>
                        <div
                          data-rec4c02d3={""}
                          className={classes("flex-1 min-w-0")}
                        >
                          <h3
                            data-rec4c02d3={""}
                            className={classes(
                              "text-lg font-semibold text-blue-600 dark:text-blue-400 truncate",
                            )}
                          >
                            {display(org.name)}
                          </h3>
                          <p
                            data-rec4c02d3={""}
                            className={classes(
                              "text-sm text-gray-600 dark:text-gray-400 mt-1",
                            )}
                            style={styleObject(
                              "\n                  display: -webkit-box;\n                  line-clamp: 2;\n                  -webkit-line-clamp: 2;\n                  -webkit-box-orient: vertical;\n                  overflow: hidden;\n                ",
                            )}
                          >
                            {display(org.description || "No description")}
                          </p>
                        </div>
                      </div>
                      <div
                        data-rec4c02d3={""}
                        className={classes(
                          "flex items-center gap-4 text-sm text-gray-500 dark:text-gray-400 mt-3 pt-3 border-t",
                        )}
                      >
                        <div
                          data-rec4c02d3={""}
                          className={classes("flex items-center gap-1")}
                        >
                          <div
                            data-rec4c02d3={""}
                            className={classes("i-carbon-user-multiple")}
                          ></div>
                          <span data-rec4c02d3={""}>
                            {display(org.memberCount || 0)}
                            {" members"}
                          </span>
                        </div>
                        <div
                          data-rec4c02d3={""}
                          className={classes("flex items-center gap-1")}
                        >
                          <div
                            data-rec4c02d3={""}
                            className={classes("i-carbon-data-base")}
                          ></div>
                          <span data-rec4c02d3={""}>
                            {display(org.repoCount || 0)}
                            {" repos"}
                          </span>
                        </div>
                      </div>
                      {org.role ? (
                        <div data-rec4c02d3={""} className={classes("mt-2")}>
                          <ElTag
                            data-rec4c02d3={""}
                            size={"small"}
                            type={_ctx.getRoleType(org.role)}
                          >
                            {display(org.role)}
                          </ElTag>
                        </div>
                      ) : null}
                    </div>
                  ),
                  undefined,
                )}
              </>
            </div>
          </div>
        ) : (
          <div data-rec4c02d3={""} className={classes("text-center py-12")}>
            <div
              data-rec4c02d3={""}
              className={classes(
                "i-carbon-group text-6xl text-gray-400 mb-4 inline-block",
              )}
            ></div>
            <p
              data-rec4c02d3={""}
              className={classes("text-gray-500 dark:text-gray-400 mb-4")}
            >
              {display(
                _ctx.searchQuery
                  ? "No organizations found"
                  : "No organizations yet",
              )}
            </p>
            {_ctx.authStore.isAuthenticated && !_ctx.searchQuery ? (
              <ElButton
                data-rec4c02d3={""}
                type={"primary"}
                onClick={(_$event) => {
                  _ctx.router.push("/organizations/new");
                }}
              >
                {" Create Your First Organization "}
              </ElButton>
            ) : null}
          </div>
        )}
      </div>
    </>
  );
});

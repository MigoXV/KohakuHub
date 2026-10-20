import {
  view,
  bindings,
  cell,
  state,
  derived,
  storeFields,
  withDefaults,
  classes,
  display,
  each,
} from "@shared/state";
import * as UI from "@shared/ui";
const {
  ElButton,
  ElInput,
  ElSelect,
  ElOption,
  ElSkeleton,
  ElDialog,
  ElForm,
  ElFormItem,
  ElCheckbox,
} = UI;
import { repoAPI, orgAPI } from "@/utils/api";
import { useAuthStore } from "@/stores/auth";
import RepoList from "@/components/repo/RepoList.jsx";
import { ElMessage } from "@shared/ui";
export default view(function Page_RepoListPage({
  props: __props,
  lifecycle: __life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  const props = withDefaults(__props, {
    repoType: {
      type: String,
      required: true,
      validator: (value) => ["model", "dataset", "space"].includes(value),
    },
  });
  const router = $router;
  const authStore = useAuthStore();
  const { isAuthenticated, username: currentUser } = storeFields(authStore);
  const repoTypeLabel = derived(() => {
    const labels = {
      model: "Model",
      dataset: "Dataset",
      space: "Space",
    };
    return labels[props.repoType] || "Model";
  });
  const pageTitle = derived(() => {
    const titles = {
      model: "Models",
      dataset: "Datasets",
      space: "Spaces",
    };
    return titles[props.repoType] || "Models";
  });
  const pageDescription = derived(() => {
    const descriptions = {
      model: "Discover and share machine learning models",
      dataset: "Discover and share datasets for machine learning",
      space: "Discover ML demos and applications",
    };
    return descriptions[props.repoType] || "";
  });
  const loading = cell(true);
  const repos = cell([]);
  const searchQuery = cell("");
  const sortBy = cell("updated");
  const showCreateDialog = cell(false);
  const creating = cell(false);
  const userOrgs = cell([]);
  const formRef = cell(null);
  const form = state({
    name: "",
    organization: "",
    private: false,
  });
  const rules = {
    name: [
      {
        required: true,
        message: `Please enter ${props.repoType} name`,
        trigger: "blur",
      },
      {
        pattern: /^[a-zA-Z0-9_-]+$/,
        message: "Only letters, numbers, hyphens and underscores allowed",
        trigger: "blur",
      },
    ],
  };
  const filteredRepos = derived(() => {
    let result = [...repos.value];

    // Only filter by search query (sorting is done by backend)
    if (searchQuery.value) {
      const query = searchQuery.value.toLowerCase();
      result = result.filter(
        (repo) =>
          repo.id.toLowerCase().includes(query) ||
          repo.author.toLowerCase().includes(query),
      );
    }
    return result;
  });
  async function loadRepos() {
    loading.value = true;
    try {
      // Map frontend sort values to backend API values
      let apiSort = "recent"; // default
      switch (sortBy.value) {
        case "updated":
        case "created":
          apiSort = "recent";
          break;
        case "downloads":
          apiSort = "downloads";
          break;
        case "likes":
          apiSort = "likes";
          break;
      }
      const { data } = await repoAPI.listRepos(props.repoType, {
        limit: 100,
        sort: apiSort,
        fallback: false, // Don't aggregate external repos on main list pages
      });
      repos.value = data;
    } catch (err) {
      console.error(`Failed to load ${props.repoType}s:`, err);
      ElMessage.error(`Failed to load ${props.repoType}s`);
    } finally {
      loading.value = false;
    }
  }
  async function loadUserOrgs() {
    if (!currentUser.value) return;
    try {
      const { data } = await orgAPI.getUserOrgs(currentUser.value);
      userOrgs.value = data.organizations || [];
    } catch (err) {
      console.error("Failed to load organizations:", err);
    }
  }
  async function handleCreate() {
    if (!formRef.value) return;
    await formRef.value.validate(async (valid) => {
      if (!valid) return;
      creating.value = true;
      try {
        const { data } = await repoAPI.create({
          type: props.repoType,
          name: form.name,
          organization: form.organization || null,
          private: form.private,
        });
        ElMessage.success(`${repoTypeLabel.value} created successfully`);
        showCreateDialog.value = false;
        const repoId =
          data.repo_id ||
          `${form.organization || currentUser.value}/${form.name}`;
        router.push(`/${props.repoType}s/${repoId}`);
      } catch (err) {
        ElMessage.error(
          err.response?.data?.detail || `Failed to create ${props.repoType}`,
        );
      } finally {
        creating.value = false;
      }
    });
  }
  __life.observe(showCreateDialog, (val) => {
    if (val) {
      loadUserOrgs();
    } else {
      form.name = "";
      form.organization = "";
      form.private = false;
    }
  });

  // Reload repos when sort changes
  __life.observe(sortBy, () => {
    loadRepos();
  });
  __life.onMount(() => {
    loadRepos();
  });
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get router() {
        return router;
      },
      get authStore() {
        return authStore;
      },
      get isAuthenticated() {
        return isAuthenticated;
      },
      get currentUser() {
        return currentUser;
      },
      get repoTypeLabel() {
        return repoTypeLabel;
      },
      get pageTitle() {
        return pageTitle;
      },
      get pageDescription() {
        return pageDescription;
      },
      get loading() {
        return loading;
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
      get showCreateDialog() {
        return showCreateDialog;
      },
      get creating() {
        return creating;
      },
      get userOrgs() {
        return userOrgs;
      },
      get formRef() {
        return formRef;
      },
      get form() {
        return form;
      },
      get rules() {
        return rules;
      },
      get filteredRepos() {
        return filteredRepos;
      },
      get loadRepos() {
        return loadRepos;
      },
      get loadUserOrgs() {
        return loadUserOrgs;
      },
      get handleCreate() {
        return handleCreate;
      },
      get repoAPI() {
        return repoAPI;
      },
      get orgAPI() {
        return orgAPI;
      },
      get useAuthStore() {
        return useAuthStore;
      },
      get RepoList() {
        return RepoList;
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
      <div data-r9a10b535={""} className={classes("container-main")}>
        <div
          data-r9a10b535={""}
          className={classes(
            "flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6",
          )}
        >
          <div data-r9a10b535={""}>
            <h1
              data-r9a10b535={""}
              className={classes("text-2xl md:text-3xl font-bold mb-2")}
            >
              {display(_ctx.pageTitle)}
            </h1>
            <p
              data-r9a10b535={""}
              className={classes(
                "text-sm md:text-base text-gray-600 dark:text-gray-400",
              )}
            >
              {display(_ctx.pageDescription)}
            </p>
          </div>
          {_ctx.isAuthenticated ? (
            <ElButton
              data-r9a10b535={""}
              type={"primary"}
              size={"large"}
              onClick={(_$event) => {
                _ctx.showCreateDialog = true;
              }}
              className={classes("w-full md:w-auto")}
            >
              <div
                data-r9a10b535={""}
                className={classes("i-carbon-add inline-block mr-1")}
              ></div>
              {" New "}
              {display(_ctx.repoTypeLabel)}
            </ElButton>
          ) : null}
        </div>
        <div data-r9a10b535={""} className={classes("card mb-6")}>
          <div
            data-r9a10b535={""}
            className={classes(
              "flex flex-col sm:flex-row items-stretch sm:items-center gap-4",
            )}
          >
            <ElInput
              data-r9a10b535={""}
              modelValue={_ctx.searchQuery ?? undefined}
              onUpdateModelValue={($event) => {
                _ctx.searchQuery = $event;
              }}
              placeholder={`Search ${_ctx.repoType}s...`}
              clearable={true}
              className={classes("flex-1")}
              slots={{
                prefix: (__slot) => (
                  <>
                    <div
                      data-r9a10b535={""}
                      className={classes("i-carbon-search")}
                    ></div>
                  </>
                ),
              }}
            ></ElInput>
            <ElSelect
              data-r9a10b535={""}
              modelValue={_ctx.sortBy ?? undefined}
              onUpdateModelValue={($event) => {
                _ctx.sortBy = $event;
              }}
              placeholder={"Sort by"}
              className={classes("w-full sm:w-50")}
            >
              <ElOption
                data-r9a10b535={""}
                label={"Recently Updated"}
                value={"updated"}
              ></ElOption>
              <ElOption
                data-r9a10b535={""}
                label={"Recently Created"}
                value={"created"}
              ></ElOption>
              <ElOption
                data-r9a10b535={""}
                label={"Most Downloads"}
                value={"downloads"}
              ></ElOption>
              <ElOption
                data-r9a10b535={""}
                label={"Most Likes"}
                value={"likes"}
              ></ElOption>
            </ElSelect>
          </div>
        </div>
        <ElSkeleton
          data-r9a10b535={""}
          loading={_ctx.loading}
          rows={5}
          animated={true}
        >
          <RepoList
            data-r9a10b535={""}
            repos={_ctx.filteredRepos}
            type={_ctx.repoType}
          ></RepoList>
        </ElSkeleton>
        <ElDialog
          data-r9a10b535={""}
          modelValue={_ctx.showCreateDialog ?? undefined}
          onUpdateModelValue={($event) => {
            _ctx.showCreateDialog = $event;
          }}
          title={`Create New ${_ctx.repoTypeLabel}`}
          width={"500px"}
          slots={{
            footer: (__slot) => (
              <>
                <ElButton
                  data-r9a10b535={""}
                  onClick={(_$event) => {
                    _ctx.showCreateDialog = false;
                  }}
                >
                  {"Cancel"}
                </ElButton>
                <ElButton
                  data-r9a10b535={""}
                  type={"primary"}
                  loading={_ctx.creating}
                  onClick={_ctx.handleCreate}
                >
                  {" Create "}
                  {display(_ctx.repoTypeLabel)}
                </ElButton>
              </>
            ),
          }}
        >
          <ElForm
            data-r9a10b535={""}
            ref={(node) => {
              _ctx.$refs["formRef"] = node;
              _ctx["formRef"] = node;
            }}
            model={_ctx.form}
            rules={_ctx.rules}
            labelPosition={"top"}
          >
            <ElFormItem
              data-r9a10b535={""}
              label={`${_ctx.repoTypeLabel} Name`}
              prop={"name"}
            >
              <ElInput
                data-r9a10b535={""}
                modelValue={_ctx.form.name ?? undefined}
                onUpdateModelValue={($event) => {
                  _ctx.form.name = $event;
                }}
                placeholder={`my-${_ctx.repoType}`}
              ></ElInput>
              <div
                data-r9a10b535={""}
                className={classes("text-xs text-gray-500 mt-1")}
              >
                {" Full name: "}
                {display(_ctx.currentUser)}
                {"/"}
                {display(_ctx.form.name || `${_ctx.repoType}-name`)}
              </div>
            </ElFormItem>
            <ElFormItem
              data-r9a10b535={""}
              label={"Organization (Optional)"}
              prop={"organization"}
            >
              <ElSelect
                data-r9a10b535={""}
                modelValue={_ctx.form.organization ?? undefined}
                onUpdateModelValue={($event) => {
                  _ctx.form.organization = $event;
                }}
                placeholder={"Select organization or leave empty"}
                clearable={true}
                className={classes("w-full")}
              >
                <>
                  {each(
                    _ctx.userOrgs,
                    (org, ___index) => (
                      <ElOption
                        data-r9a10b535={""}
                        key={org.name}
                        label={org.name}
                        value={org.name}
                      ></ElOption>
                    ),
                    undefined,
                  )}
                </>
              </ElSelect>
            </ElFormItem>
            <ElFormItem data-r9a10b535={""}>
              <ElCheckbox
                data-r9a10b535={""}
                modelValue={_ctx.form.private ?? undefined}
                onUpdateModelValue={($event) => {
                  _ctx.form.private = $event;
                }}
              >
                {" Make this "}
                {display(_ctx.repoType)}
                {" private "}
              </ElCheckbox>
            </ElFormItem>
          </ElForm>
        </ElDialog>
      </div>
    </>
  );
});

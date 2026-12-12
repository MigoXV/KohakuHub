import "./ResourceDirectory.css";
import "./RepoListPage.css";
import { Link } from "react-router-dom";
import { DesignIcon } from "@shared/DesignIcon";
import {
  view,
  classes,
  display,
  bindings,
  cell,
  state,
  derived,
  storeFields,
  withDefaults,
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
      model: "模型",
      dataset: "数据集",
      space: "应用空间",
    };
    return labels[props.repoType] || "Model";
  });
  const pageTitle = derived(() => {
    const titles = {
      model: "模型",
      dataset: "数据集",
      space: "应用空间",
    };
    return titles[props.repoType] || "Models";
  });
  const pageDescription = derived(() => {
    const descriptions = {
      model: "为下一次实验寻找合适的模型。",
      dataset: "发现与分享机器学习数据集。",
      space: "发现机器学习演示与应用。",
    };
    return descriptions[props.repoType] || "";
  });
  const loading = cell(true);
  const repos = cell([]);
  const searchQuery = cell($route.query.search || "");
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
        message: "仅允许字母、数字、连字符和下划线",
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
  __life.observe(
    () => $route.query.search || "",
    (query) => {
      searchQuery.value = query;
    },
  );
  __life.onMount(() => {
    loadRepos();
    if ($route.query.focus === "search")
      requestAnimationFrame(() =>
        document.querySelector(".discovery-search input")?.focus(),
      );
  });
  const _ctx = bindings(
    {
      get props() {
        return props;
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
    <div className="container-main resource-directory discovery-page">
      <div className="resource-directory-toolbar discovery-heading">
        <div>
          <h1>{_ctx.pageTitle}</h1>
          <p>{_ctx.pageDescription}</p>
        </div>
        <div className="resource-directory-actions">
          <Link
            className="resource-directory-create"
            to={"/new?type=" + _ctx.repoType}
          >
            <span className="i-carbon-add" aria-hidden="true" /> 新建{_ctx.repoTypeLabel}
          </Link>
        </div>
      </div>
      <div className="discovery-toolbar">
        <ElInput
          className="discovery-search"
          aria-label={"搜索" + _ctx.pageTitle}
          modelValue={_ctx.searchQuery}
          onUpdateModelValue={(v) => {
            _ctx.searchQuery = v;
          }}
          placeholder={"按名称搜索" + _ctx.pageTitle + "…"}
          clearable
          slots={{ prefix: () => <DesignIcon name="search" /> }}
        />
        <ElSelect
          aria-label="排序方式"
          className="discovery-sort"
          modelValue={_ctx.sortBy}
          onUpdateModelValue={(v) => {
            _ctx.sortBy = v;
          }}
        >
          <ElOption value="updated" label="最近更新" />
          <ElOption value="created" label="最近创建" />
          <ElOption value="downloads" label="最多下载" />
          <ElOption value="likes" label="最多喜欢" />
        </ElSelect>
      </div>
      <ElSkeleton loading={_ctx.loading} rows={5} animated>
        <p className="discovery-result-count">
          {_ctx.filteredRepos.length} 个{_ctx.pageTitle}
        </p>
        <RepoList repos={_ctx.filteredRepos} type={_ctx.repoType} />
        <p className="discovery-results-end">
          已显示全部 {_ctx.filteredRepos.length} 个{_ctx.pageTitle}
        </p>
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
                {"取消"}
              </ElButton>
              <ElButton
                data-r9a10b535={""}
                type={"primary"}
                loading={_ctx.creating}
                onClick={_ctx.handleCreate}
              >
                {" 创建 "}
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
              className={classes("text-xs text-muted mt-1")}
            >
              {" 姓名 "}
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
              {" 私有 "}
            </ElCheckbox>
          </ElFormItem>
        </ElForm>
      </ElDialog>
    </div>
  );
});

import {
  Button,
  Checkbox,
  Dialog as MinaDialog,
  Loading,
} from "@eacsu/mina-ui";

import { ChoiceField, showMessage, FormField, ModelInput } from "@shared/ui";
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
} from "@shared/state";
import * as UI from "@shared/ui";
const { ElSkeleton, ElForm } = UI;
import { repoAPI, orgAPI } from "@/utils/api";
import { useAuthStore } from "@/stores/auth";
import RepositoryRows from "./RepositoryRows";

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
      showMessage.error(`Failed to load ${props.repoType}s`);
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
        showMessage.success(`${repoTypeLabel.value} created successfully`);
        showCreateDialog.value = false;
        const repoId =
          data.repo_id ||
          `${form.organization || currentUser.value}/${form.name}`;
        router.push(`/${props.repoType}s/${repoId}`);
      } catch (err) {
        showMessage.error(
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

      get showMessage() {
        return showMessage;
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
            <span className="i-carbon-add" aria-hidden="true" /> 新建
            {_ctx.repoTypeLabel}
          </Link>
        </div>
      </div>
      <div className="discovery-toolbar">
        <ModelInput
          className="discovery-search"
          aria-label={"搜索" + _ctx.pageTitle}
          value={_ctx.searchQuery}
          onValueChange={(v) => {
            _ctx.searchQuery = v;
          }}
          placeholder={"按名称搜索" + _ctx.pageTitle + "…"}
          clearable
          slots={{ prefix: () => <DesignIcon name="search" /> }}
        />
        <ChoiceField
          className="discovery-sort"
          label={"排序方式"}
          value={_ctx.sortBy}
          onValueChange={(v) => {
            _ctx.sortBy = v;
          }}
          options={[
            { value: "updated", label: "最近更新" },
            { value: "created", label: "最近创建" },
            { value: "downloads", label: "最多下载" },
            { value: "likes", label: "最多喜欢" },
          ]}
        />
      </div>
      <ElSkeleton loading={_ctx.loading} rows={5} animated>
        <p className="discovery-result-count">
          {_ctx.filteredRepos.length} 个{_ctx.pageTitle}
        </p>
        <RepositoryRows
          discovery
          repos={_ctx.filteredRepos}
          kind={_ctx.repoType + "s"}
        />
        <p className="discovery-results-end">
          已显示全部 {_ctx.filteredRepos.length} 个{_ctx.pageTitle}
        </p>
      </ElSkeleton>
      <MinaDialog
        title={`Create New ${_ctx.repoTypeLabel}`}
        size="md"
        open={!!_ctx.showCreateDialog}
        onOpenChange={($event) => {
          _ctx.showCreateDialog = $event;
        }}
        busy={!!_ctx.creating}
        footer={
          <>
            <Button
              data-r9a10b535={""}
              onClick={(_$event) => {
                _ctx.showCreateDialog = false;
              }}
            >
              {"取消"}
            </Button>
            <Button
              variant="primary"
              aria-busy={!!_ctx.creating}
              disabled={_ctx.creating}
              data-r9a10b535={""}
              onClick={_ctx.handleCreate}
            >
              {_ctx.creating && <Loading label="" />}
              {" 创建 "}
              {display(_ctx.repoTypeLabel)}
            </Button>
          </>
        }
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
          <FormField
            data-r9a10b535={""}
            label={`${_ctx.repoTypeLabel} Name`}
            prop={"name"}
          >
            <ModelInput
              data-r9a10b535={""}
              value={_ctx.form.name ?? undefined}
              onValueChange={($event) => {
                _ctx.form.name = $event;
              }}
              placeholder={`my-${_ctx.repoType}`}
            />
            <div
              data-r9a10b535={""}
              className={classes("text-xs text-muted mt-1")}
            >
              {" 姓名 "}
              {display(_ctx.currentUser)}
              {"/"}
              {display(_ctx.form.name || `${_ctx.repoType}-name`)}
            </div>
          </FormField>
          <FormField
            data-r9a10b535={""}
            label={"Organization (Optional)"}
            prop={"organization"}
          >
            <ChoiceField
              data-r9a10b535={""}
              placeholder={"Select organization or leave empty"}
              clearable={true}
              className={classes("w-full")}
              value={_ctx.form.organization}
              onValueChange={($event) => {
                _ctx.form.organization = $event;
              }}
              options={[
                ..._ctx.userOrgs.map((org) => ({
                  value: org.name,
                  label: org.name,
                })),
              ]}
            />
          </FormField>
          <FormField data-r9a10b535={""}>
            <label className="hub-check">
              <Checkbox
                checked={!!(_ctx.form.private ?? undefined)}
                onChange={(e) =>
                  (($event) => {
                    _ctx.form.private = $event;
                  })(e.target.checked)
                }
              />
              {" Make this "}
              {display(_ctx.repoType)}
              {" 私有 "}
            </label>
          </FormField>
        </ElForm>
      </MinaDialog>
    </div>
  );
});

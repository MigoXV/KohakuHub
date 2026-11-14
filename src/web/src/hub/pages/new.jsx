import {
  view,
  bindings,
  cell,
  state,
  derived,
  storeFields,
  withEvent,
} from "@shared/state";
import * as UI from "@shared/ui";
const {
  ElForm,
  ElFormItem,
  ElRadioGroup,
  ElRadioButton,
  ElSelect,
  ElOption,
  ElInput,
  ElRadio,
  ElButton,
} = UI;
import { repoAPI } from "@/utils/api";
import { useAuthStore } from "@/stores/auth";
import { ElMessage } from "@shared/ui";
export default view(function Page_new({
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
  const route = $route;
  const authStore = useAuthStore();
  const { username: currentUser, organizations: userOrgs } =
    storeFields(authStore);
  const formRef = cell(null);
  const creating = cell(false);
  const form = state({
    type: route.query.type || "model",
    owner: currentUser.value,
    name: "",
    private: false,
  });
  const rules = {
    type: [
      {
        required: true,
        message: "请选择仓库类型",
        trigger: "change",
      },
    ],
    owner: [
      {
        required: true,
        message: "请选择所有者",
        trigger: "change",
      },
    ],
    name: [
      {
        required: true,
        message: "请输入仓库名称",
        trigger: "blur",
      },
      {
        pattern: /^[a-zA-Z0-9_.-]+$/,
        message: "仅允许字母、数字、连字符、下划线和点",
        trigger: "blur",
      },
      {
        min: 2,
        message: "名称至少需要 2 个字符",
        trigger: "blur",
      },
    ],
  };
  const typeLabel = derived(() => {
    const labels = {
      model: "模型",
      dataset: "数据集",
      space: "应用空间",
    };
    return labels[form.type] || "Repository";
  });
  function getTypeDescription(type) {
    const descriptions = {
      model: "Store and share machine learning models with the community",
      dataset: "Store and share datasets for training and evaluation",
      space: "Create interactive ML demos and applications",
    };
    return descriptions[type] || "";
  }
  async function handleSubmit() {
    if (!formRef.value) return;
    await formRef.value.validate(async (valid) => {
      if (!valid) return;
      creating.value = true;
      try {
        // Backend expects:
        // {
        //   type: "model" | "dataset" | "space",
        //   name: string,
        //   organization: string | null,
        //   private: boolean,
        //   sdk: string | null (optional)
        // }
        const payload = {
          type: form.type,
          name: form.name,
          organization: form.owner !== currentUser.value ? form.owner : null,
          private: form.private,
        };
        const { data } = await repoAPI.create(payload);
        ElMessage.success(`${typeLabel.value} created successfully`);

        // Navigate to the new repository
        // Backend returns: { url: string, repo_id: string }
        const repoId = data.repo_id || `${form.owner}/${form.name}`;
        router.push(`/${form.type}s/${repoId}`);
      } catch (err) {
        ElMessage.error(
          err.response?.data?.detail || `Failed to create ${form.type}`,
        );
        console.error("Create repository error:", err);
      } finally {
        creating.value = false;
      }
    });
  }

  // Watch for type changes from query params
  __life.observe(
    () => route.query.type,
    (newType) => {
      if (newType && ["model", "dataset", "space"].includes(newType)) {
        form.type = newType;
      }
    },
  );
  const _ctx = bindings(
    {
      get router() {
        return router;
      },
      get route() {
        return route;
      },
      get authStore() {
        return authStore;
      },
      get currentUser() {
        return currentUser;
      },
      get userOrgs() {
        return userOrgs;
      },
      get formRef() {
        return formRef;
      },
      get creating() {
        return creating;
      },
      get form() {
        return form;
      },
      get rules() {
        return rules;
      },
      get typeLabel() {
        return typeLabel;
      },
      get getTypeDescription() {
        return getTypeDescription;
      },
      get handleSubmit() {
        return handleSubmit;
      },
      get repoAPI() {
        return repoAPI;
      },
      get useAuthStore() {
        return useAuthStore;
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
    <div className="container-main creation-page">
      <div className="section-heading">
        <h1>新建仓库</h1>
        <p>仓库包含项目文件及版本历史。</p>
      </div>
      <div className="creation-grid">
        <ElForm
          ref={(node) => {
            _ctx.formRef = node;
          }}
          model={_ctx.form}
          rules={_ctx.rules}
          labelPosition="top"
          onSubmit={withEvent(_ctx.handleSubmit, ["prevent"])}
        >
          <ElFormItem label="仓库类型" prop="type">
            <ElRadioGroup
              className="creation-kind-tabs"
              modelValue={_ctx.form.type}
              onUpdateModelValue={(v) => {
                _ctx.form.type = v;
              }}
            >
              {[
                ["模型", "模型"],
                ["数据集", "数据集"],
                ["应用空间", "应用空间"],
              ].map(([value, label]) => (
                <ElRadioButton key={value} value={value}>
                  {label}
                </ElRadioButton>
              ))}
            </ElRadioGroup>
          </ElFormItem>
          <p className="creation-description">
            {_ctx.form.type === "模型"
              ? "存储机器学习模型，并与社区分享。"
              : _ctx.form.type === "数据集"
                ? "存储与分享用于训练和评估的数据集。"
                : "创建交互式机器学习演示与应用。"}
          </p>
          <ElFormItem label="所有者" prop="owner">
            <ElSelect
              className="w-full"
              aria-label="所有者"
              modelValue={_ctx.form.owner}
              onUpdateModelValue={(v) => {
                _ctx.form.owner = v;
              }}
            >
              <ElOption label={_ctx.currentUser} value={_ctx.currentUser} />
              {_ctx.userOrgs.map((org) => (
                <ElOption key={org.name} label={org.name} value={org.name} />
              ))}
            </ElSelect>
          </ElFormItem>
          <ElFormItem label={_ctx.typeLabel + "名称"} prop="name">
            <ElInput
              modelValue={_ctx.form.name}
              onUpdateModelValue={(v) => {
                _ctx.form.name = v;
              }}
              placeholder={"my-awesome-" + _ctx.form.type}
            />
            <p className="field-help">
              仓库路径：{_ctx.form.owner}/ ·
              支持字母、数字、连字符、下划线和点。
            </p>
          </ElFormItem>
          <ElFormItem label="可见性">
            <ElRadioGroup
              className="creation-visibility"
              modelValue={_ctx.form.private}
              onUpdateModelValue={(v) => {
                _ctx.form.private = v;
              }}
            >
              <ElRadio value={false}>
                <span>
                  公开<small>互联网上的任何人都可以查看此仓库。</small>
                </span>
              </ElRadio>
              <ElRadio value={true}>
                <span>
                  私有<small>由你决定谁可以查看并向此仓库提交内容。</small>
                </span>
              </ElRadio>
            </ElRadioGroup>
          </ElFormItem>
          <div className="form-actions">
            <ElButton onClick={() => _ctx.$router.back()}>取消</ElButton>
            <ElButton
              type="primary"
              nativeType="submit"
              loading={_ctx.creating}
            >
              创建{_ctx.typeLabel}
            </ElButton>
          </div>
        </ElForm>
        <aside className="creation-aside">
          <h2>你的仓库</h2>
          <p>
            {_ctx.form.name
              ? _ctx.form.owner + "/" + _ctx.form.name
              : "创建前，请选择命名空间、仓库名称与可见性。"}
          </p>
        </aside>
      </div>
    </div>
  );
});

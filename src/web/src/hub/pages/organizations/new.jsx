import { view, bindings, cell, withEvent } from "@shared/state";
import * as UI from "@shared/ui";
const { ElForm, ElFormItem, ElInput, ElButton } = UI;
import { useAuthStore } from "@/stores/auth";
import { orgAPI } from "@/utils/api";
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
  const authStore = useAuthStore();
  const formRef = cell(null);
  const creating = cell(false);
  const form = cell({
    name: "",
    description: "",
  });
  const rules = {
    name: [
      {
        required: true,
        message: "请输入组织名称",
        trigger: "blur",
      },
      {
        pattern: /^[a-zA-Z0-9_-]+$/,
        message: "仅允许字母、数字、连字符和下划线",
        trigger: "blur",
      },
      {
        min: 2,
        message: "名称至少需要 2 个字符",
        trigger: "blur",
      },
    ],
  };
  function validateOrgName() {
    // Remove invalid characters but preserve case (case-insensitive matching done server-side)
    form.value.name = form.value.name.replace(/[^a-zA-Z0-9_-]/g, "");
  }
  function handleCancel() {
    router.push("/organizations");
  }
  async function handleSubmit() {
    if (!formRef.value) return;
    await formRef.value.validate(async (valid) => {
      if (!valid) return;
      creating.value = true;
      try {
        await orgAPI.create({
          name: form.value.name,
          description: form.value.description,
        });
        ElMessage.success("Organization created successfully");

        // Redirect to the new organization page
        router.push(`/organizations/${form.value.name}`);
      } catch (err) {
        console.error("Failed to create organization:", err);
        ElMessage.error(
          err.response?.data?.detail || "Failed to create organization",
        );
      } finally {
        creating.value = false;
      }
    });
  }

  // Check authentication on mount
  __life.onMount(() => {
    if (!authStore.isAuthenticated) {
      ElMessage.error("You must be logged in to create an organization");
      router.push("/login");
    }
  });
  const _ctx = bindings(
    {
      get router() {
        return router;
      },
      get authStore() {
        return authStore;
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
      get validateOrgName() {
        return validateOrgName;
      },
      get handleCancel() {
        return handleCancel;
      },
      get handleSubmit() {
        return handleSubmit;
      },
      get useAuthStore() {
        return useAuthStore;
      },
      get orgAPI() {
        return orgAPI;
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
        <h1>新建组织</h1>
        <p>协作管理仓库与团队权限。</p>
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
          <ElFormItem label="组织名称" prop="name">
            <ElInput
              modelValue={_ctx.form.name}
              onUpdateModelValue={(v) => {
                _ctx.form.name = v;
              }}
              onInput={_ctx.validateOrgName}
              placeholder="my-organization"
            />
            <p className="field-help">允许使用字母、数字、连字符和下划线。</p>
          </ElFormItem>
          <ElFormItem label="说明" prop="description">
            <ElInput
              type="textarea"
              rows={3}
              modelValue={_ctx.form.description}
              onUpdateModelValue={(v) => {
                _ctx.form.description = v;
              }}
              placeholder="介绍一下你的组织…"
            />
            <p className="field-help">选填，可稍后更新。</p>
          </ElFormItem>
          <div className="form-actions">
            <ElButton
              nativeType="submit"
              type="primary"
              loading={_ctx.creating}
            >
              创建组织
            </ElButton>
            <ElButton onClick={_ctx.handleCancel}>取消</ElButton>
          </div>
        </ElForm>
        <aside className="creation-aside">
          <h2>关于组织</h2>
          <p>在组织命名空间下创建仓库。</p>
          <p>为成员分配不同权限，统一管理仓库访问。</p>
          <p>
            创建包含 README.md 的 OrgName/OrgName 数据集，即可设置组织介绍。
          </p>
        </aside>
      </div>
    </div>
  );
});

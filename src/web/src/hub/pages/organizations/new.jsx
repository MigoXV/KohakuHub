import { view, bindings, cell, classes, withEvent } from "@shared/state";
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
        message: "Please enter organization name",
        trigger: "blur",
      },
      {
        pattern: /^[a-zA-Z0-9_-]+$/,
        message: "Only letters, numbers, hyphens and underscores allowed",
        trigger: "blur",
      },
      {
        min: 2,
        message: "Name must be at least 2 characters",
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
    <>
      <div data-r34ca5fad={""} className={classes("container-main")}>
        <div data-r34ca5fad={""} className={classes("max-w-3xl mx-auto")}>
          <h1
            data-r34ca5fad={""}
            className={classes("text-2xl md:text-3xl font-bold mb-2")}
          >
            {" Create New Organization "}
          </h1>
          <p
            data-r34ca5fad={""}
            className={classes(
              "text-sm md:text-base text-gray-600 dark:text-gray-400 mb-6 md:mb-8",
            )}
          >
            {
              " Organizations allow you to collaborate with others on repositories and manage team permissions. "
            }
          </p>
          <div data-r34ca5fad={""} className={classes("card")}>
            <ElForm
              data-r34ca5fad={""}
              ref={(node) => {
                _ctx.$refs["formRef"] = node;
                _ctx["formRef"] = node;
              }}
              model={_ctx.form}
              rules={_ctx.rules}
              labelPosition={"top"}
              onSubmit={withEvent(_ctx.handleSubmit, ["prevent"])}
            >
              <ElFormItem
                data-r34ca5fad={""}
                label={"Organization Name"}
                prop={"name"}
              >
                <ElInput
                  data-r34ca5fad={""}
                  modelValue={_ctx.form.name ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.form.name = $event;
                  }}
                  placeholder={"my-organization"}
                  size={"large"}
                  onInput={_ctx.validateOrgName}
                ></ElInput>
                <div
                  data-r34ca5fad={""}
                  className={classes("text-xs text-gray-500 mt-1")}
                >
                  <div
                    data-r34ca5fad={""}
                    className={classes(
                      "i-carbon-information inline-block mr-1",
                    )}
                  ></div>
                  {
                    " Letters (case-insensitive), numbers, hyphens and underscores allowed "
                  }
                </div>
              </ElFormItem>
              <ElFormItem
                data-r34ca5fad={""}
                label={"Description"}
                prop={"description"}
              >
                <ElInput
                  data-r34ca5fad={""}
                  modelValue={_ctx.form.description ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.form.description = $event;
                  }}
                  type={"textarea"}
                  rows={4}
                  placeholder={"Describe your organization..."}
                  size={"large"}
                ></ElInput>
                <div
                  data-r34ca5fad={""}
                  className={classes("text-xs text-gray-500 mt-1")}
                >
                  {" Optional - You can add or update this later "}
                </div>
              </ElFormItem>
              <div data-r34ca5fad={""} className={classes("flex gap-3 mt-6")}>
                <ElButton
                  data-r34ca5fad={""}
                  type={"primary"}
                  size={"large"}
                  nativeType={"submit"}
                  loading={_ctx.creating}
                  className={classes("flex-1")}
                >
                  <div
                    data-r34ca5fad={""}
                    className={classes("i-carbon-add mr-2")}
                  ></div>
                  {" Create Organization "}
                </ElButton>
                <ElButton
                  data-r34ca5fad={""}
                  size={"large"}
                  onClick={_ctx.handleCancel}
                >
                  {"Cancel"}
                </ElButton>
              </div>
            </ElForm>
          </div>
          <div data-r34ca5fad={""} className={classes("mt-8 space-y-4")}>
            <div
              data-r34ca5fad={""}
              className={classes("card bg-blue-50 dark:bg-blue-900/20")}
            >
              <div
                data-r34ca5fad={""}
                className={classes("flex items-start gap-3")}
              >
                <div
                  data-r34ca5fad={""}
                  className={classes(
                    "i-carbon-information text-2xl text-blue-500 flex-shrink-0",
                  )}
                ></div>
                <div data-r34ca5fad={""}>
                  <h3
                    data-r34ca5fad={""}
                    className={classes("font-semibold mb-2")}
                  >
                    {"About Organizations"}
                  </h3>
                  <ul
                    data-r34ca5fad={""}
                    className={classes(
                      "text-sm text-gray-600 dark:text-gray-400 space-y-1",
                    )}
                  >
                    <li data-r34ca5fad={""}>
                      {
                        "• Create repositories under your organization namespace"
                      }
                    </li>
                    <li data-r34ca5fad={""}>
                      {"• Add team members with different permission levels"}
                    </li>
                    <li data-r34ca5fad={""}>
                      {
                        " • Manage access control for all organization repositories "
                      }
                    </li>
                    <li data-r34ca5fad={""}>
                      {" • Create an organization card by making a "}
                      <code
                        data-r34ca5fad={""}
                        className={classes(
                          "px-1 bg-gray-200 dark:bg-gray-700 rounded",
                        )}
                      >
                        {"OrgName/OrgName"}
                      </code>
                      {" dataset with a README.md "}
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
});

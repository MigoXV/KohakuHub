import {
  view,
  bindings,
  cell,
  state,
  derived,
  storeFields,
  classes,
  display,
  each,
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
        message: "Please select repository type",
        trigger: "change",
      },
    ],
    owner: [
      {
        required: true,
        message: "Please select owner",
        trigger: "change",
      },
    ],
    name: [
      {
        required: true,
        message: "Please enter repository name",
        trigger: "blur",
      },
      {
        pattern: /^[a-zA-Z0-9_.-]+$/,
        message:
          "Only letters, numbers, hyphens, underscores, and dots allowed",
        trigger: "blur",
      },
      {
        min: 2,
        message: "Name must be at least 2 characters",
        trigger: "blur",
      },
    ],
  };
  const typeLabel = derived(() => {
    const labels = {
      model: "Model",
      dataset: "Dataset",
      space: "Space",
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
    <>
      <div data-r1596f8fb={""} className={classes("container-main")}>
        <div data-r1596f8fb={""} className={classes("max-w-3xl mx-auto")}>
          <h1
            data-r1596f8fb={""}
            className={classes("text-2xl md:text-3xl font-bold mb-2")}
          >
            {"Create New Repository"}
          </h1>
          <p
            data-r1596f8fb={""}
            className={classes(
              "text-sm md:text-base text-gray-600 dark:text-gray-400 mb-6 md:mb-8",
            )}
          >
            {
              " A repository contains all project files, including revision history. "
            }
          </p>
          <div data-r1596f8fb={""} className={classes("card")}>
            <ElForm
              data-r1596f8fb={""}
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
                data-r1596f8fb={""}
                label={"Repository Type"}
                prop={"type"}
              >
                <div data-r1596f8fb={""} className={classes("w-full")}>
                  <ElRadioGroup
                    data-r1596f8fb={""}
                    modelValue={_ctx.form.type ?? undefined}
                    onUpdateModelValue={($event) => {
                      _ctx.form.type = $event;
                    }}
                    size={"large"}
                    className={classes(
                      "w-full grid grid-cols-1 sm:grid-cols-3 gap-2",
                    )}
                  >
                    <ElRadioButton data-r1596f8fb={""} value={"model"}>
                      <div
                        data-r1596f8fb={""}
                        className={classes(
                          "flex items-center justify-center gap-2 py-2",
                        )}
                      >
                        <div
                          data-r1596f8fb={""}
                          className={classes("i-carbon-model text-xl")}
                        ></div>
                        <span data-r1596f8fb={""}>{"Model"}</span>
                      </div>
                    </ElRadioButton>
                    <ElRadioButton data-r1596f8fb={""} value={"dataset"}>
                      <div
                        data-r1596f8fb={""}
                        className={classes(
                          "flex items-center justify-center gap-2 py-2",
                        )}
                      >
                        <div
                          data-r1596f8fb={""}
                          className={classes("i-carbon-data-table text-xl")}
                        ></div>
                        <span data-r1596f8fb={""}>{"Dataset"}</span>
                      </div>
                    </ElRadioButton>
                    <ElRadioButton data-r1596f8fb={""} value={"space"}>
                      <div
                        data-r1596f8fb={""}
                        className={classes(
                          "flex items-center justify-center gap-2 py-2",
                        )}
                      >
                        <div
                          data-r1596f8fb={""}
                          className={classes("i-carbon-application text-xl")}
                        ></div>
                        <span data-r1596f8fb={""}>{"Space"}</span>
                      </div>
                    </ElRadioButton>
                  </ElRadioGroup>
                </div>
                <div
                  data-r1596f8fb={""}
                  className={classes(
                    "text-xs text-gray-500 dark:text-gray-400 mt-2",
                  )}
                >
                  {display(_ctx.getTypeDescription(_ctx.form.type))}
                </div>
              </ElFormItem>
              <ElFormItem data-r1596f8fb={""} label={"Owner"} prop={"owner"}>
                <ElSelect
                  data-r1596f8fb={""}
                  modelValue={_ctx.form.owner ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.form.owner = $event;
                  }}
                  placeholder={"Select owner"}
                  size={"large"}
                  className={classes("w-full")}
                >
                  <ElOption
                    data-r1596f8fb={""}
                    label={_ctx.currentUser}
                    value={_ctx.currentUser}
                  >
                    <div
                      data-r1596f8fb={""}
                      className={classes("flex items-center gap-2")}
                    >
                      <div
                        data-r1596f8fb={""}
                        className={classes("i-carbon-user-avatar")}
                      ></div>
                      <span data-r1596f8fb={""}>
                        {display(_ctx.currentUser)}
                      </span>
                      <span
                        data-r1596f8fb={""}
                        className={classes("text-xs text-gray-500")}
                      >
                        {"(Personal)"}
                      </span>
                    </div>
                  </ElOption>
                  <>
                    {each(
                      _ctx.userOrgs,
                      (org, ___index) => (
                        <ElOption
                          data-r1596f8fb={""}
                          key={org.name}
                          label={org.name}
                          value={org.name}
                        >
                          <div
                            data-r1596f8fb={""}
                            className={classes("flex items-center gap-2")}
                          >
                            <div
                              data-r1596f8fb={""}
                              className={classes("i-carbon-enterprise")}
                            ></div>
                            <span data-r1596f8fb={""}>{display(org.name)}</span>
                            <span
                              data-r1596f8fb={""}
                              className={classes("text-xs text-gray-500")}
                            >
                              {"(Organization)"}
                            </span>
                          </div>
                        </ElOption>
                      ),
                      undefined,
                    )}
                  </>
                </ElSelect>
              </ElFormItem>
              <ElFormItem
                data-r1596f8fb={""}
                label={`${_ctx.typeLabel} Name`}
                prop={"name"}
              >
                <ElInput
                  data-r1596f8fb={""}
                  modelValue={_ctx.form.name ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.form.name = $event;
                  }}
                  placeholder={`my-awesome-${_ctx.form.type}`}
                  size={"large"}
                  slots={{
                    prepend: (__slot) => (
                      <>
                        <span
                          data-r1596f8fb={""}
                          className={classes("text-gray-600")}
                        >
                          {display(_ctx.form.owner)}
                          {"/"}
                        </span>
                      </>
                    ),
                  }}
                ></ElInput>
                <div
                  data-r1596f8fb={""}
                  className={classes("text-xs text-gray-500 mt-1")}
                >
                  <div
                    data-r1596f8fb={""}
                    className={classes(
                      "i-carbon-information inline-block mr-1",
                    )}
                  ></div>
                  {
                    " Use letters, numbers, hyphens, underscores, and dots only "
                  }
                </div>
              </ElFormItem>
              <ElFormItem data-r1596f8fb={""} label={"Visibility"}>
                <ElRadioGroup
                  data-r1596f8fb={""}
                  modelValue={_ctx.form.private ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.form.private = $event;
                  }}
                  size={"large"}
                >
                  <ElRadio
                    data-r1596f8fb={""}
                    value={false}
                    className={classes("mb-3")}
                  >
                    <div
                      data-r1596f8fb={""}
                      className={classes("flex items-start gap-2")}
                    >
                      <div
                        data-r1596f8fb={""}
                        className={classes(
                          "i-carbon-unlocked text-xl text-green-500",
                        )}
                      ></div>
                      <div data-r1596f8fb={""}>
                        <div
                          data-r1596f8fb={""}
                          className={classes("font-semibold")}
                        >
                          {"Public"}
                        </div>
                        <div
                          data-r1596f8fb={""}
                          className={classes(
                            "text-xs text-gray-600 dark:text-gray-400",
                          )}
                        >
                          {" Anyone on the internet can see this repository "}
                        </div>
                      </div>
                    </div>
                  </ElRadio>
                  <ElRadio data-r1596f8fb={""} value={true}>
                    <div
                      data-r1596f8fb={""}
                      className={classes("flex items-start gap-2")}
                    >
                      <div
                        data-r1596f8fb={""}
                        className={classes(
                          "i-carbon-locked text-xl text-orange-500",
                        )}
                      ></div>
                      <div data-r1596f8fb={""}>
                        <div
                          data-r1596f8fb={""}
                          className={classes("font-semibold")}
                        >
                          {"Private"}
                        </div>
                        <div
                          data-r1596f8fb={""}
                          className={classes(
                            "text-xs text-gray-600 dark:text-gray-400",
                          )}
                        >
                          {
                            " You choose who can see and commit to this repository "
                          }
                        </div>
                      </div>
                    </div>
                  </ElRadio>
                </ElRadioGroup>
              </ElFormItem>
              <div
                data-r1596f8fb={""}
                className={classes(
                  "flex flex-col-reverse sm:flex-row gap-3 mt-8 pt-6 border-t border-gray-200 dark:border-gray-700",
                )}
              >
                <ElButton
                  data-r1596f8fb={""}
                  size={"large"}
                  onClick={(_$event) => {
                    _ctx.$router.back();
                  }}
                  className={classes("w-full sm:w-auto")}
                >
                  {" Cancel "}
                </ElButton>
                <ElButton
                  data-r1596f8fb={""}
                  type={"primary"}
                  size={"large"}
                  loading={_ctx.creating}
                  onClick={_ctx.handleSubmit}
                  className={classes("w-full sm:w-auto")}
                >
                  <div
                    data-r1596f8fb={""}
                    className={classes("i-carbon-add inline-block mr-1")}
                  ></div>
                  {" Create "}
                  {display(_ctx.typeLabel)}
                </ElButton>
              </div>
            </ElForm>
          </div>
        </div>
      </div>
    </>
  );
});

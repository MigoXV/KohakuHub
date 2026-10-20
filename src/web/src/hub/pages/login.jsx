import { view, bindings, cell, state, classes, withEvent } from "@shared/state";
import { RouterLink } from "@shared/router";
import * as UI from "@shared/ui";
const { ElForm, ElFormItem, ElInput, ElButton } = UI;
import { useAuthStore } from "@/stores/auth";
import { ElMessage } from "@shared/ui";
import axios from "axios";
export default view(function Page_login({
  props: __props,
  lifecycle: __life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  const route = $route;
  const router = $router;
  const authStore = useAuthStore();
  const formRef = cell(null);
  const loading = cell(false);
  const siteConfig = cell(null);
  const form = state({
    username: "",
    password: "",
  });
  const rules = {
    username: [
      {
        required: true,
        message: "Please enter username",
        trigger: "blur",
      },
    ],
    password: [
      {
        required: true,
        message: "Please enter password",
        trigger: "blur",
      },
    ],
  };
  async function loadSiteConfig() {
    try {
      const { data } = await axios.get("/api/site-config");
      siteConfig.value = data;
    } catch (err) {
      console.error("Failed to load site config:", err);
    }
  }
  async function handleSubmit() {
    if (!formRef.value) return;
    await formRef.value.validate(async (valid) => {
      if (!valid) return;
      loading.value = true;
      try {
        await authStore.login(form);
        ElMessage.success("Login successful");

        // Check for return URL query parameter
        const returnUrl = route.query.return;
        if (returnUrl) {
          router.push(decodeURIComponent(returnUrl));
        } else {
          router.push("/");
        }
      } catch (err) {
        ElMessage.error(err.response?.data?.detail || "Login failed");
      } finally {
        loading.value = false;
      }
    });
  }
  __life.onMount(() => {
    loadSiteConfig();
  });
  const _ctx = bindings(
    {
      get route() {
        return route;
      },
      get router() {
        return router;
      },
      get authStore() {
        return authStore;
      },
      get formRef() {
        return formRef;
      },
      get loading() {
        return loading;
      },
      get siteConfig() {
        return siteConfig;
      },
      get form() {
        return form;
      },
      get rules() {
        return rules;
      },
      get loadSiteConfig() {
        return loadSiteConfig;
      },
      get handleSubmit() {
        return handleSubmit;
      },
      get useAuthStore() {
        return useAuthStore;
      },
      get ElMessage() {
        return ElMessage;
      },
      get axios() {
        return axios;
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
      <div
        data-rae0c7793={""}
        className={classes(
          "min-h-[calc(100vh-16rem)] flex items-center justify-center",
        )}
      >
        <div data-rae0c7793={""} className={classes("card w-full max-w-md")}>
          <h1
            data-rae0c7793={""}
            className={classes("text-2xl font-bold mb-6 text-center")}
          >
            {"Login to KohakuHub"}
          </h1>
          <ElForm
            data-rae0c7793={""}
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
              data-rae0c7793={""}
              label={"Username"}
              prop={"username"}
            >
              <ElInput
                data-rae0c7793={""}
                modelValue={_ctx.form.username ?? undefined}
                onUpdateModelValue={($event) => {
                  _ctx.form.username = $event;
                }}
                placeholder={"Enter your username"}
                size={"large"}
              ></ElInput>
            </ElFormItem>
            <ElFormItem
              data-rae0c7793={""}
              label={"Password"}
              prop={"password"}
            >
              <ElInput
                data-rae0c7793={""}
                modelValue={_ctx.form.password ?? undefined}
                onUpdateModelValue={($event) => {
                  _ctx.form.password = $event;
                }}
                type={"password"}
                placeholder={"Enter your password"}
                size={"large"}
                showPassword={true}
              ></ElInput>
            </ElFormItem>
            <ElButton
              data-rae0c7793={""}
              type={"primary"}
              size={"large"}
              className={classes("w-full")}
              loading={_ctx.loading}
              onClick={_ctx.handleSubmit}
            >
              {" Login "}
            </ElButton>
          </ElForm>
          {!_ctx.siteConfig?.invitation_only ? (
            <div
              data-rae0c7793={""}
              className={classes(
                "mt-4 text-center text-sm text-gray-600 dark:text-gray-400",
              )}
            >
              {" Don't have an account? "}
              <RouterLink
                data-rae0c7793={""}
                to={"/register"}
                className={classes(
                  "text-blue-500 dark:text-blue-400 hover:underline",
                )}
              >
                {" Sign up "}
              </RouterLink>
            </div>
          ) : (
            <div
              data-rae0c7793={""}
              className={classes(
                "mt-4 text-center text-sm text-gray-600 dark:text-gray-400",
              )}
            >
              <div
                data-rae0c7793={""}
                className={classes("i-carbon-locked inline-block mr-1")}
              ></div>
              {
                " Registration is invitation-only. Contact the administrator if you don't have an account. "
              }
            </div>
          )}
        </div>
      </div>
    </>
  );
});

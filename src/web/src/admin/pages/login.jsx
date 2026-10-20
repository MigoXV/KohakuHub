import {
  view,
  bindings,
  cell,
  classes,
  display,
  withEvent,
} from "@shared/state";
import * as UI from "@shared/ui";
const { ElForm, ElFormItem, ElInput, ElButton, ElAlert } = UI;
import { useAdminStore } from "@admin/stores/admin";
import { ElMessage } from "@shared/ui";
import "./login.css";
export default view(function Page_login({
  props: __props,
  lifecycle: ___life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  const router = $router;
  const adminStore = useAdminStore();
  const tokenInput = cell("");
  const loading = cell(false);
  async function handleLogin() {
    if (!tokenInput.value) {
      ElMessage.error("Please enter admin token");
      return;
    }
    loading.value = true;
    try {
      const success = await adminStore.login(tokenInput.value);
      if (success) {
        ElMessage.success("Login successful");
        router.push("/");
      } else {
        ElMessage.error("Invalid admin token");
        tokenInput.value = "";
      }
    } catch (error) {
      console.error("Login error:", error);
      ElMessage.error(error.response?.data?.detail?.error || "Login failed");
      tokenInput.value = "";
    } finally {
      loading.value = false;
    }
  }
  const _ctx = bindings(
    {
      get router() {
        return router;
      },
      get adminStore() {
        return adminStore;
      },
      get tokenInput() {
        return tokenInput;
      },
      get loading() {
        return loading;
      },
      get handleLogin() {
        return handleLogin;
      },
      get useAdminStore() {
        return useAdminStore;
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
      <div data-r15ab608f={""} className={classes("login-container")}>
        <div data-r15ab608f={""} className={classes("login-card")}>
          <div data-r15ab608f={""} className={classes("login-header")}>
            <div
              data-r15ab608f={""}
              className={classes(
                "i-carbon-security text-4xl text-blue-600 dark:text-blue-400 mb-4",
              )}
            ></div>
            <h1
              data-r15ab608f={""}
              className={classes(
                "text-3xl font-bold mb-2 text-gray-900 dark:text-gray-100",
              )}
            >
              {" KohakuHub Admin "}
            </h1>
            <p
              data-r15ab608f={""}
              className={classes("text-gray-600 dark:text-gray-400")}
            >
              {" Enter your admin token to continue "}
            </p>
          </div>
          <ElForm
            data-r15ab608f={""}
            onSubmit={withEvent(_ctx.handleLogin, ["prevent"])}
            className={classes("login-form")}
          >
            <ElFormItem data-r15ab608f={""}>
              <ElInput
                data-r15ab608f={""}
                modelValue={_ctx.tokenInput ?? undefined}
                onUpdateModelValue={($event) => {
                  _ctx.tokenInput = $event;
                }}
                type={"password"}
                placeholder={"Admin Token"}
                size={"large"}
                prefixIcon={"Lock"}
                showPassword={true}
                autocomplete={"off"}
              ></ElInput>
            </ElFormItem>
            <ElButton
              data-r15ab608f={""}
              type={"primary"}
              size={"large"}
              loading={_ctx.loading}
              nativeType={"submit"}
              className={classes("w-full")}
            >
              {display(_ctx.loading ? "Verifying..." : "Login")}
            </ElButton>
          </ElForm>
          <div data-r15ab608f={""} className={classes("login-footer")}>
            <ElAlert
              data-r15ab608f={""}
              type={"info"}
              closable={false}
              showIcon={true}
            >
              <p data-r15ab608f={""} className={classes("text-sm")}>
                {
                  " Admin token can be found in your environment configuration: "
                }
                <code
                  data-r15ab608f={""}
                  className={classes(
                    "bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded",
                  )}
                >
                  {" KOHAKU_HUB_ADMIN_SECRET_TOKEN "}
                </code>
              </p>
            </ElAlert>
          </div>
        </div>
      </div>
    </>
  );
});

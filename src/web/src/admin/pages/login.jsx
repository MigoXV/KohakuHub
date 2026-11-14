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
        ElMessage.success("登录成功");
        router.push("/");
      } else {
        ElMessage.error("Invalid admin token");
        tokenInput.value = "";
      }
    } catch (error) {
      console.error("Login error:", error);
      ElMessage.error(error.response?.data?.detail?.error || "登录失败");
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
                "i-carbon-security text-4xl text-accent dark:text-accent mb-4",
              )}
            ></div>
            <h1
              data-r15ab608f={""}
              className={classes(
                "text-3xl font-bold mb-2 text-ink dark:text-ink",
              )}
            >
              {" KohakuHub 管理后台 "}
            </h1>
            <p
              data-r15ab608f={""}
              className={classes("text-muted dark:text-muted")}
            >
              {" 请输入管理员令牌以继续 "}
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
                placeholder={"管理员令牌"}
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
              {display(_ctx.loading ? "验证中…" : "登录")}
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
                {" 管理员令牌位于环境配置中： "}
                <code
                  data-r15ab608f={""}
                  className={classes(
                    "bg-subtle dark:bg-page px-2 py-1 rounded",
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

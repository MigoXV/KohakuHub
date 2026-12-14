import { Button, Loading } from "@eacsu/mina-ui";
import { showMessage, FormField, ModelInput } from "@shared/ui";
import {
  view,
  bindings,
  cell,
  classes,
  display,
  withEvent,
} from "@shared/state";
import * as UI from "@shared/ui";
const { ElForm, ElAlert } = UI;
import { useAdminStore } from "@admin/stores/admin";

import { DesignIcon } from "@shared/DesignIcon";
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
      showMessage.error("请输入管理员令牌");
      return;
    }
    loading.value = true;
    try {
      const success = await adminStore.login(tokenInput.value);
      if (success) {
        router.push("/");
      } else {
        showMessage.error("管理员令牌无效");
        tokenInput.value = "";
      }
    } catch (error) {
      console.error("Login error:", error);
      showMessage.error(error.response?.data?.detail?.error || "登录失败");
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
    <>
      <div data-r15ab608f={""} className={classes("login-container")}>
        <div data-r15ab608f={""} className={classes("login-card")}>
          <div data-r15ab608f={""} className={classes("login-header")}>
            <DesignIcon name="brand" />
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
            <FormField data-r15ab608f={""}>
              <ModelInput
                data-r15ab608f={""}
                value={_ctx.tokenInput ?? undefined}
                onValueChange={($event) => {
                  _ctx.tokenInput = $event;
                }}
                type={"password"}
                placeholder={"管理员令牌"}
                prefixIcon={"Lock"}
                showPassword={true}
                autocomplete={"off"}
              />
            </FormField>
            <Button
              variant="primary"
              type={"submit"}
              data-size={"large"}
              aria-busy={!!_ctx.loading}
              disabled={_ctx.loading}
              data-r15ab608f={""}
              className={classes("w-full")}
            >
              {_ctx.loading && <Loading label="" />}
              {display(_ctx.loading ? "验证中…" : "登录")}
            </Button>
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

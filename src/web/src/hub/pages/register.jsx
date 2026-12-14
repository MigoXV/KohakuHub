import { Button, Loading } from "@eacsu/mina-ui";
import { showMessage, FormField, ModelInput } from "@shared/ui";
import { view, bindings, cell, state, classes, withEvent } from "@shared/state";
import { RouterLink } from "@shared/router";
import * as UI from "@shared/ui";
const { ElForm } = UI;
import { useAuthStore } from "@/stores/auth";

import axios from "axios";
export default view(function Page_register({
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
  const invitationToken = cell(route.query.invitation || null);
  const form = state({
    username: "",
    email: "",
    password: "",
  });
  const rules = {
    username: [
      {
        required: true,
        message: "请输入用户名",
        trigger: "blur",
      },
      {
        min: 3,
        message: "用户名至少需要 3 个字符",
        trigger: "blur",
      },
    ],
    email: [
      {
        required: true,
        message: "请输入邮箱",
        trigger: "blur",
      },
      {
        type: "email",
        message: "请输入有效的邮箱地址",
        trigger: "blur",
      },
    ],
    password: [
      {
        required: true,
        message: "请输入密码",
        trigger: "blur",
      },
      {
        min: 6,
        message: "密码至少需要 6 个字符",
        trigger: "blur",
      },
    ],
  };
  async function loadSiteConfig() {
    try {
      const { data } = await axios.get("/api/site-config");
      siteConfig.value = data;

      // If invitation-only and no invitation, user shouldn't be here
      if (data.invitation_only && !invitationToken.value) {
        showMessage.warning("Registration requires an invitation");
      }
    } catch (err) {
      console.error("Failed to load site config:", err);
    }
  }
  async function handleSubmit() {
    if (!formRef.value || loading.value) return;
    await formRef.value.validate(async (valid) => {
      if (!valid) return;
      loading.value = true;
      try {
        // Add invitation token to registration if present
        const registerData = {
          ...form,
        };
        if (invitationToken.value) {
          registerData.invitation_token = invitationToken.value;
        }
        const result = await authStore.register(registerData);
        showMessage.success(result.message || "注册成功");

        // Auto login if email verified
        if (result.email_verified) {
          await authStore.login({
            username: form.username,
            password: form.password,
          });

          // Redirect based on context
          const returnUrl = route.query.return;
          if (returnUrl) {
            router.push(decodeURIComponent(returnUrl));
          } else if (invitationToken.value) {
            // If registered with invitation, redirect to home
            router.push("/");
          } else {
            router.push("/");
          }
        } else {
          router.push("/login");
        }
      } catch (err) {
        showMessage.error(err.response?.data?.detail || "Registration failed");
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
      get invitationToken() {
        return invitationToken;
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
      get showMessage() {
        return showMessage;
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
      <div data-r82414703={""} className={classes("auth-page")}>
        {_ctx.siteConfig?.invitation_only && !_ctx.invitationToken ? (
          <div
            data-r82414703={""}
            className={classes("auth-panel text-center")}
          >
            <div
              data-r82414703={""}
              className={classes(
                "i-carbon-locked text-6xl text-muted mb-4 inline-block",
              )}
            ></div>
            <h1
              data-r82414703={""}
              className={classes("text-2xl font-bold mb-4")}
            >
              {"仅限邀请注册"}
            </h1>
            <p
              data-r82414703={""}
              className={classes("text-muted dark:text-muted mb-6")}
            >
              {
                " This site requires an invitation to create an account. Please contact the administrator for an invitation link. "
              }
            </p>
            <Button
              variant="primary"
              data-r82414703={""}
              onClick={(_$event) => {
                _ctx.$router.push("/login");
              }}
            >
              {" 前往登录 "}
            </Button>
          </div>
        ) : (
          <div data-r82414703={""} className={classes("auth-panel")}>
            <h1 data-r82414703={""} className={classes("auth-title")}>
              {"创建账户"}
            </h1>
            {_ctx.invitationToken ? (
              <div
                data-r82414703={""}
                className={classes(
                  "mb-4 p-3 bg-page dark:bg-page border border-emphasis dark:border-emphasis rounded",
                )}
              >
                <div
                  data-r82414703={""}
                  className={classes("flex items-start gap-2 text-sm")}
                >
                  <div
                    data-r82414703={""}
                    className={classes("i-carbon-email text-accent text-lg")}
                  ></div>
                  <div data-r82414703={""}>
                    <div
                      data-r82414703={""}
                      className={classes(
                        "font-semibold text-accent dark:text-accent",
                      )}
                    >
                      {" Using Invitation "}
                    </div>
                    <div
                      data-r82414703={""}
                      className={classes("text-accent dark:text-accent")}
                    >
                      {" You're registering with an invitation link "}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
            <ElForm
              data-r82414703={""}
              ref={(node) => {
                _ctx.$refs["formRef"] = node;
                _ctx["formRef"] = node;
              }}
              model={_ctx.form}
              rules={_ctx.rules}
              labelPosition={"top"}
              noValidate
              onSubmit={withEvent(_ctx.handleSubmit, ["prevent"])}
            >
              <FormField data-r82414703={""} label={"用户名"} prop={"username"}>
                <ModelInput
                  data-r82414703={""}
                  value={_ctx.form.username ?? undefined}
                  onValueChange={($event) => {
                    _ctx.form.username = $event;
                  }}
                  placeholder={"设置用户名"}
                  autoComplete="username"
                />
              </FormField>
              <FormField data-r82414703={""} label={"邮箱"} prop={"email"}>
                <ModelInput
                  data-r82414703={""}
                  value={_ctx.form.email ?? undefined}
                  onValueChange={($event) => {
                    _ctx.form.email = $event;
                  }}
                  type={"email"}
                  placeholder={"your@email.com"}
                  autoComplete="email"
                />
              </FormField>
              <FormField data-r82414703={""} label={"密码"} prop={"password"}>
                <ModelInput
                  data-r82414703={""}
                  value={_ctx.form.password ?? undefined}
                  onValueChange={($event) => {
                    _ctx.form.password = $event;
                  }}
                  type={"password"}
                  placeholder={"设置密码"}
                  autoComplete="new-password"
                  showPassword={true}
                />
              </FormField>
              <Button
                variant="primary"
                type={"submit"}
                aria-busy={!!_ctx.loading}
                disabled={_ctx.loading}
                data-r82414703={""}
                className={classes("w-full")}
              >
                {_ctx.loading && <Loading label="" />}
                {" 注册 "}
              </Button>
            </ElForm>
            <div
              data-r82414703={""}
              className={classes(
                "mt-4 text-center text-sm text-muted dark:text-muted",
              )}
            >
              {" 已有账户？ "}
              <RouterLink
                data-r82414703={""}
                to={"/login"}
                className={classes(
                  "text-accent dark:text-accent hover:underline",
                )}
              >
                {" 登录 "}
              </RouterLink>
            </div>
          </div>
        )}
      </div>
    </>
  );
});

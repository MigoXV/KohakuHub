import { view, bindings, cell, state, classes, withEvent } from "@shared/state";
import { RouterLink } from "@shared/router";
import * as UI from "@shared/ui";
const { ElButton, ElForm, ElFormItem, ElInput } = UI;
import { useAuthStore } from "@/stores/auth";
import { ElMessage } from "@shared/ui";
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
        message: "Please enter username",
        trigger: "blur",
      },
      {
        min: 3,
        message: "Username must be at least 3 characters",
        trigger: "blur",
      },
    ],
    email: [
      {
        required: true,
        message: "Please enter email",
        trigger: "blur",
      },
      {
        type: "email",
        message: "Please enter valid email",
        trigger: "blur",
      },
    ],
    password: [
      {
        required: true,
        message: "Please enter password",
        trigger: "blur",
      },
      {
        min: 6,
        message: "Password must be at least 6 characters",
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
        ElMessage.warning("Registration requires an invitation");
      }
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
        // Add invitation token to registration if present
        const registerData = {
          ...form,
        };
        if (invitationToken.value) {
          registerData.invitation_token = invitationToken.value;
        }
        const result = await authStore.register(registerData);
        ElMessage.success(result.message || "Registration successful");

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
        ElMessage.error(err.response?.data?.detail || "Registration failed");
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
        data-r82414703={""}
        className={classes(
          "min-h-[calc(100vh-16rem)] flex items-center justify-center",
        )}
      >
        {_ctx.siteConfig?.invitation_only && !_ctx.invitationToken ? (
          <div
            data-r82414703={""}
            className={classes("card w-full max-w-md text-center")}
          >
            <div
              data-r82414703={""}
              className={classes(
                "i-carbon-locked text-6xl text-gray-400 mb-4 inline-block",
              )}
            ></div>
            <h1
              data-r82414703={""}
              className={classes("text-2xl font-bold mb-4")}
            >
              {"Registration is Invitation-Only"}
            </h1>
            <p
              data-r82414703={""}
              className={classes("text-gray-600 dark:text-gray-400 mb-6")}
            >
              {
                " This site requires an invitation to create an account. Please contact the administrator for an invitation link. "
              }
            </p>
            <ElButton
              data-r82414703={""}
              type={"primary"}
              onClick={(_$event) => {
                _ctx.$router.push("/login");
              }}
            >
              {" Go to Login "}
            </ElButton>
          </div>
        ) : (
          <div data-r82414703={""} className={classes("card w-full max-w-md")}>
            <h1
              data-r82414703={""}
              className={classes("text-2xl font-bold mb-6 text-center")}
            >
              {"Create Account"}
            </h1>
            {_ctx.invitationToken ? (
              <div
                data-r82414703={""}
                className={classes(
                  "mb-4 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded",
                )}
              >
                <div
                  data-r82414703={""}
                  className={classes("flex items-start gap-2 text-sm")}
                >
                  <div
                    data-r82414703={""}
                    className={classes("i-carbon-email text-blue-600 text-lg")}
                  ></div>
                  <div data-r82414703={""}>
                    <div
                      data-r82414703={""}
                      className={classes(
                        "font-semibold text-blue-800 dark:text-blue-200",
                      )}
                    >
                      {" Using Invitation "}
                    </div>
                    <div
                      data-r82414703={""}
                      className={classes("text-blue-700 dark:text-blue-300")}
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
              onSubmit={withEvent(_ctx.handleSubmit, ["prevent"])}
            >
              <ElFormItem
                data-r82414703={""}
                label={"Username"}
                prop={"username"}
              >
                <ElInput
                  data-r82414703={""}
                  modelValue={_ctx.form.username ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.form.username = $event;
                  }}
                  placeholder={"Choose a username"}
                  size={"large"}
                ></ElInput>
              </ElFormItem>
              <ElFormItem data-r82414703={""} label={"Email"} prop={"email"}>
                <ElInput
                  data-r82414703={""}
                  modelValue={_ctx.form.email ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.form.email = $event;
                  }}
                  type={"email"}
                  placeholder={"your@email.com"}
                  size={"large"}
                ></ElInput>
              </ElFormItem>
              <ElFormItem
                data-r82414703={""}
                label={"Password"}
                prop={"password"}
              >
                <ElInput
                  data-r82414703={""}
                  modelValue={_ctx.form.password ?? undefined}
                  onUpdateModelValue={($event) => {
                    _ctx.form.password = $event;
                  }}
                  type={"password"}
                  placeholder={"Create a password"}
                  size={"large"}
                  showPassword={true}
                ></ElInput>
              </ElFormItem>
              <ElButton
                data-r82414703={""}
                type={"primary"}
                size={"large"}
                className={classes("w-full")}
                loading={_ctx.loading}
                onClick={_ctx.handleSubmit}
              >
                {" Sign Up "}
              </ElButton>
            </ElForm>
            <div
              data-r82414703={""}
              className={classes(
                "mt-4 text-center text-sm text-gray-600 dark:text-gray-400",
              )}
            >
              {" Already have an account? "}
              <RouterLink
                data-r82414703={""}
                to={"/login"}
                className={classes(
                  "text-blue-500 dark:text-blue-400 hover:underline",
                )}
              >
                {" Login "}
              </RouterLink>
            </div>
          </div>
        )}
      </div>
    </>
  );
});

import { view, bindings, cell, classes, display } from "@shared/state";
import * as UI from "@shared/ui";
const { ElSkeleton, ElButton, ElTag } = UI;
import { useAuthStore } from "@/stores/auth";
import { invitationAPI } from "@/utils/api";
import { ElMessage } from "@shared/ui";
import dayjs from "dayjs";
export default view(function Page__token_({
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
  const loading = cell(true);
  const accepting = cell(false);
  const invitation = cell(null);
  const error = cell(null);
  function formatDate(date) {
    return dayjs(date).format("MMM D, YYYY [at] h:mm A");
  }
  function getRoleType(role) {
    switch (role) {
      case "super-admin":
        return "danger";
      case "admin":
        return "warning";
      case "member":
        return "info";
      case "visitor":
        return "";
      default:
        return "";
    }
  }
  function getRoleLabel(role) {
    switch (role) {
      case "visitor":
        return "Visitor (Read-only)";
      case "member":
        return "Member";
      case "admin":
        return "Admin";
      case "super-admin":
        return "Super Admin";
      default:
        return role;
    }
  }
  function goToLogin() {
    const returnUrl = encodeURIComponent(route.fullPath);
    router.push(`/login?return=${returnUrl}`);
  }
  function goToRegister() {
    const returnUrl = encodeURIComponent(route.fullPath);
    router.push(`/register?return=${returnUrl}`);
  }
  async function loadInvitation() {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await invitationAPI.get(route.params.token);
      invitation.value = data;
    } catch (err) {
      console.error("Failed to load invitation:", err);
      if (err.response?.status === 404) {
        error.value =
          "Invitation not found. It may have been deleted or is invalid.";
      } else {
        error.value = "Failed to load invitation details.";
      }
    } finally {
      loading.value = false;
    }
  }
  async function acceptInvitation() {
    if (!authStore.isAuthenticated) {
      goToLogin();
      return;
    }
    accepting.value = true;
    try {
      const { data } = await invitationAPI.accept(route.params.token);
      ElMessage.success(data.message);

      // Redirect to organization page
      setTimeout(() => {
        router.push(`/organizations/${data.org_name}`);
      }, 1500);
    } catch (err) {
      console.error("Failed to accept invitation:", err);
      const detail = err.response?.data?.detail;
      if (typeof detail === "string") {
        ElMessage.error(detail);
      } else if (detail?.error) {
        ElMessage.error(detail.error);
      } else {
        ElMessage.error("Failed to accept invitation");
      }

      // Reload invitation to get updated status
      await loadInvitation();
    } finally {
      accepting.value = false;
    }
  }
  __life.onMount(() => {
    loadInvitation();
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
      get loading() {
        return loading;
      },
      get accepting() {
        return accepting;
      },
      get invitation() {
        return invitation;
      },
      get error() {
        return error;
      },
      get formatDate() {
        return formatDate;
      },
      get getRoleType() {
        return getRoleType;
      },
      get getRoleLabel() {
        return getRoleLabel;
      },
      get goToLogin() {
        return goToLogin;
      },
      get goToRegister() {
        return goToRegister;
      },
      get loadInvitation() {
        return loadInvitation;
      },
      get acceptInvitation() {
        return acceptInvitation;
      },
      get useAuthStore() {
        return useAuthStore;
      },
      get invitationAPI() {
        return invitationAPI;
      },
      get ElMessage() {
        return ElMessage;
      },
      get dayjs() {
        return dayjs;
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
      <div data-raf15f716={""} className={classes("container-main")}>
        <div data-raf15f716={""} className={classes("max-w-2xl mx-auto")}>
          {_ctx.loading ? (
            <div
              data-raf15f716={""}
              className={classes("card text-center py-12")}
            >
              <ElSkeleton
                data-raf15f716={""}
                rows={5}
                animated={true}
              ></ElSkeleton>
            </div>
          ) : _ctx.error ? (
            <div
              data-raf15f716={""}
              className={classes("card text-center py-12")}
            >
              <div
                data-raf15f716={""}
                className={classes(
                  "i-carbon-warning text-6xl text-red-500 mb-4 inline-block",
                )}
              ></div>
              <h2
                data-raf15f716={""}
                className={classes("text-2xl font-bold text-red-600 mb-2")}
              >
                {"Invalid Invitation"}
              </h2>
              <p
                data-raf15f716={""}
                className={classes("text-gray-600 dark:text-gray-400 mb-4")}
              >
                {display(_ctx.error)}
              </p>
              <ElButton
                data-raf15f716={""}
                type={"primary"}
                onClick={(_$event) => {
                  _ctx.$router.push("/");
                }}
              >
                {" Go to Home "}
              </ElButton>
            </div>
          ) : _ctx.invitation ? (
            <div data-raf15f716={""} className={classes("card")}>
              <div data-raf15f716={""} className={classes("text-center mb-6")}>
                <div
                  data-raf15f716={""}
                  className={classes(
                    "i-carbon-email text-6xl text-blue-500 mb-4 inline-block",
                  )}
                ></div>
                <h1
                  data-raf15f716={""}
                  className={classes("text-3xl font-bold mb-2")}
                >
                  {"Organization Invitation"}
                </h1>
                <p
                  data-raf15f716={""}
                  className={classes("text-gray-600 dark:text-gray-400")}
                >
                  {" You've been invited to join an organization "}
                </p>
              </div>
              <div
                data-raf15f716={""}
                className={classes(
                  "bg-gray-50 dark:bg-gray-800 rounded-lg p-6 mb-6",
                )}
              >
                <div data-raf15f716={""} className={classes("space-y-3")}>
                  <div
                    data-raf15f716={""}
                    className={classes("flex items-center justify-between")}
                  >
                    <span
                      data-raf15f716={""}
                      className={classes("text-gray-600 dark:text-gray-400")}
                    >
                      {"Organization:"}
                    </span>
                    <span
                      data-raf15f716={""}
                      className={classes("font-semibold text-lg")}
                    >
                      {display(_ctx.invitation.org_name)}
                    </span>
                  </div>
                  <div
                    data-raf15f716={""}
                    className={classes("flex items-center justify-between")}
                  >
                    <span
                      data-raf15f716={""}
                      className={classes("text-gray-600 dark:text-gray-400")}
                    >
                      {"Role:"}
                    </span>
                    <ElTag
                      data-raf15f716={""}
                      type={_ctx.getRoleType(_ctx.invitation.role)}
                    >
                      {display(_ctx.getRoleLabel(_ctx.invitation.role))}
                    </ElTag>
                  </div>
                  <div
                    data-raf15f716={""}
                    className={classes("flex items-center justify-between")}
                  >
                    <span
                      data-raf15f716={""}
                      className={classes("text-gray-600 dark:text-gray-400")}
                    >
                      {"Invited by:"}
                    </span>
                    <span
                      data-raf15f716={""}
                      className={classes("font-medium")}
                    >
                      {display(_ctx.invitation.inviter_username)}
                    </span>
                  </div>
                  <div
                    data-raf15f716={""}
                    className={classes("flex items-center justify-between")}
                  >
                    <span
                      data-raf15f716={""}
                      className={classes("text-gray-600 dark:text-gray-400")}
                    >
                      {"Expires:"}
                    </span>
                    <span data-raf15f716={""}>
                      {display(_ctx.formatDate(_ctx.invitation.expires_at))}
                    </span>
                  </div>
                  {_ctx.invitation.is_reusable ? (
                    <div
                      data-raf15f716={""}
                      className={classes("flex items-center justify-between")}
                    >
                      <span
                        data-raf15f716={""}
                        className={classes("text-gray-600 dark:text-gray-400")}
                      >
                        {"Type:"}
                      </span>
                      <ElTag
                        data-raf15f716={""}
                        type={"success"}
                        size={"small"}
                      >
                        {"Reusable Link"}
                      </ElTag>
                    </div>
                  ) : null}
                  {_ctx.invitation.is_reusable ? (
                    <div
                      data-raf15f716={""}
                      className={classes("flex items-center justify-between")}
                    >
                      <span
                        data-raf15f716={""}
                        className={classes("text-gray-600 dark:text-gray-400")}
                      >
                        {"Usage:"}
                      </span>
                      <span
                        data-raf15f716={""}
                        className={classes("font-mono text-sm")}
                      >
                        {display(_ctx.invitation.usage_count)}
                        {" / "}
                        {display(
                          _ctx.invitation.max_usage === -1
                            ? "Unlimited"
                            : _ctx.invitation.max_usage,
                        )}
                      </span>
                    </div>
                  ) : null}
                </div>
              </div>
              {!_ctx.invitation.is_available ? (
                <div
                  data-raf15f716={""}
                  className={classes(
                    "bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4 mb-6",
                  )}
                >
                  <div
                    data-raf15f716={""}
                    className={classes("flex items-start gap-3")}
                  >
                    <div
                      data-raf15f716={""}
                      className={classes(
                        "i-carbon-warning text-xl text-yellow-600",
                      )}
                    ></div>
                    <div data-raf15f716={""}>
                      <h3
                        data-raf15f716={""}
                        className={classes(
                          "font-semibold text-yellow-800 dark:text-yellow-200",
                        )}
                      >
                        {" Invitation Unavailable "}
                      </h3>
                      <p
                        data-raf15f716={""}
                        className={classes(
                          "text-sm text-yellow-700 dark:text-yellow-300",
                        )}
                      >
                        {display(
                          _ctx.invitation.error_message ||
                            "This invitation is no longer available.",
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              ) : _ctx.invitation.is_reusable &&
                _ctx.invitation.usage_count > 0 ? (
                <div
                  data-raf15f716={""}
                  className={classes(
                    "bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4 mb-6",
                  )}
                >
                  <div
                    data-raf15f716={""}
                    className={classes("flex items-start gap-3")}
                  >
                    <div
                      data-raf15f716={""}
                      className={classes(
                        "i-carbon-information text-xl text-blue-600",
                      )}
                    ></div>
                    <div data-raf15f716={""}>
                      <h3
                        data-raf15f716={""}
                        className={classes(
                          "font-semibold text-blue-800 dark:text-blue-200",
                        )}
                      >
                        {" Reusable Invitation "}
                      </h3>
                      <p
                        data-raf15f716={""}
                        className={classes(
                          "text-sm text-blue-700 dark:text-blue-300",
                        )}
                      >
                        {" This link has been used "}
                        {display(_ctx.invitation.usage_count)}
                        {" time"}
                        {display(_ctx.invitation.usage_count !== 1 ? "s" : "")}
                        {". You can still use it to join the organization. "}
                      </p>
                    </div>
                  </div>
                </div>
              ) : null}
              <div
                data-raf15f716={""}
                className={classes("flex justify-center gap-3")}
              >
                {!_ctx.authStore.isAuthenticated ? (
                  <>
                    <ElButton
                      data-raf15f716={""}
                      type={"primary"}
                      size={"large"}
                      onClick={_ctx.goToLogin}
                    >
                      {" Log In to Accept "}
                    </ElButton>
                    <ElButton
                      data-raf15f716={""}
                      size={"large"}
                      onClick={_ctx.goToRegister}
                    >
                      {" Create Account "}
                    </ElButton>
                  </>
                ) : _ctx.invitation.is_available ? (
                  <>
                    <ElButton
                      data-raf15f716={""}
                      type={"primary"}
                      size={"large"}
                      onClick={_ctx.acceptInvitation}
                      loading={_ctx.accepting}
                    >
                      {" Accept Invitation "}
                    </ElButton>
                    <ElButton
                      data-raf15f716={""}
                      size={"large"}
                      onClick={(_$event) => {
                        _ctx.$router.push("/");
                      }}
                    >
                      {" Decline "}
                    </ElButton>
                  </>
                ) : (
                  <>
                    <ElButton
                      data-raf15f716={""}
                      type={"primary"}
                      size={"large"}
                      onClick={(_$event) => {
                        _ctx.$router.push("/");
                      }}
                    >
                      {" Go to Home "}
                    </ElButton>
                  </>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
});

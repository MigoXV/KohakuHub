import { Button, Loading } from "@eacsu/mina-ui";
import { view, bindings, cell, classes, display } from "@shared/state";
import * as UI from "@shared/ui";
const { ElSkeleton, ElTag } = UI;
import { useAuthStore } from "@/stores/auth";
import { invitationAPI } from "@/utils/api";
import { showMessage } from "@shared/ui";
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
      showMessage.success(data.message);

      // Redirect to organization page
      setTimeout(() => {
        router.push(`/organizations/${data.org_name}`);
      }, 1500);
    } catch (err) {
      console.error("Failed to accept invitation:", err);
      const detail = err.response?.data?.detail;
      if (typeof detail === "string") {
        showMessage.error(detail);
      } else if (detail?.error) {
        showMessage.error(detail.error);
      } else {
        showMessage.error("Failed to accept invitation");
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
      get showMessage() {
        return showMessage;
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
                  "i-carbon-warning text-6xl text-accent mb-4 inline-block",
                )}
              ></div>
              <h2
                data-raf15f716={""}
                className={classes("text-2xl font-bold text-accent mb-2")}
              >
                {"Invalid Invitation"}
              </h2>
              <p
                data-raf15f716={""}
                className={classes("text-muted dark:text-muted mb-4")}
              >
                {display(_ctx.error)}
              </p>
              <Button
                variant="primary"
                data-raf15f716={""}
                onClick={(_$event) => {
                  _ctx.$router.push("/");
                }}
              >
                {" Go to Home "}
              </Button>
            </div>
          ) : _ctx.invitation ? (
            <div data-raf15f716={""} className={classes("card")}>
              <div data-raf15f716={""} className={classes("text-center mb-6")}>
                <div
                  data-raf15f716={""}
                  className={classes(
                    "i-carbon-email text-6xl text-accent mb-4 inline-block",
                  )}
                ></div>
                <h1
                  data-raf15f716={""}
                  className={classes("text-3xl font-bold mb-2")}
                >
                  {"组织邀请"}
                </h1>
                <p
                  data-raf15f716={""}
                  className={classes("text-muted dark:text-muted")}
                >
                  {" 你受邀加入一个组织 "}
                </p>
              </div>
              <div
                data-raf15f716={""}
                className={classes("bg-page dark:bg-page rounded-lg p-6 mb-6")}
              >
                <div data-raf15f716={""} className={classes("space-y-3")}>
                  <div
                    data-raf15f716={""}
                    className={classes("flex items-center justify-between")}
                  >
                    <span
                      data-raf15f716={""}
                      className={classes("text-muted dark:text-muted")}
                    >
                      {"组织："}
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
                      className={classes("text-muted dark:text-muted")}
                    >
                      {"角色："}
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
                      className={classes("text-muted dark:text-muted")}
                    >
                      {"邀请人："}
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
                      className={classes("text-muted dark:text-muted")}
                    >
                      {"到期时间："}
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
                        className={classes("text-muted dark:text-muted")}
                      >
                        {"类型："}
                      </span>
                      <ElTag
                        data-raf15f716={""}
                        type={"success"}
                        size={"small"}
                      >
                        {"可重复使用的链接"}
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
                        className={classes("text-muted dark:text-muted")}
                      >
                        {"用量"}
                      </span>
                      <span
                        data-raf15f716={""}
                        className={classes("font-mono text-sm")}
                      >
                        {display(_ctx.invitation.usage_count)}
                        {" / "}
                        {display(
                          _ctx.invitation.max_usage === -1
                            ? "不限"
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
                    "bg-page dark:bg-page border border-emphasis dark:border-emphasis rounded-lg p-4 mb-6",
                  )}
                >
                  <div
                    data-raf15f716={""}
                    className={classes("flex items-start gap-3")}
                  >
                    <div
                      data-raf15f716={""}
                      className={classes(
                        "i-carbon-warning text-xl text-accent",
                      )}
                    ></div>
                    <div data-raf15f716={""}>
                      <h3
                        data-raf15f716={""}
                        className={classes(
                          "font-semibold text-accent dark:text-accent",
                        )}
                      >
                        {" Invitation Unavailable "}
                      </h3>
                      <p
                        data-raf15f716={""}
                        className={classes(
                          "text-sm text-accent dark:text-accent",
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
                    "bg-page dark:bg-page border border-emphasis dark:border-emphasis rounded-lg p-4 mb-6",
                  )}
                >
                  <div
                    data-raf15f716={""}
                    className={classes("flex items-start gap-3")}
                  >
                    <div
                      data-raf15f716={""}
                      className={classes(
                        "i-carbon-information text-xl text-accent",
                      )}
                    ></div>
                    <div data-raf15f716={""}>
                      <h3
                        data-raf15f716={""}
                        className={classes(
                          "font-semibold text-accent dark:text-accent",
                        )}
                      >
                        {" Reusable Invitation "}
                      </h3>
                      <p
                        data-raf15f716={""}
                        className={classes(
                          "text-sm text-accent dark:text-accent",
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
                    <Button
                      variant="primary"
                      data-size={"large"}
                      data-raf15f716={""}
                      onClick={_ctx.goToLogin}
                    >
                      {" Log In to Accept "}
                    </Button>
                    <Button
                      data-size={"large"}
                      data-raf15f716={""}
                      onClick={_ctx.goToRegister}
                    >
                      {" 创建账户 "}
                    </Button>
                  </>
                ) : _ctx.invitation.is_available ? (
                  <>
                    <Button
                      variant="primary"
                      data-size={"large"}
                      aria-busy={!!_ctx.accepting}
                      disabled={_ctx.accepting}
                      data-raf15f716={""}
                      onClick={_ctx.acceptInvitation}
                    >
                      {_ctx.accepting && <Loading label="" />}
                      {" 接受邀请 "}
                    </Button>
                    <Button
                      data-size={"large"}
                      data-raf15f716={""}
                      onClick={(_$event) => {
                        _ctx.$router.push("/");
                      }}
                    >
                      {" 拒绝 "}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      variant="primary"
                      data-size={"large"}
                      data-raf15f716={""}
                      onClick={(_$event) => {
                        _ctx.$router.push("/");
                      }}
                    >
                      {" Go to Home "}
                    </Button>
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

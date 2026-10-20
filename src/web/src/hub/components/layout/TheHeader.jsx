import {
  view,
  bindings,
  cell,
  storeFields,
  classes,
  styleObject,
  display,
} from "@shared/state";
import { RouterLink } from "@shared/router";
import * as UI from "@shared/ui";
const { ElButton, ElDropdown, ElDropdownMenu, ElDropdownItem, ElDrawer } = UI;
import { useAuthStore } from "@/stores/auth";
import { useThemeStore } from "@/stores/theme";
import { ElMessage } from "@shared/ui";
import "./TheHeader.css";
export default view(function Page_TheHeader({
  props: __props,
  lifecycle: ___life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  const authStore = useAuthStore();
  const themeStore = useThemeStore();
  const { isAuthenticated, username } = storeFields(authStore);
  const router = $router;
  const mobileMenuOpen = cell(false);
  const hasAvatar = cell(true);
  function createNew(type) {
    router.push({
      path: "/new",
      query: {
        type,
      },
    });
  }
  function createOrganization() {
    router.push("/organizations/new");
  }
  async function handleLogout() {
    try {
      await authStore.logout();
      ElMessage.success("Logged out successfully");
      router.push("/");
    } catch {
      ElMessage.error("Logout failed");
    }
  }
  const _ctx = bindings(
    {
      get authStore() {
        return authStore;
      },
      get themeStore() {
        return themeStore;
      },
      get isAuthenticated() {
        return isAuthenticated;
      },
      get username() {
        return username;
      },
      get router() {
        return router;
      },
      get mobileMenuOpen() {
        return mobileMenuOpen;
      },
      get hasAvatar() {
        return hasAvatar;
      },
      get createNew() {
        return createNew;
      },
      get createOrganization() {
        return createOrganization;
      },
      get handleLogout() {
        return handleLogout;
      },
      get useAuthStore() {
        return useAuthStore;
      },
      get useThemeStore() {
        return useThemeStore;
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
      <header
        data-rbc3314b2={""}
        className={classes(
          "bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 sticky top-0 transition-colors",
        )}
        style={styleObject("z-index: 1000")}
      >
        <div
          data-rbc3314b2={""}
          className={classes(
            "container-main flex items-center justify-between h-12 md:h-16",
          )}
        >
          <RouterLink
            data-rbc3314b2={""}
            to={"/"}
            className={classes("flex items-center gap-2")}
          >
            <img
              data-rbc3314b2={""}
              src={"/images/logo-square.svg"}
              alt={"KohakuHub"}
              className={classes("h-8 w-8 md:h-10 md:w-10")}
            />
            <span
              data-rbc3314b2={""}
              className={classes(
                "text-lg md:text-xl font-bold text-gray-900 dark:text-gray-100",
              )}
            >
              {"KohakuHub"}
            </span>
          </RouterLink>
          <nav
            data-rbc3314b2={""}
            className={classes("hidden md:flex items-center gap-6")}
            aria-label={"Main navigation"}
          >
            <RouterLink
              data-rbc3314b2={""}
              to={"/models"}
              className={classes(
                "text-gray-700 dark:text-gray-300 hover:text-blue-500 dark:hover:text-blue-400 transition-colors",
              )}
            >
              {" Models "}
            </RouterLink>
            <RouterLink
              data-rbc3314b2={""}
              to={"/datasets"}
              className={classes(
                "text-gray-700 dark:text-gray-300 hover:text-blue-500 dark:hover:text-blue-400 transition-colors",
              )}
            >
              {" Datasets "}
            </RouterLink>
            <RouterLink
              data-rbc3314b2={""}
              to={"/spaces"}
              className={classes(
                "text-gray-700 dark:text-gray-300 hover:text-blue-500 dark:hover:text-blue-400 transition-colors",
              )}
            >
              {" Spaces "}
            </RouterLink>
            <RouterLink
              data-rbc3314b2={""}
              to={"/organizations"}
              className={classes(
                "text-gray-700 dark:text-gray-300 hover:text-blue-500 dark:hover:text-blue-400 transition-colors",
              )}
            >
              {" Organizations "}
            </RouterLink>
          </nav>
          <div
            data-rbc3314b2={""}
            className={classes("hidden md:flex items-center gap-4")}
          >
            <ElButton
              data-rbc3314b2={""}
              onClick={(_$event) => {
                _ctx.themeStore.toggle();
              }}
              circle={true}
              text={true}
              className={classes("!text-gray-700 dark:!text-gray-300")}
            >
              {_ctx.themeStore.isDark ? (
                <div
                  data-rbc3314b2={""}
                  className={classes("i-carbon-moon text-xl")}
                ></div>
              ) : (
                <div
                  data-rbc3314b2={""}
                  className={classes("i-carbon-asleep text-xl")}
                ></div>
              )}
            </ElButton>
            {_ctx.isAuthenticated ? (
              <>
                <ElDropdown
                  data-rbc3314b2={""}
                  trigger={"click"}
                  slots={{
                    dropdown: (__slot) => (
                      <>
                        <ElDropdownMenu data-rbc3314b2={""}>
                          <ElDropdownItem
                            data-rbc3314b2={""}
                            onClick={(_$event) => {
                              _ctx.createNew("model");
                            }}
                          >
                            <div
                              data-rbc3314b2={""}
                              className={classes("flex items-center gap-2")}
                            >
                              <div
                                data-rbc3314b2={""}
                                className={classes(
                                  "i-carbon-model text-blue-500",
                                )}
                              ></div>
                              <span data-rbc3314b2={""}>{"New Model"}</span>
                            </div>
                          </ElDropdownItem>
                          <ElDropdownItem
                            data-rbc3314b2={""}
                            onClick={(_$event) => {
                              _ctx.createNew("dataset");
                            }}
                          >
                            <div
                              data-rbc3314b2={""}
                              className={classes("flex items-center gap-2")}
                            >
                              <div
                                data-rbc3314b2={""}
                                className={classes(
                                  "i-carbon-data-table text-green-500",
                                )}
                              ></div>
                              <span data-rbc3314b2={""}>{"New Dataset"}</span>
                            </div>
                          </ElDropdownItem>
                          <ElDropdownItem
                            data-rbc3314b2={""}
                            onClick={(_$event) => {
                              _ctx.createNew("space");
                            }}
                          >
                            <div
                              data-rbc3314b2={""}
                              className={classes("flex items-center gap-2")}
                            >
                              <div
                                data-rbc3314b2={""}
                                className={classes(
                                  "i-carbon-application text-purple-500",
                                )}
                              ></div>
                              <span data-rbc3314b2={""}>{"New Space"}</span>
                            </div>
                          </ElDropdownItem>
                          <ElDropdownItem
                            data-rbc3314b2={""}
                            divided={true}
                            onClick={_ctx.createOrganization}
                          >
                            <div
                              data-rbc3314b2={""}
                              className={classes("flex items-center gap-2")}
                            >
                              <div
                                data-rbc3314b2={""}
                                className={classes(
                                  "i-carbon-group text-orange-500",
                                )}
                              ></div>
                              <span data-rbc3314b2={""}>
                                {"New Organization"}
                              </span>
                            </div>
                          </ElDropdownItem>
                        </ElDropdownMenu>
                      </>
                    ),
                  }}
                >
                  <ElButton data-rbc3314b2={""} type={"primary"} circle={true}>
                    <div
                      data-rbc3314b2={""}
                      className={classes("i-carbon-add text-xl")}
                    ></div>
                  </ElButton>
                </ElDropdown>
                <ElDropdown
                  data-rbc3314b2={""}
                  slots={{
                    dropdown: (__slot) => (
                      <>
                        <ElDropdownMenu data-rbc3314b2={""}>
                          <ElDropdownItem
                            data-rbc3314b2={""}
                            onClick={(_$event) => {
                              _ctx.$router.push(`/${_ctx.username}`);
                            }}
                          >
                            <div
                              data-rbc3314b2={""}
                              className={classes(
                                "i-carbon-user inline-block mr-2",
                              )}
                            ></div>
                            {" Profile "}
                          </ElDropdownItem>
                          <ElDropdownItem
                            data-rbc3314b2={""}
                            onClick={(_$event) => {
                              _ctx.$router.push("/settings");
                            }}
                          >
                            <div
                              data-rbc3314b2={""}
                              className={classes(
                                "i-carbon-settings inline-block mr-2",
                              )}
                            ></div>
                            {" Settings "}
                          </ElDropdownItem>
                          <ElDropdownItem
                            data-rbc3314b2={""}
                            divided={true}
                            onClick={_ctx.handleLogout}
                          >
                            <div
                              data-rbc3314b2={""}
                              className={classes(
                                "i-carbon-logout inline-block mr-2",
                              )}
                            ></div>
                            {" Logout "}
                          </ElDropdownItem>
                        </ElDropdownMenu>
                      </>
                    ),
                  }}
                >
                  <div
                    data-rbc3314b2={""}
                    className={classes(
                      "flex items-center gap-2 cursor-pointer",
                    )}
                  >
                    {_ctx.hasAvatar ? (
                      <img
                        data-rbc3314b2={""}
                        src={`/api/users/${_ctx.username}/avatar?t=${Date.now()}`}
                        alt={`${_ctx.username} avatar`}
                        className={classes(
                          "w-8 h-8 rounded-full object-cover border border-gray-300 dark:border-gray-600",
                        )}
                        onError={(_$event) => {
                          _ctx.hasAvatar = false;
                        }}
                      />
                    ) : (
                      <div
                        data-rbc3314b2={""}
                        className={classes("i-carbon-user-avatar text-2xl")}
                      ></div>
                    )}
                    <span data-rbc3314b2={""}>{display(_ctx.username)}</span>
                    <div
                      data-rbc3314b2={""}
                      className={classes("i-carbon-chevron-down")}
                    ></div>
                  </div>
                </ElDropdown>
              </>
            ) : (
              <>
                <ElButton
                  data-rbc3314b2={""}
                  onClick={(_$event) => {
                    _ctx.$router.push("/login");
                  }}
                  plain={true}
                >
                  {" Login "}
                </ElButton>
                <ElButton
                  data-rbc3314b2={""}
                  type={"primary"}
                  onClick={(_$event) => {
                    _ctx.$router.push("/register");
                  }}
                >
                  {" Sign Up "}
                </ElButton>
              </>
            )}
          </div>
          <div
            data-rbc3314b2={""}
            className={classes("flex md:hidden items-center gap-2")}
            style={styleObject("position: relative; z-index: 1001")}
          >
            <ElButton
              data-rbc3314b2={""}
              onClick={(_$event) => {
                _ctx.themeStore.toggle();
              }}
              circle={true}
              text={true}
              size={"small"}
              className={classes("!text-gray-700 dark:!text-gray-300")}
            >
              {_ctx.themeStore.isDark ? (
                <div
                  data-rbc3314b2={""}
                  className={classes("i-carbon-moon text-lg")}
                ></div>
              ) : (
                <div
                  data-rbc3314b2={""}
                  className={classes("i-carbon-asleep text-lg")}
                ></div>
              )}
            </ElButton>
            <ElButton
              data-rbc3314b2={""}
              onClick={(_$event) => {
                _ctx.mobileMenuOpen = !_ctx.mobileMenuOpen;
              }}
              circle={true}
              text={true}
              className={classes(
                "!text-gray-700 dark:!text-gray-300 !min-w-10 !min-h-10",
              )}
            >
              <div
                data-rbc3314b2={""}
                className={classes("i-carbon-menu text-2xl")}
              ></div>
            </ElButton>
          </div>
        </div>
        <ElDrawer
          data-rbc3314b2={""}
          modelValue={_ctx.mobileMenuOpen ?? undefined}
          onUpdateModelValue={($event) => {
            _ctx.mobileMenuOpen = $event;
          }}
          direction={"rtl"}
          size={"280px"}
          showClose={false}
          zIndex={9999}
        >
          <div data-rbc3314b2={""} className={classes("flex flex-col h-full")}>
            <nav
              data-rbc3314b2={""}
              className={classes("flex flex-col gap-1 mb-6 px-4 pt-4")}
              aria-label={"Mobile navigation"}
            >
              <RouterLink
                data-rbc3314b2={""}
                to={"/models"}
                onClick={(_$event) => {
                  _ctx.mobileMenuOpen = false;
                }}
                className={classes(
                  "px-4 py-3 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors",
                )}
              >
                <div
                  data-rbc3314b2={""}
                  className={classes("flex items-center gap-2")}
                >
                  <div
                    data-rbc3314b2={""}
                    className={classes("i-carbon-model text-blue-500")}
                  ></div>
                  {" Models "}
                </div>
              </RouterLink>
              <RouterLink
                data-rbc3314b2={""}
                to={"/datasets"}
                onClick={(_$event) => {
                  _ctx.mobileMenuOpen = false;
                }}
                className={classes(
                  "px-4 py-3 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors",
                )}
              >
                <div
                  data-rbc3314b2={""}
                  className={classes("flex items-center gap-2")}
                >
                  <div
                    data-rbc3314b2={""}
                    className={classes("i-carbon-data-table text-green-500")}
                  ></div>
                  {" Datasets "}
                </div>
              </RouterLink>
              <RouterLink
                data-rbc3314b2={""}
                to={"/spaces"}
                onClick={(_$event) => {
                  _ctx.mobileMenuOpen = false;
                }}
                className={classes(
                  "px-4 py-3 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors",
                )}
              >
                <div
                  data-rbc3314b2={""}
                  className={classes("flex items-center gap-2")}
                >
                  <div
                    data-rbc3314b2={""}
                    className={classes("i-carbon-application text-purple-500")}
                  ></div>
                  {" Spaces "}
                </div>
              </RouterLink>
              <RouterLink
                data-rbc3314b2={""}
                to={"/organizations"}
                onClick={(_$event) => {
                  _ctx.mobileMenuOpen = false;
                }}
                className={classes(
                  "px-4 py-3 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors",
                )}
              >
                <div
                  data-rbc3314b2={""}
                  className={classes("flex items-center gap-2")}
                >
                  <div
                    data-rbc3314b2={""}
                    className={classes("i-carbon-group text-orange-500")}
                  ></div>
                  {" Organizations "}
                </div>
              </RouterLink>
            </nav>
            <div
              data-rbc3314b2={""}
              className={classes(
                "border-t border-gray-200 dark:border-gray-700 mb-4 mx-4",
              )}
            ></div>
            {_ctx.isAuthenticated ? (
              <>
                <div data-rbc3314b2={""} className={classes("mb-4 px-4")}>
                  <div
                    data-rbc3314b2={""}
                    className={classes(
                      "px-4 text-xs text-gray-500 dark:text-gray-400 mb-2",
                    )}
                  >
                    {" CREATE NEW "}
                  </div>
                  <div
                    data-rbc3314b2={""}
                    onClick={(_$event) => {
                      (_$event) => {
                        _ctx.createNew("model");
                        _ctx.mobileMenuOpen = false;
                      };
                    }}
                    className={classes(
                      "px-4 py-3 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded cursor-pointer transition-colors",
                    )}
                  >
                    <div
                      data-rbc3314b2={""}
                      className={classes("flex items-center gap-2")}
                    >
                      <div
                        data-rbc3314b2={""}
                        className={classes("i-carbon-model text-blue-500")}
                      ></div>
                      {" New Model "}
                    </div>
                  </div>
                  <div
                    data-rbc3314b2={""}
                    onClick={(_$event) => {
                      (_$event) => {
                        _ctx.createNew("dataset");
                        _ctx.mobileMenuOpen = false;
                      };
                    }}
                    className={classes(
                      "px-4 py-3 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded cursor-pointer transition-colors",
                    )}
                  >
                    <div
                      data-rbc3314b2={""}
                      className={classes("flex items-center gap-2")}
                    >
                      <div
                        data-rbc3314b2={""}
                        className={classes(
                          "i-carbon-data-table text-green-500",
                        )}
                      ></div>
                      {" New Dataset "}
                    </div>
                  </div>
                  <div
                    data-rbc3314b2={""}
                    onClick={(_$event) => {
                      (_$event) => {
                        _ctx.createNew("space");
                        _ctx.mobileMenuOpen = false;
                      };
                    }}
                    className={classes(
                      "px-4 py-3 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded cursor-pointer transition-colors",
                    )}
                  >
                    <div
                      data-rbc3314b2={""}
                      className={classes("flex items-center gap-2")}
                    >
                      <div
                        data-rbc3314b2={""}
                        className={classes(
                          "i-carbon-application text-purple-500",
                        )}
                      ></div>
                      {" New Space "}
                    </div>
                  </div>
                  <div
                    data-rbc3314b2={""}
                    onClick={(_$event) => {
                      (_$event) => {
                        _ctx.createOrganization();
                        _ctx.mobileMenuOpen = false;
                      };
                    }}
                    className={classes(
                      "px-4 py-3 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded cursor-pointer transition-colors",
                    )}
                  >
                    <div
                      data-rbc3314b2={""}
                      className={classes("flex items-center gap-2")}
                    >
                      <div
                        data-rbc3314b2={""}
                        className={classes("i-carbon-group text-orange-500")}
                      ></div>
                      {" New Organization "}
                    </div>
                  </div>
                </div>
                <div
                  data-rbc3314b2={""}
                  className={classes(
                    "border-t border-gray-200 dark:border-gray-700 mb-4 mx-4",
                  )}
                ></div>
                <div data-rbc3314b2={""} className={classes("px-4")}>
                  <div
                    data-rbc3314b2={""}
                    className={classes("flex items-center gap-2 px-4 mb-4")}
                  >
                    {_ctx.hasAvatar ? (
                      <img
                        data-rbc3314b2={""}
                        src={`/api/users/${_ctx.username}/avatar?t=${Date.now()}`}
                        alt={`${_ctx.username} avatar`}
                        className={classes(
                          "w-12 h-12 rounded-full object-cover border-2 border-gray-300 dark:border-gray-600",
                        )}
                        onError={(_$event) => {
                          _ctx.hasAvatar = false;
                        }}
                      />
                    ) : (
                      <div
                        data-rbc3314b2={""}
                        className={classes(
                          "w-12 h-12 rounded-full bg-gray-200 dark:bg-gray-700 flex items-center justify-center",
                        )}
                      >
                        <div
                          data-rbc3314b2={""}
                          className={classes(
                            "i-carbon-user-avatar text-2xl text-gray-400",
                          )}
                        ></div>
                      </div>
                    )}
                    <div
                      data-rbc3314b2={""}
                      className={classes(
                        "text-sm font-semibold text-gray-700 dark:text-gray-300",
                      )}
                    >
                      {display(_ctx.username)}
                    </div>
                  </div>
                  <div
                    data-rbc3314b2={""}
                    onClick={(_$event) => {
                      (_$event) => {
                        _ctx.$router.push(`/${_ctx.username}`);
                        _ctx.mobileMenuOpen = false;
                      };
                    }}
                    className={classes(
                      "px-4 py-3 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded cursor-pointer transition-colors",
                    )}
                  >
                    <div
                      data-rbc3314b2={""}
                      className={classes("flex items-center gap-2")}
                    >
                      <div
                        data-rbc3314b2={""}
                        className={classes("i-carbon-user")}
                      ></div>
                      {" Profile "}
                    </div>
                  </div>
                  <div
                    data-rbc3314b2={""}
                    onClick={(_$event) => {
                      (_$event) => {
                        _ctx.$router.push("/settings");
                        _ctx.mobileMenuOpen = false;
                      };
                    }}
                    className={classes(
                      "px-4 py-3 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded cursor-pointer transition-colors",
                    )}
                  >
                    <div
                      data-rbc3314b2={""}
                      className={classes("flex items-center gap-2")}
                    >
                      <div
                        data-rbc3314b2={""}
                        className={classes("i-carbon-settings")}
                      ></div>
                      {" Settings "}
                    </div>
                  </div>
                  <div
                    data-rbc3314b2={""}
                    onClick={(_$event) => {
                      (_$event) => {
                        _ctx.handleLogout();
                        _ctx.mobileMenuOpen = false;
                      };
                    }}
                    className={classes(
                      "px-4 py-3 text-red-600 dark:text-red-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded cursor-pointer transition-colors",
                    )}
                  >
                    <div
                      data-rbc3314b2={""}
                      className={classes("flex items-center gap-2")}
                    >
                      <div
                        data-rbc3314b2={""}
                        className={classes("i-carbon-logout")}
                      ></div>
                      {" Logout "}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div
                  data-rbc3314b2={""}
                  className={classes("flex flex-col gap-1 px-4")}
                >
                  <ElButton
                    data-rbc3314b2={""}
                    onClick={(_$event) => {
                      (_$event) => {
                        _ctx.$router.push("/login");
                        _ctx.mobileMenuOpen = false;
                      };
                    }}
                    size={"large"}
                    className={classes("w-full")}
                    plain={true}
                  >
                    {" Login "}
                  </ElButton>
                  <div
                    data-rbc3314b2={""}
                    className={classes("w-0 h-0 p-0 m-0")}
                  ></div>
                  <ElButton
                    data-rbc3314b2={""}
                    type={"primary"}
                    onClick={(_$event) => {
                      (_$event) => {
                        _ctx.$router.push("/register");
                        _ctx.mobileMenuOpen = false;
                      };
                    }}
                    size={"large"}
                    className={classes("w-full")}
                  >
                    {" Sign Up "}
                  </ElButton>
                </div>
              </>
            )}
          </div>
        </ElDrawer>
      </header>
    </>
  );
});

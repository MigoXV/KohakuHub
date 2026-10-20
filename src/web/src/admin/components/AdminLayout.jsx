import { view, bindings, cell, classes, display, each } from "@shared/state";
import * as UI from "@shared/ui";
const {
  ElContainer,
  ElAside,
  ElMenu,
  ElMenuItem,
  ElHeader,
  ElButton,
  ElTag,
  ElMain,
} = UI;
import { useAdminStore } from "@admin/stores/admin";
import { useThemeStore } from "@admin/stores/theme";
import { ElMessage } from "@shared/ui";
import GlobalSearch from "@admin/components/GlobalSearch.jsx";
import "./AdminLayout.css";
export default view(function Page_AdminLayout({
  props: __props,
  lifecycle: ___life,
  router: $router,
  route: $route,
  slots: __slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  const router = $router;
  const route = $route;
  const adminStore = useAdminStore();
  const themeStore = useThemeStore();
  const globalSearchRef = cell(null);
  function handleLogout() {
    adminStore.logout();
    ElMessage.success("Logged out successfully");
    router.push("/login");
  }
  function openGlobalSearch() {
    if (globalSearchRef.value) {
      globalSearchRef.value.openDialog();
    }
  }
  const menuItems = [
    {
      path: "/",
      label: "Dashboard",
      icon: "i-carbon-dashboard",
    },
    {
      path: "/users",
      label: "Users",
      icon: "i-carbon-user-multiple",
    },
    {
      path: "/invitations",
      label: "Invitations",
      icon: "i-carbon-email",
    },
    {
      path: "/repositories",
      label: "Repositories",
      icon: "i-carbon-data-base",
    },
    {
      path: "/commits",
      label: "Commits",
      icon: "i-carbon-version",
    },
    {
      path: "/storage",
      label: "Storage",
      icon: "i-carbon-data-volume",
    },
    {
      path: "/fallback-sources",
      label: "Fallback Sources",
      icon: "i-carbon-connect",
    },
    {
      path: "/QuotaOverview",
      label: "Quota Overview",
      icon: "i-carbon-meter",
    },
    {
      path: "/DatabaseViewer",
      label: "Database",
      icon: "i-carbon-data-table",
    },
  ];
  const _ctx = bindings(
    {
      get router() {
        return router;
      },
      get route() {
        return route;
      },
      get adminStore() {
        return adminStore;
      },
      get themeStore() {
        return themeStore;
      },
      get globalSearchRef() {
        return globalSearchRef;
      },
      get handleLogout() {
        return handleLogout;
      },
      get openGlobalSearch() {
        return openGlobalSearch;
      },
      get menuItems() {
        return menuItems;
      },
      get useAdminStore() {
        return useAdminStore;
      },
      get useThemeStore() {
        return useThemeStore;
      },
      get ElMessage() {
        return ElMessage;
      },
      get GlobalSearch() {
        return GlobalSearch;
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
      <ElContainer data-r6f501b64={""} className={classes("admin-layout")}>
        <ElAside
          data-r6f501b64={""}
          width={"250px"}
          className={classes("sidebar")}
        >
          <div data-r6f501b64={""} className={classes("sidebar-header")}>
            <div
              data-r6f501b64={""}
              className={classes(
                "i-carbon-security text-2xl text-blue-600 dark:text-blue-400",
              )}
            ></div>
            <h2
              data-r6f501b64={""}
              className={classes(
                "text-xl font-bold ml-2 text-gray-900 dark:text-gray-100",
              )}
            >
              {" Admin Portal "}
            </h2>
          </div>
          <ElMenu
            data-r6f501b64={""}
            defaultActive={_ctx.route.path}
            router={true}
            className={classes("sidebar-menu")}
            backgroundColor={_ctx.themeStore.isDark ? "#1f1f1f" : "#ffffff"}
            textColor={_ctx.themeStore.isDark ? "#e0e0e0" : "#303133"}
            activeTextColor={"#409EFF"}
          >
            <>
              {each(
                _ctx.menuItems,
                (item, ___index) => (
                  <ElMenuItem
                    data-r6f501b64={""}
                    key={item.path}
                    index={item.path}
                  >
                    <div data-r6f501b64={""} className={classes("mr-2")}></div>
                    <span data-r6f501b64={""}>{display(item.label)}</span>
                  </ElMenuItem>
                ),
                undefined,
              )}
            </>
          </ElMenu>
        </ElAside>
        <ElContainer data-r6f501b64={""}>
          <ElHeader data-r6f501b64={""} className={classes("header")}>
            <div data-r6f501b64={""} className={classes("header-title")}>
              <h1
                data-r6f501b64={""}
                className={classes(
                  "text-xl font-semibold text-gray-900 dark:text-gray-100",
                )}
              >
                {" KohakuHub Administration "}
              </h1>
            </div>
            <div data-r6f501b64={""} className={classes("header-actions")}>
              <ElButton
                data-r6f501b64={""}
                onClick={_ctx.openGlobalSearch}
                className={classes("search-button")}
              >
                <div
                  data-r6f501b64={""}
                  className={classes("i-carbon-search text-lg")}
                ></div>
                <span
                  data-r6f501b64={""}
                  className={classes("ml-2 hidden sm:inline")}
                >
                  {"Search"}
                </span>
                <ElTag
                  data-r6f501b64={""}
                  size={"small"}
                  effect={"plain"}
                  className={classes("ml-2 hidden md:inline")}
                >
                  {" Ctrl+K "}
                </ElTag>
              </ElButton>
              <ElButton
                data-r6f501b64={""}
                circle={true}
                onClick={(_$event) => {
                  _ctx.themeStore.toggle();
                }}
                className={classes("mr-2")}
              >
                {_ctx.themeStore.isDark ? (
                  <div
                    data-r6f501b64={""}
                    className={classes("i-carbon-moon text-lg")}
                  ></div>
                ) : (
                  <div
                    data-r6f501b64={""}
                    className={classes("i-carbon-asleep text-lg")}
                  ></div>
                )}
              </ElButton>
              <ElButton
                data-r6f501b64={""}
                type={"danger"}
                onClick={_ctx.handleLogout}
                icon={"SwitchButton"}
              >
                {" Logout "}
              </ElButton>
            </div>
          </ElHeader>
          <ElMain data-r6f501b64={""} className={classes("main-content")}>
            {__slots.default?.({}) ?? __props.children}
          </ElMain>
        </ElContainer>
        <GlobalSearch
          data-r6f501b64={""}
          ref={(node) => {
            _ctx.$refs["globalSearchRef"] = node;
            _ctx["globalSearchRef"] = node;
          }}
        ></GlobalSearch>
      </ElContainer>
    </>
  );
});

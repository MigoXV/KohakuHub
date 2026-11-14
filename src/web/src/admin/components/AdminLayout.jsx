import { NavLink, Link } from "react-router-dom";
import { DesignIcon } from "@shared/DesignIcon";
import "@/components/layout/TheHeader.css";
import { view, bindings, cell } from "@shared/state";
import * as UI from "@shared/ui";
const { ElDialog } = UI;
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
  const mobileOpen = cell(false);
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
    { path: "/", label: "总览" },
    { path: "/users", label: "用户" },
    { path: "/repositories", label: "仓库" },
    { path: "/storage", label: "存储" },
    { path: "/QuotaOverview", label: "配额" },
    { path: "/invitations", label: "邀请" },
    { path: "/fallback-sources", label: "回退源" },
    { path: "/DatabaseViewer", label: "数据库" },
    { path: "/commits", label: "提交" },
  ];
  const _ctx = bindings(
    {
      get mobileOpen() {
        return mobileOpen;
      },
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
    <div className="admin-layout">
      <header className="paper-header admin-header">
        <Link to="/" className="paper-brand">
          KohakuHub <span>管理</span>
        </Link>
        <nav className="paper-nav" aria-label="管理导航">
          {_ctx.menuItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === "/"}
              className="paper-nav-link"
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="paper-header-actions">
          <button className="paper-action" onClick={_ctx.openGlobalSearch}>
            <DesignIcon name="search" />
            <span className="admin-search-label">搜索</span>
          </button>
          <button
            className="paper-action paper-icon-action"
            aria-label={
              _ctx.themeStore.isDark ? "切换白垣浅色主题" : "切换苍渊深色主题"
            }
            onClick={() => _ctx.themeStore.toggle()}
          >
            <DesignIcon name="theme" />
          </button>
          <button
            className="paper-action desktop-action"
            onClick={_ctx.handleLogout}
          >
            退出
          </button>
          <button
            className="paper-action mobile-menu-trigger"
            aria-expanded={_ctx.mobileOpen}
            onClick={() => {
              _ctx.mobileOpen = true;
            }}
          >
            菜单
          </button>
        </div>
      </header>
      <main className="admin-main">
        {__slots.default?.({}) ?? __props.children}
      </main>
      <GlobalSearch
        ref={(node) => {
          _ctx.globalSearchRef = node;
        }}
      />
      <ElDialog
        title="管理导航"
        modelValue={_ctx.mobileOpen}
        onUpdateModelValue={(v) => {
          _ctx.mobileOpen = v;
        }}
        top="64px"
        width="calc(100% - 32px)"
        className="paper-mobile-menu"
      >
        <nav className="paper-mobile-links">
          {_ctx.menuItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={() => {
                _ctx.mobileOpen = false;
              }}
            >
              {item.label}
            </NavLink>
          ))}
          <button onClick={_ctx.handleLogout}>退出登录</button>
        </nav>
      </ElDialog>
    </div>
  );
});

import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { observer } from "mobx-react-lite";
import {
  ElDialog,
  ElDropdown,
  ElDropdownMenu,
  ElDropdownItem,
  ElMessage,
} from "@shared/ui";
import { DesignIcon } from "@shared/DesignIcon";
import { useAuthStore } from "@/stores/auth";
import { useThemeStore } from "@/stores/theme";
import "./TheHeader.css";

const links = [
  ["/models", "模型"],
  ["/datasets", "数据集"],
  ["/spaces", "应用空间"],
  ["/organizations", "组织"],
  ["/docs", "文档"],
];
const createLinks = [
  ["/new?type=model", "新建模型"],
  ["/new?type=dataset", "新建数据集"],
  ["/new?type=space", "新建应用空间"],
  ["/organizations/new", "新建组织"],
];
const community = "https://github.com/KohakuBlueleaf/KohakuHub";

export default observer(function TheHeader() {
  const auth = useAuthStore(),
    theme = useThemeStore();
  const navigate = useNavigate(),
    location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => theme.init(), [theme]);
  useEffect(() => setMobileOpen(false), [location.pathname, location.search]);
  async function logout() {
    try {
      await auth.logout();
      ElMessage.success("已退出登录");
      navigate("/");
    } catch {
      ElMessage.error("退出登录失败，请重试");
    }
  }
  const search = () => {
    navigate("/models?focus=search");
    setMobileOpen(false);
  };
  return (
    <>
      <header className="paper-header">
        <Link to="/" className="paper-brand">
          KohakuHub
        </Link>
        <nav className="paper-nav" aria-label="主导航">
          {links.map(([to, label]) => (
            <NavLink key={to} to={to} className="paper-nav-link">
              {label}
            </NavLink>
          ))}
          <a
            className="paper-nav-link"
            href={community}
            target="_blank"
            rel="noreferrer"
          >
            社区
          </a>
        </nav>
        <div className="paper-header-actions">
          <button
            className="paper-action desktop-action"
            aria-label="搜索资源"
            onClick={search}
          >
            <DesignIcon name="search" />
          </button>
          <button
            className="paper-action paper-icon-action"
            onClick={() => theme.toggle()}
            aria-label={theme.isDark ? "切换白垣浅色主题" : "切换苍渊深色主题"}
            title={theme.isDark ? "白垣 · 浅色" : "苍渊 · 深色"}
          >
            <DesignIcon name="theme" />
          </button>
          <div className="desktop-action">
            {auth.isAuthenticated ? (
              <>
                <ElDropdown
                  trigger="click"
                  slots={{
                    dropdown: () => (
                      <ElDropdownMenu>
                        {createLinks.map(([to, label]) => (
                          <ElDropdownItem key={to} onClick={() => navigate(to)}>
                            {label}
                          </ElDropdownItem>
                        ))}
                      </ElDropdownMenu>
                    ),
                  }}
                >
                  <span className="paper-action">新建</span>
                </ElDropdown>
                <ElDropdown
                  trigger="click"
                  slots={{
                    dropdown: () => (
                      <ElDropdownMenu>
                        <li className="paper-account-identity">
                          {auth.username}
                          <small>账户</small>
                        </li>
                        <ElDropdownItem
                          onClick={() => navigate(`/${auth.username}`)}
                        >
                          个人主页
                        </ElDropdownItem>
                        <ElDropdownItem onClick={() => navigate("/settings")}>
                          设置
                        </ElDropdownItem>
                        <ElDropdownItem divided onClick={logout}>
                          退出登录
                        </ElDropdownItem>
                      </ElDropdownMenu>
                    ),
                  }}
                >
                  <span className="paper-action" title={auth.username}>
                    账户
                  </span>
                </ElDropdown>
              </>
            ) : (
              <Link
                className="paper-action"
                to={location.pathname === "/login" ? "/register" : "/login"}
              >
                {location.pathname === "/login" ? "注册" : "登录"}
              </Link>
            )}
          </div>
          <button
            className="paper-action mobile-menu-trigger"
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
            onClick={() => setMobileOpen(!mobileOpen)}
          >
            菜单
          </button>
        </div>
      </header>
      <ElDialog
        title="菜单"
        className="paper-mobile-menu"
        modelValue={mobileOpen}
        onUpdateModelValue={setMobileOpen}
        top="64px"
        width="calc(100% - 32px)"
      >
        <nav
          id="mobile-navigation"
          aria-label="移动导航"
          className="paper-mobile-links"
        >
          <button className="paper-mobile-search" onClick={search}>
            <DesignIcon name="search" />
            搜索资源
          </button>
          {links.map(([to, label]) => (
            <NavLink key={to} to={to}>
              {label}
            </NavLink>
          ))}
          {auth.isAuthenticated ? (
            <>
              <p className="paper-menu-label">新建</p>
              {createLinks.map(([to, label]) => (
                <Link key={to} to={to}>
                  {label}
                </Link>
              ))}
              <p className="paper-menu-label">{auth.username}</p>
              <Link to={`/${auth.username}`}>个人主页</Link>
              <Link to="/settings">设置</Link>
              <button
                onClick={() => {
                  setMobileOpen(false);
                  void logout();
                }}
              >
                退出登录
              </button>
            </>
          ) : (
            <>
              <Link to="/login">登录</Link>
              <Link to="/register">注册</Link>
            </>
          )}
          <p className="paper-menu-label">社区</p>
          <a href={community} target="_blank" rel="noreferrer">
            GitHub
          </a>
          <a
            href="https://discord.gg/xWYrkyvJ2s"
            target="_blank"
            rel="noreferrer"
          >
            Discord
          </a>
        </nav>
      </ElDialog>
    </>
  );
});

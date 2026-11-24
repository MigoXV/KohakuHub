import { Link, useLocation, useNavigate } from "react-router-dom";
import { observer } from "mobx-react-lite";
import {
  ElDropdown,
  ElDropdownMenu,
  ElDropdownItem,
  ElMessage,
} from "@shared/ui";
import { PaperTopBar } from "@shared/PaperTopBar";
import { DesignIcon } from "@shared/DesignIcon";
import { useAuthStore } from "@/stores/auth";

const github = "https://github.com/KohakuBlueleaf/KohakuHub";
const navigation = [
  { to: "/models", label: "模型", icon: "i-carbon-cube" },
  { to: "/datasets", label: "数据集", icon: "i-carbon-data-base" },
  { to: "/spaces", label: "应用空间", icon: "i-carbon-application" },
  { to: "/organizations", label: "组织" },
  { to: "/docs", label: "文档" },
];
const createLinks = [
  ["/new?type=model", "新建模型"],
  ["/new?type=dataset", "新建数据集"],
  ["/new?type=space", "新建应用空间"],
  ["/organizations/new", "新建组织"],
];

export default observer(function TheHeader() {
  const auth = useAuthStore();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const onAuthPage = ["/login", "/register"].includes(pathname);
  const showAccount = auth.isAuthenticated && !onAuthPage;
  const accountEntry =
    pathname === "/login" ? ["/register", "注册"] : ["/login", "登录"];
  const profile = `/${auth.username}`;

  function openSearch(query = "") {
    const section = pathname.match(/^\/(models|datasets|spaces)(?:\/|$)/)?.[1];
    const params = new URLSearchParams({ focus: "search" });
    if (query) params.set("search", query);
    navigate(`/${section || "models"}?${params}`);
  }

  async function logout() {
    try {
      await auth.logout();
      ElMessage.success("已退出登录");
      navigate("/");
    } catch {
      ElMessage.error("退出登录失败，请重试");
    }
  }

  return (
    <PaperTopBar
      brand={
        <Link to="/" className="paper-brand">
          <DesignIcon name="brand" />
          KohakuHub
        </Link>
      }
      label="主导航"
      mobileLabel="移动导航"
      items={navigation}
      search={{
        label: "搜索资源",
        run: () => openSearch(),
        submit: openSearch,
      }}
      desktopActions={
        showAccount ? (
          <>
            <ElDropdown
              trigger="click"
              triggerClassName="paper-action"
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
              新建
            </ElDropdown>
            <ElDropdown
              trigger="click"
              triggerClassName="paper-action"
              slots={{
                dropdown: () => (
                  <ElDropdownMenu>
                    <li className="paper-account-identity" role="presentation">
                      {auth.username}
                      <small>账户</small>
                    </li>
                    <ElDropdownItem onClick={() => navigate(profile)}>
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
              账户
            </ElDropdown>
          </>
        ) : (
          <Link className="paper-action" to={accountEntry[0]}>
            {accountEntry[1]}
          </Link>
        )
      }
      mobileActions={(closeMenu) => (
        <>
          {showAccount ? (
            <>
              <p className="paper-menu-label">新建</p>
              {createLinks.map(([to, label]) => (
                <Link key={to} to={to} onClick={closeMenu}>
                  {label}
                </Link>
              ))}
              <p className="paper-menu-label">{auth.username}</p>
              <Link to={profile} onClick={closeMenu}>
                个人主页
              </Link>
              <Link to="/settings" onClick={closeMenu}>
                设置
              </Link>
              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  void logout();
                }}
              >
                退出登录
              </button>
            </>
          ) : (
            <Link to={accountEntry[0]} onClick={closeMenu}>
              {accountEntry[1]}
            </Link>
          )}
          <a href={github} target="_blank" rel="noreferrer" onClick={closeMenu}>
            GitHub
          </a>
          <a
            href="https://discord.gg/xWYrkyvJ2s"
            target="_blank"
            rel="noreferrer"
            onClick={closeMenu}
          >
            Discord
          </a>
        </>
      )}
    />
  );
});

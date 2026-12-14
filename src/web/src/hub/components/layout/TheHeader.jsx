import { Button, Dropdown } from "@eacsu/mina-ui";

import { Link, useLocation, useNavigate } from "react-router-dom";
import { observer } from "mobx-react-lite";
import { showMessage } from "@shared/ui";
import { PaperTopBar } from "@shared/PaperTopBar";
import { DesignIcon } from "@shared/DesignIcon";
import { useAuthStore } from "@/stores/auth";
import AccountAvatar from "@/components/profile/AccountAvatar";
import { useBucketsEnabled } from "@/features/buckets/useBucketsEnabled";

const github = "https://github.com/KohakuBlueleaf/KohakuHub";
const navigation = [
  { to: "/models", label: "模型", icon: "i-carbon-cube" },
  { to: "/datasets", label: "数据集", icon: "i-carbon-data-base" },
  { to: "/spaces", label: "应用空间", icon: "i-carbon-application" },
];
const myOrganizations = "/settings?focus=organizations";
const createLinks = [
  ["/new?type=model", "新建模型"],
  ["/new?type=dataset", "新建数据集"],
  ["/new?type=space", "新建应用空间"],
  ["/organizations/new", "新建组织"],
];

export default observer(function TheHeader() {
  const auth = useAuthStore();
  const bucketsEnabled = useBucketsEnabled();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const onAuthPage = ["/login", "/register"].includes(pathname);
  const showAccount = auth.isAuthenticated && !onAuthPage;
  const accountEntry =
    pathname === "/login" ? ["/register", "注册"] : ["/login", "登录"];
  const profile = `/${auth.username}`;
  const accountAvatar = () =>
    showAccount &&
    auth.username && (
      <AccountAvatar
        namespace={auth.username}
        namespaceLink={profile}
        className="paper-account-avatar"
      />
    );

  function openSearch(query = "") {
    const section = pathname.match(/^\/(models|datasets|spaces)(?:\/|$)/)?.[1];
    const params = new URLSearchParams({ focus: "search" });
    if (query) params.set("search", query);
    navigate(`/${section || "models"}?${params}`);
  }

  async function logout() {
    try {
      await auth.logout();
      showMessage.success("已退出登录");
      navigate("/");
    } catch {
      showMessage.error("退出登录失败，请重试");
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
      items={[
        ...(bucketsEnabled
          ? [
              ...navigation,
              {
                to: "/buckets",
                label: "存储桶",
                icon: "i-carbon-object-storage",
              },
            ]
          : navigation),
        { to: "/collections", label: "合集", icon: "i-carbon-folders" },
      ]}
      search={{
        label: "搜索资源",
        run: () => openSearch(),
        submit: openSearch,
      }}
      desktopActions={
        showAccount ? (
          <Dropdown
            label="账户"
            trigger={
              <Button
                variant="ghost"
                className="paper-action paper-account-dropdown"
                aria-label="账户"
              >
                {accountAvatar()}
                <span className="i-carbon-chevron-down" aria-hidden="true" />
              </Button>
            }
            header={
              <div className="paper-account-identity">
                {accountAvatar()}
                <div>
                  {auth.username}
                  <small>账户</small>
                </div>
              </div>
            }
            items={[
              ...[
                [profile, "个人主页"],
                [myOrganizations, "我的组织"],
                ["/settings", "设置"],
                ["/docs", "文档"],
              ].map(([to, label]) => ({
                id: to,
                label,
                onSelect: () => navigate(to),
              })),
              ...createLinks.map(([to, label], i) => ({
                id: to,
                label,
                groupLabel: i === 0 ? "新建" : undefined,
                onSelect: () => navigate(to),
              })),
              {
                id: "logout",
                label: "退出登录",
                separatorBefore: true,
                onSelect: () => logout(),
              },
            ]}
          />
        ) : (
          <>
            <Link className="paper-action" to="/docs">
              文档
            </Link>
            <Link className="paper-action" to={accountEntry[0]}>
              {accountEntry[1]}
            </Link>
          </>
        )
      }
      mobileActions={(closeMenu) => (
        <>
          {showAccount ? (
            <>
              <div className="paper-account-identity">
                {accountAvatar()}
                {auth.username}
              </div>
              <Link to={profile} onClick={closeMenu}>
                个人主页
              </Link>
              <Link to={myOrganizations} onClick={closeMenu}>
                我的组织
              </Link>
              <Link to="/settings" onClick={closeMenu}>
                设置
              </Link>
              <Link to="/docs" onClick={closeMenu}>
                文档
              </Link>
              <p className="paper-menu-label">新建</p>
              {createLinks.map(([to, label]) => (
                <Link key={to} to={to} onClick={closeMenu}>
                  {label}
                </Link>
              ))}
            </>
          ) : (
            <>
              <Link to="/docs" onClick={closeMenu}>
                文档
              </Link>
              <div className="paper-mobile-auth">
                <Link to="/login" onClick={closeMenu}>
                  登录
                </Link>
                <Link
                  className="paper-mobile-register"
                  to="/register"
                  onClick={closeMenu}
                >
                  注册
                </Link>
              </div>
            </>
          )}
          <div className="paper-mobile-external">
            <a
              href={github}
              target="_blank"
              rel="noreferrer"
              onClick={closeMenu}
            >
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
          </div>
        </>
      )}
      mobileFooter={
        showAccount
          ? (closeMenu) => (
              <Button
                variant="ghost"
                type="button"
                onClick={() => {
                  closeMenu();
                  void logout();
                }}
              >
                退出登录
              </Button>
            )
          : undefined
      }
    />
  );
});

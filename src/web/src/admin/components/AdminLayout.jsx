import { Button, ThemeToggle, TopBar } from "@eacsu/mina-ui";
import { useRef } from "react";
import { useHref, useLocation, useNavigate } from "react-router-dom";
import { RouterLinks } from "@shared/RouterLinks";
import { DesignIcon } from "@shared/DesignIcon";
import { showMessage } from "@shared/ui";
import { useAdminStore } from "@admin/stores/admin";
import GlobalSearch from "@admin/components/GlobalSearch.jsx";
import "./AdminLayout.css";

export default function AdminLayout({ children }) {
  const navigate = useNavigate();
  const admin = useAdminStore();
  const searchRef = useRef(null);
  const base = useHref("/").replace(/\/$/, "");
  const { pathname } = useLocation();
  const link = (label, path) => ({
    label,
    href: base + path,
    current: (pathname.replace(/\/$/, "") || "/") === path,
  });

  function logout() {
    admin.logout();
    showMessage.success("已退出管理后台");
    navigate("/login");
  }

  return (
    <div className="admin-layout">
      <RouterLinks>
        <TopBar
          brand={
            <a
              href="/"
              className="admin-brand"
              title="返回前台"
              aria-label="KohakuHub 管理，返回前台"
            >
              <DesignIcon name="brand" />
              <span>KohakuHub</span>
              <small>管理</small>
            </a>
          }
          sections={[
            {
              id: "resources",
              label: "资源",
              groups: [
                { label: "仓库活动", links: [link("提交", "/commits")] },
                {
                  label: "容量管理",
                  links: [
                    link("存储", "/storage"),
                    link("配额", "/QuotaOverview"),
                  ],
                },
              ],
            },
            {
              id: "system",
              label: "系统",
              groups: [
                {
                  label: "访问管理",
                  links: [
                    link("邀请", "/invitations"),
                    link("运行与凭据", "/operations"),
                  ],
                },
                {
                  label: "数据服务",
                  links: [
                    link("回退源", "/fallback-sources"),
                    link("数据库", "/DatabaseViewer"),
                  ],
                },
              ],
            },
          ]}
          links={[
            link("总览", "/"),
            link("用户", "/users"),
            link("仓库", "/repositories"),
          ]}
          themeControl={null}
          actions={
            <>
              <Button
                variant="ghost"
                aria-label="搜索"
                onClick={() => searchRef.current?.openDialog()}
              >
                <DesignIcon name="search" />
                <span className="admin-action-label">搜索</span>
              </Button>
              <ThemeToggle />
              <Button variant="ghost" aria-label="退出登录" onClick={logout}>
                <span
                  className="i-carbon-logout admin-logout-icon"
                  aria-hidden="true"
                />
                <span className="admin-action-label">退出</span>
              </Button>
            </>
          }
        />
      </RouterLinks>
      <main className="admin-main">{children}</main>
      <GlobalSearch ref={searchRef} />
    </div>
  );
}

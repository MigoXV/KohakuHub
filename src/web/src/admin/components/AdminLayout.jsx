import { Button } from "@eacsu/mina-ui";
import { useRef } from "react";
import { useNavigate } from "react-router-dom";
import { PaperTopBar } from "@shared/PaperTopBar";
import { DesignIcon } from "@shared/DesignIcon";
import { showMessage } from "@shared/ui";
import { useAdminStore } from "@admin/stores/admin";
import GlobalSearch from "@admin/components/GlobalSearch.jsx";
import "./AdminLayout.css";

const navigation = [
  { to: "/", label: "总览" },
  { to: "/users", label: "用户" },
  { to: "/repositories", label: "仓库" },
  { to: "/storage", label: "存储" },
  { to: "/QuotaOverview", label: "配额" },
  { to: "/invitations", label: "邀请" },
  { to: "/fallback-sources", label: "回退源" },
  { to: "/operations", label: "运行与凭据" },
  { to: "/DatabaseViewer", label: "数据库" },
  { to: "/commits", label: "提交" },
];

export default function AdminLayout({ children }) {
  const navigate = useNavigate();
  const admin = useAdminStore();
  const searchRef = useRef(null);

  function logout() {
    admin.logout();
    showMessage.success("已退出管理后台");
    navigate("/login");
  }

  return (
    <div className="admin-layout">
      <PaperTopBar
        brand={
          <a href="/" className="paper-brand" title="返回前台">
            <DesignIcon name="brand" />
            KohakuHub <span className="paper-brand-context">管理</span>
          </a>
        }
        label="管理导航"
        items={navigation}
        search={{
          label: "搜索",
          showLabel: true,
          run: () => searchRef.current?.openDialog(),
        }}
        desktopActions={
          <Button
            variant="ghost"
            type="button"
            className="paper-action"
            onClick={logout}
          >
            退出
          </Button>
        }
        mobileFooter={(closeMenu) => (
          <Button
            variant="ghost"
            type="button"
            onClick={() => {
              closeMenu();
              logout();
            }}
          >
            退出登录
          </Button>
        )}
      />
      <main className="admin-main">{children}</main>
      <GlobalSearch ref={searchRef} />
    </div>
  );
}

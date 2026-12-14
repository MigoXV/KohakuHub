import { Loading } from "@eacsu/mina-ui";
import { Suspense } from "react";
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { observer } from "mobx-react-lite";
import { useAdminStore } from "./stores/admin";

export const AdminGate = observer(function AdminGate({
  children,
}: {
  children: ReactNode;
}) {
  const location = useLocation(),
    admin = useAdminStore();
  if (!admin.isAuthenticated && location.pathname !== "/login")
    return <Navigate to="/login" replace />;
  return (
    <Suspense
      fallback={
        <div className="page-container">
          <Loading label="加载中…" />
        </div>
      }
    >
      {children}
    </Suspense>
  );
});

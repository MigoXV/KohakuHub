import { Suspense, useEffect } from "react";
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { observer } from "mobx-react-lite";
import { useAdminStore } from "./stores/admin";
import { useThemeStore } from "./stores/theme";

export const AdminGate = observer(function AdminGate({
  children,
}: {
  children: ReactNode;
}) {
  const location = useLocation(),
    admin = useAdminStore();
  useEffect(() => useThemeStore().init(), []);
  if (!admin.isAuthenticated && location.pathname !== "/login")
    return <Navigate to="/login" replace />;
  return (
    <Suspense
      fallback={
        <div role="status" className="page-container">
          Loading...
        </div>
      }
    >
      {children}
    </Suspense>
  );
});

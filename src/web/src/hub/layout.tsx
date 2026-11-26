import { useLocation } from "react-router-dom";
import { Suspense } from "react";
import type { ReactNode } from "react";
import TheHeader from "./components/layout/TheHeader.jsx";
import TheFooter from "./components/layout/TheFooter.jsx";

export function HubLayout({
  children,
  datasetDetail = false,
}: {
  children: ReactNode;
  datasetDetail?: boolean;
}) {
  const { pathname } = useLocation();
  const workspace =
    /^\/organizations\/[^/]+/.test(pathname) &&
    !/^\/organizations\/new\/?$/.test(pathname);
  return (
    <div
      className={`hub-shell${workspace ? " hub-shell--workspace" : ""}${datasetDetail ? " hub-shell--dataset-detail" : ""}`}
    >
      <TheHeader />
      <main className="hub-main">
        <Suspense
          fallback={
            <div role="status" className="container-main py-8">
              加载中…
            </div>
          }
        >
          {children}
        </Suspense>
      </main>
      <TheFooter />
    </div>
  );
}

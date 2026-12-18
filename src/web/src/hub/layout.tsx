import { Loading } from "@eacsu/mina-ui";
import { useLocation } from "react-router-dom";
import { createContext, Suspense, useMemo } from "react";
import type { ReactNode } from "react";
import TheHeader from "./components/layout/TheHeader.jsx";
import TheFooter from "./components/layout/TheFooter.jsx";

export const VersionSession = createContext<Map<string, unknown> | null>(null);

export function HubLayout({
  children,
  datasetDetail = false,
  datasetReading = false,
}: {
  children: ReactNode;
  datasetDetail?: boolean;
  datasetReading?: boolean;
}) {
  const { pathname } = useLocation();
  const repository = pathname.match(
    /^\/(?:models|spaces)\/[^/]+\/[^/]+(?=\/(?:tree|commits)\/)/,
  )?.[0];
  const versions = useMemo(() => (repository ? new Map() : null), [repository]);
  const workspace =
    /^\/organizations\/[^/]+/.test(pathname) &&
    !/^\/organizations\/new\/?$/.test(pathname);
  const isBucketOrCollectionDirectory = /^\/(?:buckets|collections)\/?$/.test(
    pathname,
  );
  const isResourceDirectory =
    isBucketOrCollectionDirectory ||
    /^\/(?:models|datasets|spaces)\/?$/.test(pathname);
  return (
    <div
      className={`hub-shell${workspace ? " hub-shell--workspace" : ""}${datasetDetail || repository ? " hub-shell--dataset-detail" : ""}${isResourceDirectory ? " hub-shell--resource-directory" : ""}`}
    >
      <TheHeader />
      <main
        className={`hub-main${datasetReading ? " hub-main--dataset-reading" : ""}`}
        aria-label={datasetReading ? "数据集详情内容" : undefined}
        tabIndex={datasetReading ? 0 : undefined}
      >
        <Suspense
          fallback={
            isBucketOrCollectionDirectory ? null : (
              <div className="container-main py-8">
                <Loading label="加载中…" />
              </div>
            )
          }
        >
          <VersionSession.Provider value={versions}>
            {children}
          </VersionSession.Provider>
        </Suspense>
      </main>
      <TheFooter />
    </div>
  );
}

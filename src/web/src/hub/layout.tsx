import { Suspense } from "react";
import type { ReactNode } from "react";
import TheHeader from "./components/layout/TheHeader.jsx";
import TheFooter from "./components/layout/TheFooter.jsx";

export function HubLayout({ children }: { children: ReactNode }) {
  return (
    <div className="hub-shell">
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

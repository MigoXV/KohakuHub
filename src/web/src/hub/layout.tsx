import { Suspense } from "react";
import type { ReactNode } from "react";
import TheHeader from "./components/layout/TheHeader.jsx";
import TheFooter from "./components/layout/TheFooter.jsx";

export function HubLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen w-full bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100 transition-colors flex flex-col">
      <TheHeader />
      <main className="flex-1">
        <Suspense
          fallback={
            <div role="status" className="container-main py-8">
              Loading...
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

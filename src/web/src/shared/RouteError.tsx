import { useEffect } from "react";
import { Link, useRouteError } from "react-router-dom";

export function RouteError() {
  const error = useRouteError();
  useEffect(() => {
    console.error("Page failed to render", error);
  }, [error]);
  return (
    <main className="min-h-screen flex items-center justify-center p-8">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-medium mb-4">无法加载此页面</h1>
        <p className="text-muted mb-6">请刷新页面后重试。</p>
        <Link to="/">返回首页</Link>
      </div>
    </main>
  );
}

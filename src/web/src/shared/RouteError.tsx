import { useEffect } from "react";
import { Link, useRouteError } from "react-router-dom";

export function RouteError() {
  const error = useRouteError();
  useEffect(() => {
    console.error("Page failed to render", error);
  }, [error]);
  return (
    <main className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center p-8">
      <div className="card max-w-md text-center">
        <h1 className="text-2xl mb-4">Unable to load this page</h1>
        <p className="text-gray-600 dark:text-gray-400 mb-6">
          Please reload the page and try again.
        </p>
        <Link to="/" className="text-blue-600">
          Go to home
        </Link>
      </div>
    </main>
  );
}

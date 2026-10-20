import { view, bindings, classes } from "@shared/state";
export default view(function Page_TheFooter({
  props: __props,
  lifecycle: ___life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  const _ctx = bindings({}, __props, {
    $router,
    $route,
    $refs,
  });
  return () => (
    <>
      <footer
        data-rfd8733f6={""}
        className={classes(
          "bg-gray-100 dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 mt-4 transition-colors",
        )}
      >
        <div data-rfd8733f6={""} className={classes("container-main py-8")}>
          <div
            data-rfd8733f6={""}
            className={classes(
              "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-8",
            )}
          >
            <div data-rfd8733f6={""}>
              <h3 data-rfd8733f6={""} className={classes("font-semibold mb-3")}>
                {"KohakuHub"}
              </h3>
              <p
                data-rfd8733f6={""}
                className={classes("text-sm text-gray-600 dark:text-gray-400")}
              >
                {" Self-hosted HuggingFace Hub alternative "}
              </p>
            </div>
            <div data-rfd8733f6={""}>
              <h3 data-rfd8733f6={""} className={classes("font-semibold mb-3")}>
                {"Resources"}
              </h3>
              <div
                data-rfd8733f6={""}
                className={classes("flex flex-col gap-2 text-sm")}
              >
                <a
                  data-rfd8733f6={""}
                  href={"/docs"}
                  className={classes(
                    "text-gray-600 dark:text-gray-400 hover:text-blue-500 dark:hover:text-blue-400 transition-colors",
                  )}
                >
                  {"Documentation"}
                </a>
                <a
                  data-rfd8733f6={""}
                  href={"/about"}
                  className={classes(
                    "text-gray-600 dark:text-gray-400 hover:text-blue-500 dark:hover:text-blue-400 transition-colors",
                  )}
                >
                  {"About"}
                </a>
              </div>
            </div>
            <div data-rfd8733f6={""}>
              <h3 data-rfd8733f6={""} className={classes("font-semibold mb-3")}>
                {"Start"}
              </h3>
              <div
                data-rfd8733f6={""}
                className={classes("flex flex-col gap-2 text-sm")}
              >
                <a
                  data-rfd8733f6={""}
                  href={"/get-started"}
                  className={classes(
                    "text-gray-600 dark:text-gray-400 hover:text-blue-500 dark:hover:text-blue-400 transition-colors",
                  )}
                >
                  {"Get started"}
                </a>
                <a
                  data-rfd8733f6={""}
                  href={"/self-hosted"}
                  className={classes(
                    "text-gray-600 dark:text-gray-400 hover:text-blue-500 dark:hover:text-blue-400 transition-colors",
                  )}
                >
                  {"Self-host"}
                </a>
              </div>
            </div>
            <div data-rfd8733f6={""}>
              <h3 data-rfd8733f6={""} className={classes("font-semibold mb-3")}>
                {"Community"}
              </h3>
              <div
                data-rfd8733f6={""}
                className={classes("flex flex-col gap-2 text-sm")}
              >
                <a
                  data-rfd8733f6={""}
                  href={"https://github.com/KohakuBlueleaf/KohakuHub"}
                  target={"_blank"}
                  className={classes(
                    "text-gray-600 dark:text-gray-400 hover:text-blue-500 dark:hover:text-blue-400 transition-colors",
                  )}
                >
                  {" GitHub "}
                </a>
                <a
                  data-rfd8733f6={""}
                  href={"https://discord.gg/xWYrkyvJ2s"}
                  target={"_blank"}
                  className={classes(
                    "text-gray-600 dark:text-gray-400 hover:text-blue-500 dark:hover:text-blue-400 transition-colors",
                  )}
                >
                  {" Discord "}
                </a>
              </div>
            </div>
            <div data-rfd8733f6={""}>
              <h3 data-rfd8733f6={""} className={classes("font-semibold mb-3")}>
                {"Legal"}
              </h3>
              <div
                data-rfd8733f6={""}
                className={classes("flex flex-col gap-2 text-sm")}
              >
                <a
                  data-rfd8733f6={""}
                  href={"/terms"}
                  className={classes(
                    "text-gray-600 dark:text-gray-400 hover:text-blue-500 dark:hover:text-blue-400 transition-colors",
                  )}
                >
                  {"Terms"}
                </a>
                <a
                  data-rfd8733f6={""}
                  href={"/privacy"}
                  className={classes(
                    "text-gray-600 dark:text-gray-400 hover:text-blue-500 dark:hover:text-blue-400 transition-colors",
                  )}
                >
                  {"Privacy"}
                </a>
              </div>
            </div>
          </div>
          <div
            data-rfd8733f6={""}
            className={classes(
              "mt-8 pt-8 border-t border-gray-300 dark:border-gray-600 text-center text-sm text-gray-600 dark:text-gray-400",
            )}
          >
            {" © 2025 KohakuHub. Licensed under AGPL-3.0 "}
          </div>
        </div>
      </footer>
    </>
  );
});

import { view, bindings, classes, display, each } from "@shared/state";
import { RouterLink } from "@shared/router";
export default view(function Page_index({
  props: __props,
  lifecycle: ___life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  const mainSections = [
    {
      title: "快速入门",
      description: "安装、首个仓库、CLI 工具与 Python 库",
      path: "/docs/getting-started",
      icon: "i-carbon-rocket",
      color: "text-accent dark:text-accent",
    },
    {
      title: "功能",
      description: "核心功能、协作、LFS、配额与组织",
      path: "/docs/features",
      icon: "i-carbon-cube",
      color: "text-accent dark:text-accent",
    },
    {
      title: "非商业功能",
      description: "数据集查看器、KohakuBoard（实验跟踪）",
      path: "/docs/non-commercial",
      icon: "i-carbon-analytics",
      color: "text-pink-600 dark:text-pink-400",
    },
    {
      title: "部署",
      description: "Docker、生产环境、安全、扩容与备份",
      path: "/docs/deployment",
      icon: "i-carbon-cloud",
      color: "text-accent dark:text-accent",
    },
    {
      title: "API 参考",
      description: "身份验证、仓库、用户/组织与管理接口",
      path: "/docs/api",
      icon: "i-carbon-api",
      color: "text-accent dark:text-accent",
    },
    {
      title: "配置",
      description: "端口、环境变量与完整设置参考",
      path: "/docs/reference",
      icon: "i-carbon-settings",
      color: "text-accent dark:text-accent",
    },
  ];
  const legacyDocs = [
    {
      title: "配置指南",
      path: "/docs/setup",
      icon: "i-carbon-document",
    },
    {
      title: "CLI 工具",
      path: "/docs/CLI",
      icon: "i-carbon-terminal",
    },
    {
      title: "Git 克隆",
      path: "/docs/Git",
      icon: "i-carbon-code",
    },
    {
      title: "管理后台",
      path: "/docs/Admin",
      icon: "i-carbon-security",
    },
    {
      title: "端口参考",
      path: "/docs/ports",
      icon: "i-carbon-network-3",
    },
    {
      title: "参与贡献",
      path: "/docs/contributing",
      icon: "i-carbon-collaborate",
    },
  ];
  const _ctx = bindings(
    {
      get mainSections() {
        return mainSections;
      },
      get legacyDocs() {
        return legacyDocs;
      },
    },
    __props,
    {
      $router,
      $route,
      $refs,
    },
  );
  return () => (
    <>
      <div data-rff559340={""} className={classes("container-main py-12")}>
        <div data-rff559340={""} className={classes("max-w-6xl mx-auto")}>
          <div data-rff559340={""} className={classes("mb-8")}>
            <h1
              data-rff559340={""}
              className={classes("text-4xl font-bold mb-4")}
            >
              {"文档"}
            </h1>
            <p
              data-rff559340={""}
              className={classes("text-xl text-muted dark:text-muted")}
            >
              {" 了解 KohakuHub 的使用与部署 "}
            </p>
          </div>
          <h2
            data-rff559340={""}
            className={classes("text-2xl font-bold mb-6")}
          >
            {"文档分类"}
          </h2>
          <div
            data-rff559340={""}
            className={classes(
              "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12",
            )}
          >
            <>
              {each(
                _ctx.mainSections,
                (section, ___index) => (
                  <RouterLink
                    data-rff559340={""}
                    key={section.path}
                    to={section.path}
                    className={classes(
                      "card hover:shadow-lg transition-all p-6 cursor-pointer hover:scale-105",
                    )}
                  >
                    <div
                      data-rff559340={""}
                      className={classes("flex items-center gap-3 mb-3")}
                    >
                      <div
                        data-rff559340={""}
                        className={classes("text-4xl")}
                      ></div>
                      <h3
                        data-rff559340={""}
                        className={classes("text-xl font-bold")}
                      >
                        {display(section.title)}
                      </h3>
                    </div>
                    <p
                      data-rff559340={""}
                      className={classes("text-sm text-muted dark:text-muted")}
                    >
                      {display(section.description)}
                    </p>
                  </RouterLink>
                ),
                undefined,
              )}
            </>
          </div>
          <h2
            data-rff559340={""}
            className={classes("text-2xl font-bold mb-6")}
          >
            {"更多指南"}
          </h2>
          <div
            data-rff559340={""}
            className={classes(
              "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-12",
            )}
          >
            <>
              {each(
                _ctx.legacyDocs,
                (doc, ___index) => (
                  <RouterLink
                    data-rff559340={""}
                    key={doc.path}
                    to={doc.path}
                    className={classes(
                      "card hover:shadow-md p-4 cursor-pointer flex items-center gap-3",
                    )}
                  >
                    <div
                      data-rff559340={""}
                      className={classes("text-2xl text-muted dark:text-muted")}
                    ></div>
                    <span
                      data-rff559340={""}
                      className={classes("font-semibold")}
                    >
                      {display(doc.title)}
                    </span>
                  </RouterLink>
                ),
                undefined,
              )}
            </>
          </div>
          <div data-rff559340={""} className={classes("card p-6")}>
            <h2
              data-rff559340={""}
              className={classes("text-2xl font-bold mb-4")}
            >
              {"快捷链接"}
            </h2>
            <div
              data-rff559340={""}
              className={classes("grid grid-cols-1 md:grid-cols-3 gap-4")}
            >
              <a
                data-rff559340={""}
                href={"https://discord.gg/xWYrkyvJ2s"}
                target={"_blank"}
                className={classes(
                  "flex items-center gap-2 text-primary-600 dark:text-primary-400 hover:underline",
                )}
              >
                <div
                  data-rff559340={""}
                  className={classes("i-carbon-logo-discord")}
                ></div>
                {" 加入 Discord "}
              </a>
              <a
                data-rff559340={""}
                href={"https://github.com/KohakuBlueleaf/KohakuHub"}
                target={"_blank"}
                className={classes(
                  "flex items-center gap-2 text-primary-600 dark:text-primary-400 hover:underline",
                )}
              >
                <div
                  data-rff559340={""}
                  className={classes("i-carbon-logo-github")}
                ></div>
                {" GitHub "}
              </a>
              <RouterLink
                data-rff559340={""}
                to={"/get-started"}
                className={classes(
                  "flex items-center gap-2 text-primary-600 dark:text-primary-400 hover:underline",
                )}
              >
                <div
                  data-rff559340={""}
                  className={classes("i-carbon-rocket")}
                ></div>
                {" 快速入门 "}
              </RouterLink>
            </div>
          </div>
        </div>
      </div>
    </>
  );
});

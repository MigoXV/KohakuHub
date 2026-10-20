import {
  view,
  bindings,
  derived,
  withDefaults,
  classes,
  display,
} from "@shared/state";
export default view(function Page_SocialLinks({
  props: __props,
  lifecycle: ___life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  const props = withDefaults(__props, {
    socialMedia: {
      type: Object,
      default: () => ({}),
    },
    showLabels: {
      type: Boolean,
      default: true,
    },
  });
  const hasSocialLinks = derived(() => {
    if (!props.socialMedia) return false;
    return (
      props.socialMedia.twitter_x ||
      props.socialMedia.threads ||
      props.socialMedia.github ||
      props.socialMedia.huggingface
    );
  });
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get hasSocialLinks() {
        return hasSocialLinks;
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
      {_ctx.hasSocialLinks ? (
        <div data-r97b72fda={""} className={classes("flex gap-3")}>
          <div
            data-r97b72fda={""}
            className={classes("flex flex-col gap-2 w-10% min-w-8")}
          >
            {_ctx.socialMedia.twitter_x ? (
              <div
                data-r97b72fda={""}
                className={classes("flex items-center justify-center h-6")}
              >
                <div
                  data-r97b72fda={""}
                  className={classes(
                    "i-carbon-logo-x w-4 h-4 text-gray-600 dark:text-gray-400",
                  )}
                ></div>
              </div>
            ) : null}
            {_ctx.socialMedia.threads ? (
              <div
                data-r97b72fda={""}
                className={classes("flex items-center justify-center h-6")}
              >
                <div
                  data-r97b72fda={""}
                  className={classes(
                    "i-carbon-logo-instagram w-4 h-4 text-gray-600 dark:text-gray-400",
                  )}
                ></div>
              </div>
            ) : null}
            {_ctx.socialMedia.github ? (
              <div
                data-r97b72fda={""}
                className={classes("flex items-center justify-center h-6")}
              >
                <div
                  data-r97b72fda={""}
                  className={classes(
                    "i-carbon-logo-github w-4 h-4 text-gray-600 dark:text-gray-400",
                  )}
                ></div>
              </div>
            ) : null}
            {_ctx.socialMedia.huggingface ? (
              <div
                data-r97b72fda={""}
                className={classes("flex items-center justify-center h-6")}
              >
                <span data-r97b72fda={""} className={classes("text-base")}>
                  {"🤗"}
                </span>
              </div>
            ) : null}
          </div>
          <div
            data-r97b72fda={""}
            className={classes("flex flex-col gap-2 flex-1")}
          >
            {_ctx.socialMedia.twitter_x ? (
              <a
                data-r97b72fda={""}
                href={`https://twitter.com/${_ctx.socialMedia.twitter_x}`}
                target={"_blank"}
                rel={"noopener noreferrer"}
                className={classes(
                  "flex items-center h-6 text-sm text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors truncate",
                )}
                title={"Twitter/X"}
              >
                {_ctx.showLabels ? (
                  <span data-r97b72fda={""}>
                    {"@"}
                    {display(_ctx.socialMedia.twitter_x)}
                  </span>
                ) : (
                  <span data-r97b72fda={""}>{"Twitter/X"}</span>
                )}
              </a>
            ) : null}
            {_ctx.socialMedia.threads ? (
              <a
                data-r97b72fda={""}
                href={`https://www.threads.net/@${_ctx.socialMedia.threads}`}
                target={"_blank"}
                rel={"noopener noreferrer"}
                className={classes(
                  "flex items-center h-6 text-sm text-gray-700 dark:text-gray-300 hover:text-purple-600 dark:hover:text-purple-400 transition-colors truncate",
                )}
                title={"Threads"}
              >
                {_ctx.showLabels ? (
                  <span data-r97b72fda={""}>
                    {"@"}
                    {display(_ctx.socialMedia.threads)}
                  </span>
                ) : (
                  <span data-r97b72fda={""}>{"Threads"}</span>
                )}
              </a>
            ) : null}
            {_ctx.socialMedia.github ? (
              <a
                data-r97b72fda={""}
                href={`https://github.com/${_ctx.socialMedia.github}`}
                target={"_blank"}
                rel={"noopener noreferrer"}
                className={classes(
                  "flex items-center h-6 text-sm text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white transition-colors truncate",
                )}
                title={"GitHub"}
              >
                {_ctx.showLabels ? (
                  <span data-r97b72fda={""}>
                    {display(_ctx.socialMedia.github)}
                  </span>
                ) : (
                  <span data-r97b72fda={""}>{"GitHub"}</span>
                )}
              </a>
            ) : null}
            {_ctx.socialMedia.huggingface ? (
              <a
                data-r97b72fda={""}
                href={`https://huggingface.co/${_ctx.socialMedia.huggingface}`}
                target={"_blank"}
                rel={"noopener noreferrer"}
                className={classes(
                  "flex items-center h-6 text-sm text-gray-700 dark:text-gray-300 hover:text-yellow-600 dark:hover:text-yellow-400 transition-colors truncate",
                )}
                title={"HuggingFace"}
              >
                {_ctx.showLabels ? (
                  <span data-r97b72fda={""}>
                    {display(_ctx.socialMedia.huggingface)}
                  </span>
                ) : (
                  <span data-r97b72fda={""}>{"HuggingFace"}</span>
                )}
              </a>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
});

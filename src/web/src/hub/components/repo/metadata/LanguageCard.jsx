import {
  view,
  bindings,
  derived,
  withDefaults,
  classes,
  display,
  each,
} from "@shared/state";
import * as UI from "@shared/ui";
const { ElTag } = UI;
import { getLanguageName } from "@/utils/metadata-helpers";
export default view(function Page_LanguageCard({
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
    languages: {
      type: Array,
      required: true,
    },
  });
  const languageList = derived(() => {
    if (!props.languages || !Array.isArray(props.languages)) return [];
    return props.languages.map((code) => ({
      code,
      name: getLanguageName(code),
    }));
  });
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get languageList() {
        return languageList;
      },
      get getLanguageName() {
        return getLanguageName;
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
      <div data-r6e6efa73={""} className={classes("card")}>
        <h3
          data-r6e6efa73={""}
          className={classes(
            "font-semibold mb-3 text-gray-900 dark:text-white",
          )}
        >
          {" Language"}
          {display(_ctx.languageList.length > 1 ? "s" : "")}
        </h3>
        <div data-r6e6efa73={""} className={classes("flex flex-wrap gap-2")}>
          <>
            {each(
              _ctx.languageList,
              (lang, ___index) => (
                <ElTag
                  data-r6e6efa73={""}
                  key={lang.code}
                  size={"small"}
                  type={"info"}
                >
                  <div
                    data-r6e6efa73={""}
                    className={classes("i-carbon-language inline-block mr-1")}
                  ></div>

                  {display(lang.name)}
                </ElTag>
              ),
              undefined,
            )}
          </>
        </div>
      </div>
    </>
  );
});

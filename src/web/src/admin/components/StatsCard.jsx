import { view, bindings, withDefaults, classes, display } from "@shared/state";
import * as UI from "@shared/ui";
const { ElCard } = UI;
import "./StatsCard.css";
export default view(function Page_StatsCard({
  props: __props,
  lifecycle: ___life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  /**
   * @typedef {Object} Props
   * @property {string} title - Card title
   * @property {number|string} value - Main value to display
   * @property {string} [subtitle] - Optional subtitle
   * @property {string} [icon] - Icon class (e.g., "i-carbon-user-multiple")
   * @property {string} [color] - Color theme (blue/purple/green/orange/cyan/pink)
   */

  const props = withDefaults(__props, {
    title: {
      type: String,
      required: true,
    },
    value: {
      type: [Number, String],
      required: true,
    },
    subtitle: {
      type: String,
      default: "",
    },
    icon: {
      type: String,
      default: "i-carbon-data-base",
    },
    color: {
      type: String,
      default: "blue",
      validator: (value) =>
        ["blue", "purple", "green", "orange", "cyan", "pink", "red"].includes(
          value,
        ),
    },
  });
  const colorClasses = {
    blue: "from-blue-500 to-blue-600",
    purple: "from-purple-500 to-purple-600",
    green: "from-green-500 to-green-600",
    orange: "from-orange-500 to-orange-600",
    cyan: "from-cyan-500 to-cyan-600",
    pink: "from-pink-500 to-pink-600",
    red: "from-red-500 to-red-600",
  };
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get colorClasses() {
        return colorClasses;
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
      <ElCard
        data-rb3f0195a={""}
        shadow={"hover"}
        className={classes("stat-card-wrapper")}
      >
        <div
          data-rb3f0195a={""}
          className={classes(["stat-card", _ctx.colorClasses[_ctx.color]])}
        >
          <div
            data-rb3f0195a={""}
            className={classes("text-5xl mb-3 opacity-80")}
          ></div>
          <div
            data-rb3f0195a={""}
            className={classes("text-5xl font-bold mb-2")}
          >
            {display(_ctx.value)}
          </div>
          <div
            data-rb3f0195a={""}
            className={classes([
              "text-lg opacity-90",
              {
                "mb-2": _ctx.subtitle,
              },
            ])}
          >
            {display(_ctx.title)}
          </div>
          {_ctx.subtitle ? (
            <div data-rb3f0195a={""} className={classes("text-sm opacity-75")}>
              {display(_ctx.subtitle)}
            </div>
          ) : null}
        </div>
      </ElCard>
    </>
  );
});

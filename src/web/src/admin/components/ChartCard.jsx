import {
  view,
  bindings,
  cell,
  withDefaults,
  classes,
  styleObject,
  display,
} from "@shared/state";
import * as UI from "@shared/ui";
const { ElCard } = UI;
import { Line } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";

// Register Chart.js components
import "./ChartCard.css";
export default view(function Page_ChartCard({
  props: __props,
  lifecycle: __life,
  router: $router,
  route: $route,
  slots: ___slots,
  emit: ___emit,
  expose: ___expose,
  refs: $refs,
}) {
  // Register Chart.js components
  ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend,
    Filler,
  );
  const props = withDefaults(__props, {
    title: {
      type: String,
      required: true,
    },
    labels: {
      type: Array,
      required: true,
    },
    datasets: {
      type: Array,
      required: true,
    },
    height: {
      type: Number,
      default: 200,
    },
  });
  const chartData = cell({
    labels: props.labels,
    datasets: props.datasets,
  });
  const chartOptions = cell({
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: true,
        position: "bottom",
      },
      title: {
        display: false,
      },
      tooltip: {
        mode: "index",
        intersect: false,
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          precision: 0,
        },
      },
    },
    interaction: {
      mode: "nearest",
      axis: "x",
      intersect: false,
    },
  });

  // Watch for prop changes
  __life.observe(
    () => [props.labels, props.datasets],
    () => {
      chartData.value = {
        labels: props.labels,
        datasets: props.datasets,
      };
    },
    {
      deep: true,
    },
  );
  const _ctx = bindings(
    {
      get props() {
        return props;
      },
      get chartData() {
        return chartData;
      },
      get chartOptions() {
        return chartOptions;
      },
      get Line() {
        return Line;
      },
      get ChartJS() {
        return ChartJS;
      },
      get CategoryScale() {
        return CategoryScale;
      },
      get LinearScale() {
        return LinearScale;
      },
      get PointElement() {
        return PointElement;
      },
      get LineElement() {
        return LineElement;
      },
      get Title() {
        return Title;
      },
      get Tooltip() {
        return Tooltip;
      },
      get Legend() {
        return Legend;
      },
      get Filler() {
        return Filler;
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
        data-rc48f8abf={""}
        className={classes("chart-card")}
        slots={{
          header: (__slot) => (
            <>
              <span data-rc48f8abf={""} className={classes("font-bold")}>
                {display(_ctx.title)}
              </span>
            </>
          ),
        }}
      >
        <div
          data-rc48f8abf={""}
          style={styleObject({
            height: _ctx.height + "px",
          })}
        >
          <Line
            data-rc48f8abf={""}
            data={_ctx.chartData}
            options={_ctx.chartOptions}
          ></Line>
        </div>
      </ElCard>
    </>
  );
});

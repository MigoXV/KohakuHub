import { useId, useState } from "react";

export const dimensions = {
  models: [
    ["task", "任务"],
    ["library", "框架与库"],
    ["language", "语言"],
    ["license", "许可证"],
  ],
  datasets: [
    ["task", "任务"],
    ["modality", "模态"],
    ["format", "文件格式"],
    ["language", "语言"],
    ["license", "许可证"],
  ],
};

const labels = {
  "text-generation": "文本生成",
  "text-classification": "文本分类",
  "feature-extraction": "特征提取",
  "automatic-speech-recognition": "语音识别",
  "image-classification": "图像分类",
  "image-text-to-text": "图文转文本",
  "text-to-image": "文生图",
  "question-answering": "问答",
  audio: "音频",
  image: "图像",
  video: "视频",
  document: "文档",
  text: "文本",
  tabular: "表格",
  timeseries: "时间序列",
  geospatial: "地理空间",
  transformers: "Transformers",
  pytorch: "PyTorch",
  gguf: "GGUF",
};
const languages = new Intl.DisplayNames(["zh-CN"], {
  type: "language",
  fallback: "none",
});
const compact = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export function labelFor(dimension, value) {
  if (dimension === "language") {
    try {
      return languages.of(value) || value;
    } catch {
      return value;
    }
  }
  return labels[value] || value;
}

export function formatCount(value) {
  return compact.format(value);
}

function Options({ title, dimension, options, selected, onToggle }) {
  const [expanded, setExpanded] = useState(false);
  const primary = options.slice(0, 8);
  const visible = expanded
    ? options
    : [
        ...primary,
        ...options.slice(8).filter(({ value }) => selected.includes(value)),
      ];
  if (!visible.length) return null;
  return (
    <fieldset className="discovery-filter-group">
      <legend>{title}</legend>
      <div className="discovery-filter-options">
        {visible.map(({ value, count }) => (
          <button
            key={value}
            type="button"
            aria-pressed={selected.includes(value)}
            onClick={() => onToggle(dimension, value)}
          >
            <span>{labelFor(dimension, value)}</span>
            <small aria-label={count + " 个结果"}>
              {count.toLocaleString("zh-CN")}
            </small>
          </button>
        ))}
      </div>
      {options.length > visible.length || expanded ? (
        <button
          type="button"
          className="discovery-more"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "收起" : "更多" + title}
        </button>
      ) : null}
    </fieldset>
  );
}

function ValueRange({ title, range, minimum, maximum, onRange }) {
  const id = useId();
  const min = range?.min ?? 0;
  const max = range?.max ?? 0;
  const lower = minimum === null ? min : minimum;
  const upper = maximum === null ? max : maximum;
  const linear = max - min <= 1000;
  const steps = linear ? Math.max(1, max - min) : 1000;
  const start = Math.log1p(min);
  const width = Math.log1p(max) - start;
  const stepFor = (n) => {
    const value = Math.max(min, Math.min(n, max));
    return linear
      ? value - min
      : Math.round((steps * (Math.log1p(value) - start)) / width);
  };
  const at = (step) =>
    linear
      ? min + step
      : Math.max(
          min,
          Math.min(max, Math.round(Math.expm1(start + (step * width) / steps))),
        );
  const [error, setError] = useState(false);

  function commit(event, edge) {
    const raw = event.currentTarget.value;
    const parsed = raw === "" ? null : Number(raw);
    const low = edge === "min" ? parsed : minimum;
    const high = edge === "max" ? parsed : maximum;
    if (
      (parsed !== null && (!Number.isSafeInteger(parsed) || parsed < 0)) ||
      (low !== null && high !== null && low > high)
    ) {
      setError(true);
      event.currentTarget.value = (edge === "min" ? minimum : maximum) ?? "";
      return;
    }
    setError(false);
    if (low !== minimum || high !== maximum) onRange(low, high);
  }

  return (
    <fieldset className="discovery-filter-group discovery-size-filter">
      <legend>{title}</legend>
      {range && min < max ? (
        <>
          <div
            className="discovery-range"
            style={{
              "--range-low": (stepFor(lower) / steps) * 100 + "%",
              "--range-high": (stepFor(upper) / steps) * 100 + "%",
            }}
          >
            <input
              type="range"
              min="0"
              max={steps}
              value={stepFor(lower)}
              aria-label={"最少" + title + "滑块"}
              aria-valuetext={lower.toLocaleString("zh-CN")}
              onChange={(event) => {
                const next = Math.min(upper, at(Number(event.target.value)));
                onRange(next <= min ? null : next, maximum, true);
              }}
            />
            <input
              type="range"
              min="0"
              max={steps}
              value={stepFor(upper)}
              aria-label={"最多" + title + "滑块"}
              aria-valuetext={upper.toLocaleString("zh-CN")}
              onChange={(event) => {
                const next = Math.max(lower, at(Number(event.target.value)));
                onRange(minimum, next >= max ? null : next, true);
              }}
            />
          </div>
          <div className="discovery-range-domain">
            <span>{formatCount(min)}</span>
            <span>{formatCount(max)}</span>
          </div>
        </>
      ) : null}
      {range || minimum !== null || maximum !== null ? (
        <div className="discovery-range-fields">
          {[
            ["min", "最少", minimum, min],
            ["max", "最多", maximum, max],
          ].map(([edge, text, selected, placeholder]) => (
            <label key={edge} htmlFor={id + edge}>
              <span>{text}</span>
              <input
                key={selected}
                id={id + edge}
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                defaultValue={selected ?? ""}
                placeholder={range ? String(placeholder) : "不限"}
                aria-label={text + title}
                aria-invalid={error || undefined}
                onBlur={(event) => commit(event, edge)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
              />
            </label>
          ))}
        </div>
      ) : (
        <p className="discovery-filter-note">暂无可统计的数值</p>
      )}
      {error && (
        <p className="discovery-filter-note" role="alert">
          请输入有效的整数范围。
        </p>
      )}
    </fieldset>
  );
}

export function DiscoveryFilters({
  kind,
  result,
  params,
  selected,
  onToggle,
  onRange,
  onReset,
}) {
  const minimum = params.has("min_size")
    ? Number(params.get("min_size"))
    : null;
  const maximum = params.has("max_size")
    ? Number(params.get("max_size"))
    : null;
  const groups = dimensions[kind];
  const fieldsReady = groups.some(([field]) => result?.facets?.[field]?.length);
  return (
    <div className="discovery-filters">
      <ValueRange
        title={kind === "models" ? "参数量" : "数据行数"}
        range={result?.size_range}
        minimum={minimum}
        maximum={maximum}
        onRange={onRange}
      />
      {groups.map(([dimension, title]) => (
        <Options
          key={dimension}
          dimension={dimension}
          title={title}
          options={result?.facets?.[dimension] || []}
          selected={params.getAll(dimension)}
          onToggle={onToggle}
        />
      ))}
      {result && !fieldsReady && (
        <p className="discovery-filter-note">暂无可用的元数据筛选</p>
      )}
      <button
        type="button"
        className="discovery-more"
        disabled={!selected}
        onClick={onReset}
      >
        清除筛选
      </button>
    </div>
  );
}

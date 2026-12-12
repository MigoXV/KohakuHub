import { getLicenseName } from "./metadata-helpers";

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
  parquet: "Parquet",
  jsonl: "JSONL",
  csv: "CSV",
  wav: "WAV",
  safetensors: "Safetensors",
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
  if (typeof value !== "string" || !value) return "";
  if (dimension === "license") return getLicenseName(value);
  if (dimension === "language") {
    try {
      return languages.of(value) || value;
    } catch {
      return value;
    }
  }
  const key = value.toLowerCase();
  return Object.hasOwn(labels, key) ? labels[key] : value;
}

export function formatCount(value) {
  return compact.format(value);
}

import { useRepositorySummary } from "./RepositorySummary";
import { labelFor } from "@/utils/repository-labels";
import { repositoryTags } from "./RepositoryTags";
export function useRepositoryFacts({
  type,
  namespace,
  name,
  external,
  revision,
  facts,
  metadata,
  info,
  hasSafetensors,
}) {
  const summary = useRepositorySummary(
    external ? null : type,
    namespace,
    name,
    revision,
  );
  const defaults = summary?.default_row_count;
  const preview =
    facts && (!summary?.revision || facts.revision === summary.revision)
      ? facts
      : null;
  const matchesDefault =
    preview?.split != null || defaults?.split != null
      ? preview?.split === defaults?.split &&
        preview?.subset === defaults?.subset
      : preview?.file?.path === defaults?.file;
  const rowCount = preview
    ? ((matchesDefault ? defaults?.rows : null) ?? preview.totalRows)
    : defaults?.rows;
  const scope = preview
    ? [preview.subset, preview.split].filter(Boolean).join(" / ") ||
      preview.file?.path
    : [defaults?.subset, defaults?.split].filter(Boolean).join(" / ") ||
      defaults?.file;
  const sha =
    summary?.revision ??
    preview?.revision ??
    (revision === "main" ? info?.sha : undefined);
  const tags = Array.from(
    repositoryTags({
      metadata,
      info: revision === "main" ? info : null,
      hasSafetensors: hasSafetensors || Boolean(summary?.safetensors),
    }).values(),
  );
  const labels = (kind) =>
    tags
      .filter((tag) => tag.kind === kind)
      .map((tag) => tag.label)
      .join("、");
  const format = labels("format") || labelFor("format", preview?.file?.format);
  const factsList = [
    ["任务", labels("task")],
    ["框架", labels("library")],
    ["样本模态", preview?.modalities?.join("、")],
    [
      "文件格式",
      summary?.safetensors && format === "Safetensors" ? null : format,
    ],
    [
      "数据集总大小",
      summary?.dataset_size_bytes != null
        ? formatDatasetSize(summary.dataset_size_bytes)
        : null,
    ],
    ["许可证", labels("license")],
    [scope ? "行数 · " + scope : "行数", rowCount?.toLocaleString("zh-CN")],
  ].filter(([, value]) => value);
  return { factsList, summary, sha, tags, preview };
}
function formatDatasetSize(bytes) {
  if (bytes == null) return "—";
  let size = bytes;
  const units = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"];
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toLocaleString("zh-CN", { maximumFractionDigits: 1 })} ${units[unit]}`;
}

import { Button } from "@eacsu/mina-ui";
import ArticleOutline from "@/components/repo/ArticleOutline";
import SidebarRelationshipsCard from "@/components/repo/metadata/SidebarRelationshipsCard.jsx";
import {
  ModelWeights,
  RepositoryDownloadTrend,
  useRepositorySummary,
} from "@/components/repo/RepositorySummary";
import RepositoryStorage from "@/components/repo/RepositoryStorage";

import { labelFor } from "@/utils/repository-labels";
import { repositoryTags } from "./RepositoryTags";
import RevisionPicker from "@/features/dataset-detail/RevisionPicker";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";

dayjs.extend(relativeTime);

export default function RepositorySidebar({
  type,
  onRevision,
  hasSafetensors,
  external,
  namespace,
  namespaceLink,
  name,
  revision,
  info,
  metadata,
  facts,
  readmeContent,
  tab,
  onTab,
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
    (revision === "main" ? info.sha : undefined);
  const tags = Array.from(
    repositoryTags({
      metadata,
      info: revision === "main" ? info : null,
      hasSafetensors,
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
  return (
    <aside
      className={`repo-sidebar ${type === "dataset" ? "dataset-overview-sidebar" : "repo-" + type + "-sidebar"}`}
    >
      <section className="dataset-summary-group">
        <div className="dataset-section-heading">
          <h2>仓库信息</h2>
          <Button
            variant="ghost"
            type="button"
            className="dataset-name-button"
            onClick={() => onTab(tab === "metadata" ? "card" : "metadata")}
          >
            {tab === "metadata" ? "返回概览" : "查看元数据"}{" "}
            <span className="i-carbon-arrow-right" />
          </Button>
        </div>
        <dl className="repo-facts">
          {factsList.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {summary?.safetensors && <ModelWeights summary={summary.safetensors} />}
        {!factsList.length && !summary?.safetensors && (
          <p className="dataset-note">暂无仓库属性</p>
        )}
      </section>
      <section>
        <h2>版本与活动</h2>
        <dl className="repo-facts">
          <div>
            <dt>版本</dt>
            <dd>
              {external ? (
                revision
              ) : (
                <RevisionPicker
                  repoType={type}
                  namespace={namespace}
                  name={name}
                  revision={revision}
                  onChange={onRevision}
                />
              )}
            </dd>
          </div>
          {sha && (
            <div>
              <dt>最近提交</dt>
              <dd>
                <code title={sha}>{sha.slice(0, 7)}</code>
              </dd>
            </div>
          )}
          {revision === "main" &&
            info.lastModified &&
            dayjs(info.lastModified).isValid() && (
              <div>
                <dt>更新于</dt>
                <dd>
                  <time dateTime={info.lastModified}>
                    {dayjs(info.lastModified).fromNow()}
                  </time>
                </dd>
              </div>
            )}
        </dl>
        {!external && (
          <RepositoryDownloadTrend
            type={type}
            namespace={namespace}
            name={name}
          />
        )}
      </section>
      {tab === "card" && <ArticleOutline content={readmeContent} />}
      <SidebarRelationshipsCard
        namespace={namespace}
        namespaceLink={namespaceLink}
        metadata={metadata}
        metadataInHeader
        repoType={type}
      />
      <RepositoryStorage storage={info.storage} namespace={namespace} />
    </aside>
  );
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

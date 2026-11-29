import { useEffect, useState } from "react";
import ArticleOutline from "@/components/repo/ArticleOutline";
import DetailedMetadataPanel from "@/components/repo/metadata/DetailedMetadataPanel.jsx";
import SidebarRelationshipsCard from "@/components/repo/metadata/SidebarRelationshipsCard.jsx";
import { RepositoryDownloadTrend, useRepositorySummary } from "@/components/repo/RepositorySummary";
import RepositoryStorage from "@/components/repo/RepositoryStorage";
import api from "@/utils/api";
import { datasetSources, selectDatasetSource } from "./sources";

export function DatasetOverviewSidebar({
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
  const summary = useRepositorySummary("dataset", namespace, name, revision);
  const defaults = summary?.default_row_count;
  const preview =
    facts && (!summary?.revision || facts.revision === summary.revision)
      ? facts
      : null;
  const matchesDefault =
    preview?.split != null || defaults?.split != null
      ? preview?.split === defaults?.split && preview?.subset === defaults?.subset
      : preview?.file?.path === defaults?.file;
  const rowCount = preview
    ? (matchesDefault ? defaults?.rows : null) ?? preview.totalRows
    : defaults?.rows;
  const scope = preview
    ? [preview.subset, preview.split].filter(Boolean).join(" / ") || preview.file?.path
    : [defaults?.subset, defaults?.split].filter(Boolean).join(" / ") || defaults?.file;
  const sha =
    summary?.revision ?? preview?.revision ?? (revision === "main" ? info.sha : undefined);
  return (
    <aside className="dataset-overview-sidebar">
      <div className="dataset-summary-group">
        <section className="dataset-overview-info">
          <div className="dataset-section-heading">
            <h2>数据集信息</h2>
            <button
              type="button"
              className="dataset-name-button"
              onClick={() => onTab(tab === "metadata" ? "card" : "metadata")}
            >
              {tab === "metadata" ? "返回概览" : "查看完整元数据"}
            </button>
          </div>
          <div className="repo-summary-metric dataset-row-count">
            <span>行数{scope ? ` · ${scope}` : ""}</span>
            <strong className="repo-summary-number">
              {rowCount?.toLocaleString("zh-CN") ?? "—"}
            </strong>
          </div>
          <dl className="dataset-facts">
            {preview?.modalities?.length > 0 && (
              <div>
                <dt>样本模态</dt>
                <dd>{preview.modalities.join(" · ")}</dd>
              </div>
            )}
            <div>
              <dt>数据集总大小</dt>
              <dd>{formatDatasetSize(summary?.dataset_size_bytes)}</dd>
            </div>
          </dl>
          <RepositoryDownloadTrend type="dataset" namespace={namespace} name={name} />
          <div className="dataset-identity-facts">
            <button type="button" onClick={() => onTab("files")}>
              浏览文件
            </button>
          </div>
        </section>
      </div>
      <div className="dataset-repository-sections">
        <SidebarRelationshipsCard
          namespace={namespace}
          namespaceLink={namespaceLink}
          metadata={metadata}
          metadataInHeader
          sha={sha}
          repoType="dataset"
        />
        {tab === "card" && <ArticleOutline content={readmeContent} />}
        <RepositoryStorage storage={info.storage} namespace={namespace} />
      </div>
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

function describeType(feature) {
  const dtype =
    typeof feature === "string" ? feature : (feature?.dtype ?? feature?._type);
  return typeof dtype === "string" ? dtype : null;
}

function schemaColumns(info, fallback) {
  const features = info?.features;
  if (Array.isArray(features)) {
    return features
      .filter((field) => typeof field?.name === "string")
      .map((field) => [field.name, describeType(field)]);
  }
  if (features && typeof features === "object") {
    return Object.entries(features).map(([name, field]) => [
      name,
      describeType(field),
    ]);
  }
  return (fallback ?? []).map((name) => [name, null]);
}

export function DatasetMetadata({
  namespace,
  name,
  revision,
  metadata,
  facts,
  readmeLoading,
  readmeError,
  external,
}) {
  const [sources, setSources] = useState(null);
  useEffect(() => {
    if (external) return;
    const controller = new AbortController();
    const root = [namespace, name].map(encodeURIComponent).join("/");
    api
      .get(`/api/dataset-viewer/${root}/files`, {
        signal: controller.signal,
        params: { revision, auto_preview: true },
      })
      .then(({ data }) => {
        if (!controller.signal.aborted) setSources(datasetSources(data));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [namespace, name, revision, external]);

  const selected = sources && selectDatasetSource(sources, facts);
  const subset = selected?.selection?.subset.name ?? facts?.subset;
  const split = selected?.selection?.split.name ?? facts?.split;
  const file = facts?.file ?? selected?.file;
  const info = metadata.dataset_info;
  const config = Array.isArray(info)
    ? (info.find((entry) => entry.config_name === subset) ??
      (info.length === 1 ? info[0] : null))
    : info;
  const columns = schemaColumns(config, facts?.columns);

  return (
    <div className="dataset-metadata">
      <section>
        <div className="dataset-section-heading">
          <h2>完整元数据</h2>
          <code className="dataset-note" title={revision}>
            README.md
          </code>
        </div>
        {readmeLoading ? (
          <p role="status">正在读取 README.md…</p>
        ) : (
          <>
            {readmeError && (
              <p role="alert" className="dataset-note">
                {readmeError}
              </p>
            )}
            {file && (
              <div>
                <h3>数据配置</h3>
                <dl className="dataset-configuration">
                  {subset && (
                    <div>
                      <dt>子集</dt>
                      <dd>{subset}</dd>
                    </div>
                  )}
                  {split && (
                    <div>
                      <dt>划分</dt>
                      <dd>{split}</dd>
                    </div>
                  )}
                  <div>
                    <dt>数据文件</dt>
                    <dd>
                      <code>{file.path}</code>
                    </dd>
                  </div>
                  {facts?.totalRows != null && (
                    <div>
                      <dt>行数</dt>
                      <dd>{facts.totalRows.toLocaleString("zh-CN")}</dd>
                    </div>
                  )}
                </dl>
              </div>
            )}
            {columns.length > 0 && (
              <>
                <h3>数据字段</h3>
                <div className="dataset-sheet-scroll">
                  <table className="dataset-sheet-table">
                    <thead>
                      <tr>
                        <th scope="col">字段</th>
                        <th scope="col">类型</th>
                      </tr>
                    </thead>
                    <tbody>
                      {columns.map(([column, type]) => (
                        <tr key={column}>
                          <th scope="row">{column}</th>
                          <td>{type ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            {!readmeError && Object.keys(metadata).length === 0 && (
              <p className="dataset-note">README.md 中未找到元数据。</p>
            )}
          </>
        )}
      </section>
      {!readmeLoading && Object.keys(metadata).length > 0 && (
        <details className="dataset-metadata-extra">
          <summary>其他 README 元数据</summary>
          <DetailedMetadataPanel metadata={metadata} repoType="dataset" />
        </details>
      )}
    </div>
  );
}

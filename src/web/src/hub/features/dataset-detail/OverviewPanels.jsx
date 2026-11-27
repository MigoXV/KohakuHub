import { useEffect, useState } from "react";
import { ElButton } from "@shared/ui";
import DetailedMetadataPanel from "@/components/repo/metadata/DetailedMetadataPanel.jsx";
import api from "@/utils/api";
import DatasetCopy from "./DatasetCopy";
import { datasetSources, selectDatasetSource } from "./sources";

export function DatasetOverviewSidebar({
  info,
  metadata,
  facts,
  tab,
  likes,
  liked,
  onLike,
  onTab,
  onClone,
  onSource,
  copySource,
}) {
  const license = metadata.license;
  const languages = metadata.language;
  const tags = metadata.tags;
  const formatSize = (bytes) =>
    bytes < 1024 ** 2
      ? `${(bytes / 1024).toFixed(1)} KiB`
      : `${(bytes / 1024 ** 2).toFixed(1)} MiB`;
  return (
    <aside className="dataset-overview-sidebar">
      <div className="dataset-overview-actions">
        <ElButton type="primary" onClick={onClone}>
          使用数据集
        </ElButton>
        {copySource && (
          <DatasetCopy
            {...copySource}
            isPrivate={info.private}
            hasXet={copySource.revision === "main" && info.hasXetFiles === true}
          />
        )}
        {onSource && (
          <button
            type="button"
            className="dataset-quiet-button"
            onClick={onSource}
          >
            查看来源
          </button>
        )}
      </div>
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
        <dl className="dataset-facts">
          {facts?.modalities?.length > 0 && (
            <div>
              <dt>样本模态</dt>
              <dd>{facts.modalities.join(" · ")}</dd>
            </div>
          )}
          {facts?.totalRows != null && (
            <div>
              <dt>{facts.split || facts.subset || "当前文件"}行数</dt>
              <dd>{facts.totalRows.toLocaleString("zh-CN")} 行</dd>
            </div>
          )}
          {typeof facts?.file?.size === "number" && (
            <div>
              <dt>预览文件大小</dt>
              <dd>{formatSize(facts.file.size)}</dd>
            </div>
          )}
          {typeof info.downloads === "number" && (
            <div>
              <dt>下载量</dt>
              <dd>{info.downloads.toLocaleString("zh-CN")} 次</dd>
            </div>
          )}
          {license && (
            <div>
              <dt>许可证</dt>
              <dd>{String(license)}</dd>
            </div>
          )}
          {languages && (
            <div>
              <dt>语言</dt>
              <dd>{[languages].flat().join("、")}</dd>
            </div>
          )}
          {typeof info.storage?.used_bytes === "number" && (
            <div>
              <dt>存储用量</dt>
              <dd>{formatSize(info.storage.used_bytes)}</dd>
            </div>
          )}
          {info.lastModified && (
            <div>
              <dt>最近更新</dt>
              <dd>{new Date(info.lastModified).toLocaleDateString("zh-CN")}</dd>
            </div>
          )}
        </dl>
        <div className="dataset-identity-facts">
          <span>{info.private ? "私有" : "公开"}</span>
          <button type="button" aria-pressed={liked} onClick={onLike}>
            <span
              className={
                liked ? "i-carbon-favorite-filled" : "i-carbon-favorite"
              }
              aria-hidden="true"
            />
            {likes.toLocaleString("zh-CN")} 点赞
          </button>
          <button type="button" onClick={() => onTab("files")}>
            浏览文件
          </button>
        </div>
        {tags?.length > 0 && (
          <ul className="dataset-tags" aria-label="标签">
            {[tags].flat().map((tag) => (
              <li key={tag}>{tag}</li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  );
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

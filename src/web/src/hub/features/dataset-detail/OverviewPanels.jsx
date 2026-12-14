import { Group, Loading, ScrollArea } from "@eacsu/mina-ui";

import { useEffect, useState } from "react";
import DetailedMetadataPanel from "@/components/repo/metadata/DetailedMetadataPanel.jsx";
import api from "@/utils/api";
import { datasetSources, selectDatasetSource } from "./sources";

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
  const [statistics, setStatistics] = useState(null);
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
        if (controller.signal.aborted) return;
        const catalog = datasetSources(data);
        const snapshot = data.commit || revision;
        const preferred = facts?.revision === snapshot ? facts : null;
        const { selection, file } = selectDatasetSource(catalog, preferred);
        setSources({ ...catalog, snapshot });
        if (!file) return;
        const scope = selection
          ? { subset: selection.subset.name, split: selection.split.name }
          : { path: file.path };
        return api
          .post(
            `/api/dataset-viewer/${root}/statistics`,
            { revision: snapshot, ...scope },
            { signal: controller.signal },
          )
          .then(({ data }) => {
            if (!controller.signal.aborted && data?.columns)
              setStatistics(data);
          });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [namespace, name, revision, external, facts]);

  const preview =
    sources && sources.snapshot !== facts?.revision ? null : facts;
  const selected = sources && selectDatasetSource(sources, preview);
  const subset = selected?.selection?.subset.name ?? preview?.subset;
  const split = selected?.selection?.split.name ?? preview?.split;
  const file = preview?.file ?? selected?.file;
  const info = metadata.dataset_info;
  const config = Array.isArray(info)
    ? (info.find((entry) => entry.config_name === subset) ??
      (info.length === 1 ? info[0] : null))
    : info;
  const schema = schemaColumns(config, preview?.columns);
  const columns = schema.length
    ? schema
    : Object.keys(statistics?.columns ?? {}).map((name) => [name, null]);
  const rows =
    preview?.totalRows ??
    (statistics && !statistics.partial ? statistics.row_count : null);
  const categories = Object.entries(statistics?.columns ?? {}).filter(
    ([, field]) => field.kind === "classes" && field.frequencies?.length > 0,
  );
  const readme =
    "/datasets/" +
    [namespace, name, "blob", revision, "README.md"]
      .map(encodeURIComponent)
      .join("/");

  return (
    <div className="dataset-metadata">
      <section>
        <div className="dataset-section-heading">
          <h2>
            数据字段{" "}
            {columns.length > 0 && <small>共 {columns.length} 个字段</small>}
          </h2>
          {!readmeError && <a href={readme}>查看 README.md ↗</a>}
        </div>
        {readmeLoading ? (
          <Loading label="正在读取 README.md…" />
        ) : (
          <>
            {readmeError && (
              <p role="alert" className="dataset-note">
                {readmeError}
              </p>
            )}
            {columns.length ? (
              <ScrollArea label="字段定义" className="dataset-sheet-scroll">
                <table className="dataset-sheet-table">
                  <thead>
                    <tr>
                      <th scope="col">字段名</th>
                      <th scope="col">类型</th>
                      {statistics && (
                        <th scope="col">
                          {statistics.partial ? "抽样非空行数" : "非空行数"}
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {columns.map(([column, type]) => {
                      const profile = statistics?.columns[column];
                      // Audio profiles count known durations, image profiles may omit all values.
                      const known =
                        profile &&
                        !["audio", "image"].includes(profile.type) &&
                        Number.isInteger(profile.missing) &&
                        profile.kind !== "unavailable";
                      return (
                        <tr key={column}>
                          <th scope="row">
                            <code>{column}</code>
                          </th>
                          <td>{type ?? profile?.type ?? "—"}</td>
                          {statistics && (
                            <td>
                              {known
                                ? `${statistics.row_count - profile.missing} / ${statistics.row_count}`
                                : "—"}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </ScrollArea>
            ) : (
              <p className="dataset-note">暂无可用的字段定义。</p>
            )}
            {file && (
              <Group title="子集与划分">
                <ScrollArea label="子集与划分" className="dataset-sheet-scroll">
                  <table className="dataset-sheet-table">
                    <thead>
                      <tr>
                        <th>子集</th>
                        <th>划分</th>
                        <th>数据文件</th>
                        <th>行数</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>{subset || "—"}</td>
                        <td>{split || "—"}</td>
                        <td>
                          {(
                            selected?.selection?.split.files ?? [file.path]
                          ).map((path) => (
                            <code key={path}>{path}</code>
                          ))}
                        </td>
                        <td>{rows?.toLocaleString("zh-CN") ?? "—"}</td>
                      </tr>
                    </tbody>
                  </table>
                </ScrollArea>
              </Group>
            )}
            {categories.map(([name, field]) => (
              <section className="dataset-categories" key={name}>
                <h3>
                  类别分布{" "}
                  <small>
                    {name} · {statistics.partial ? "抽样 " : ""}
                    {statistics.row_count} 行
                  </small>
                </h3>
                {[
                  ...field.frequencies,
                  ...(field.other ? [["其他", field.other]] : []),
                ].map(([value, count], i) => (
                  <div key={i}>
                    <span>{String(value)}</span>
                    <span>{count}</span>
                    <progress
                      aria-label={`${name} · ${String(value)}`}
                      value={count}
                      max={statistics.row_count || 1}
                    />
                  </div>
                ))}
              </section>
            ))}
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

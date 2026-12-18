import { Histogram, HorizontalBarChart } from "@eacsu/mina-charts";
import { Button, SearchInput, Loading, ScrollArea } from "@eacsu/mina-ui";

import { Fragment, useEffect, useState } from "react";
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
  external,
}) {
  const [loading, setLoading] = useState(!external);
  const [sources, setSources] = useState(null);
  const [statistics, setStatistics] = useState(null);
  useEffect(() => {
    if (external) return;
    const controller = new AbortController();
    setSources(null);
    setStatistics(null);
    setLoading(true);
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
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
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
    ? (info.find((entry) => entry?.config_name === subset) ??
      (info.length === 1 ? info[0] : null))
    : info;
  const schema = schemaColumns(config, preview?.columns);
  const fields = new Map(schema);
  for (const field of [
    ...(preview?.columns ?? []),
    ...Object.keys(statistics?.columns ?? {}),
  ]) {
    if (!fields.has(field)) fields.set(field, null);
  }
  const paths = selected?.selection?.split.files ?? (file ? [file.path] : []);
  return (
    <section className="dataset-metadata">
      <FieldTable
        columns={[...fields]}
        statistics={statistics}
        loading={loading}
      />
      {paths.length > 0 && (
        <div className="metadata-source">
          <span>
            {[subset, split].filter(Boolean).join(" / ") || "数据文件"}
          </span>
          {paths.length === 1 ? (
            <code>{paths[0]}</code>
          ) : (
            <details>
              <summary>{paths.length} 个数据文件</summary>
              {paths.map((path) => (
                <code key={path}>{path}</code>
              ))}
            </details>
          )}
        </div>
      )}
    </section>
  );
}

function knownCount(profile) {
  return (
    profile &&
    !["audio", "image"].includes(profile.type) &&
    Number.isInteger(profile.missing) &&
    profile.kind !== "unavailable"
  );
}

function Profile({ column, statistics, loading }) {
  const profile = statistics?.columns[column];
  const total = statistics?.row_count;
  const classes =
    profile?.kind === "classes" && profile.frequencies?.length > 0;
  const title = classes
    ? "类别分布"
    : ({
        numeric: "数值分布",
        lengths: "字符长度分布",
        duration: "时长分布（秒）",
      }[profile?.kind] ?? "字段统计");
  return (
    <section className="field-profile" aria-label={column + " 字段统计"}>
      <h3>
        {title} <code>{column}</code>
      </h3>
      {loading ? (
        <Loading label="正在读取统计…" />
      ) : !profile || profile.kind === "unavailable" ? (
        <p className="dataset-note">暂无该字段的统计。</p>
      ) : (
        <>
          <p className="dataset-note">
            {statistics.partial ? "抽样 " : ""}
            {total.toLocaleString("zh-CN")} 行
            {knownCount(profile) && (
              <>
                {" "}
                · 缺失 {profile.missing.toLocaleString("zh-CN")} 行
                {total > 0 &&
                  "（" + ((100 * profile.missing) / total).toFixed(1) + "%）"}
              </>
            )}
            {classes && profile.unique != null && <> · {profile.unique} 类</>}
          </p>
          {classes ? (
            <HorizontalBarChart
              label={column + " 类别分布"}
              population={total}
              data={[
                ...profile.frequencies,
                ...(profile.other ? [["其他", profile.other]] : []),
              ].map(([value, count], i) => ({
                id: String(i),
                label: String(value),
                value: count,
                color: "var(--accent-strong)",
              }))}
            />
          ) : profile.bins?.length > 0 && profile.edges?.length ? (
            <>
              <Histogram
                compact
                label={column + " " + title}
                value={{ bins: profile.edges, values: profile.bins }}
                formatValue={(n) => n + " 行"}
              />
              <div className="field-range">
                <span>{profile.min}</span>
                <span>{profile.max}</span>
              </div>
            </>
          ) : (
            <p className="dataset-note">暂无分布数据。</p>
          )}
        </>
      )}
    </section>
  );
}

function FieldTable({ columns, statistics, loading }) {
  const [search, setSearch] = useState("");
  const [selection, setSelection] = useState(null);
  const [narrow, setNarrow] = useState(
    () => window.matchMedia("(max-width: 899px)").matches,
  );
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 899px)");
    const update = () => setNarrow(mq.matches);
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  const visible = columns.filter(([name]) =>
    name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const selected = visible.some(([name]) => name === selection)
    ? selection
    : narrow
      ? null
      : (visible.find(([name]) => {
          const field = statistics?.columns[name];
          return field?.frequencies?.length || field?.bins?.length;
        }) ?? visible[0])?.[0];
  const detail = selected != null && (
    <Profile column={selected} statistics={statistics} loading={loading} />
  );
  return (
    <>
      <div className="dataset-section-heading">
        <h2>
          数据字段 <small>共 {columns.length} 个字段</small>
        </h2>
        {columns.length > 0 && (
          <SearchInput
            aria-label="搜索字段"
            placeholder="搜索字段"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        )}
      </div>
      {!columns.length && loading ? (
        <Loading label="正在读取字段…" />
      ) : !visible.length ? (
        <p className="dataset-note">
          {columns.length ? "没有匹配的字段。" : "暂无可用的字段定义。"}
        </p>
      ) : (
        <div className="field-browser">
          <ScrollArea label="字段定义" className="dataset-sheet-scroll">
            <table className="dataset-sheet-table">
              <thead>
                <tr>
                  <th scope="col">字段名</th>
                  <th scope="col">类型</th>
                  <th scope="col">
                    {statistics?.partial ? "抽样非空行数" : "非空行数"}
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map(([column, type]) => {
                  const profile = statistics?.columns[column];
                  const active = column === selected;
                  function choose() {
                    setSelection(narrow && active ? null : column);
                  }
                  return (
                    <Fragment key={column}>
                      <tr
                        className="field-row"
                        data-selected={active}
                        onClick={choose}
                      >
                        <th scope="row">
                          <Button
                            variant="ghost"
                            type="button"
                            aria-expanded={narrow ? active : undefined}
                            aria-pressed={narrow ? undefined : active}
                          >
                            <code>{column}</code>
                          </Button>
                        </th>
                        <td>{type ?? profile?.type ?? "—"}</td>
                        <td>
                          {knownCount(profile)
                            ? (
                                statistics.row_count - profile.missing
                              ).toLocaleString("zh-CN")
                            : "—"}
                        </td>
                      </tr>
                      {narrow && active && (
                        <tr>
                          <td colSpan={3}>{detail}</td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </ScrollArea>
          {!narrow && detail}
        </div>
      )}
    </>
  );
}

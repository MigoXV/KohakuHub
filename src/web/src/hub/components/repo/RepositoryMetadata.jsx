import { Loading } from "@eacsu/mina-ui";
import { DatasetMetadata } from "@/features/dataset-detail/OverviewPanels";
import RevisionPicker from "@/features/dataset-detail/RevisionPicker";
import { labelFor } from "@/utils/repository-labels";
import MetricsCard from "./metadata/MetricsCard";
import { ModelWeights } from "./RepositorySummary";
import { useRepositoryFacts } from "./useRepositoryFacts";
import "./RepositoryMetadata.css";

function values(field) {
  return [
    ...new Set(
      [field]
        .flat()
        .filter((value) => typeof value === "string" && value.trim()),
    ),
  ];
}

function References({ items, type }) {
  return (
    <div className="metadata-values">
      {items.map((id) => {
        const parts = id.split("/");
        return parts.length === 2 &&
          parts.every((part) => part && !/^\.{1,2}$/.test(part)) ? (
          <a
            key={id}
            href={`/${type}s/${parts.map(encodeURIComponent).join("/")}`}
          >
            {id}
          </a>
        ) : (
          <span key={id}>{id}</span>
        );
      })}
    </div>
  );
}

export default function RepositoryMetadata(props) {
  const {
    type,
    namespace,
    namespaceLink,
    name,
    revision,
    metadata,
    external,
    readmeError,
    readmeLoading,
    readmePath,
    onRevision,
  } = props;
  const { factsList, summary, sha, tags, preview } = useRepositoryFacts(props);
  const model = type === "model";
  const weights = summary?.safetensors;
  const precision = new Set(
    Object.keys(weights?.parameters ?? {}).map((t) => t.toLowerCase()),
  );
  const keywords = tags.filter(
    (t) => !t.kind && !precision.has(t.label.toLowerCase()),
  );
  const readme =
    readmePath &&
    "/" +
      [type + "s", namespace, name, "blob", revision, readmePath]
        .map(encodeURIComponent)
        .join("/");
  const fields = [
    ["作者", <a href={namespaceLink}>{namespace}</a>],
    ...factsList,
    [
      "语言",
      values(metadata.language)
        .map((l) => labelFor("language", l))
        .join("、"),
    ],
    ["评估指标", values(metadata.metrics).join("、")],
    ...[
      ["base_model", "基础模型", "model"],
      ["datasets", "训练数据集", "dataset"],
      ["source_datasets", "来源数据集", "dataset"],
    ].map(([key, label, target]) => {
      const items = values(metadata[key]);
      return [
        label,
        items.length > 0 && <References items={items} type={target} />,
      ];
    }),
  ].filter(([, value]) => value);
  const evaluations =
    model &&
    Array.isArray(metadata.eval_results) &&
    metadata.eval_results.length > 0 &&
    metadata.eval_results.every(
      (result) => result && typeof result === "object",
    );
  const handled = new Set([
    "tags",
    "license",
    "task_categories",
    "library_name",
    "pipeline_tag",
    "language",
    "metrics",
    "datasets",
    "base_model",
    "source_datasets",
  ]);
  const extra = Object.entries(metadata).filter(
    ([key, value]) =>
      !(key === "eval_results" && evaluations) &&
      (!handled.has(key) || [value].flat().some((v) => typeof v !== "string")),
  );
  return (
    <div className="repository-metadata">
      <div className="metadata-toolbar">
        <h2>{model ? "模型属性" : "数据集属性"}</h2>
        {external ? (
          revision
        ) : (
          <RevisionPicker
            repoType={type}
            {...{ namespace, name, revision }}
            onChange={onRevision}
          />
        )}
        {sha && <code title={sha}>{sha.slice(0, 7)}</code>}
        {readme && !readmeError && <a href={readme}>查看 README.md ↗</a>}
      </div>
      {readmeLoading && <Loading label="正在读取 README.md…" />}
      {readmeError && (
        <p role="alert" className="dataset-note">
          {readmeError}
        </p>
      )}
      <div className={weights ? "metadata-with-weights" : undefined}>
        <dl className="metadata-facts">
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
          {keywords.length > 0 && (
            <div className="metadata-tags">
              <dt>标签</dt>
              <dd>
                <ul aria-label="仓库标签" className="metadata-values">
                  {keywords.map(({ label }) => (
                    <li key={label}>{label}</li>
                  ))}
                </ul>
              </dd>
            </div>
          )}
        </dl>
        {weights && <ModelWeights summary={weights} />}
      </div>
      {evaluations && <MetricsCard results={metadata.eval_results} />}
      {!model && (
        <DatasetMetadata
          {...{ namespace, name, revision, metadata, external }}
          facts={preview}
        />
      )}
      {extra.length > 0 && (
        <details className="dataset-metadata-extra">
          <summary>其他 README 元数据</summary>
          <dl className="metadata-extra-list">
            {extra.map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>
                  <pre>
                    {typeof value === "string"
                      ? value
                      : JSON.stringify(value, null, 2)}
                  </pre>
                </dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      {!readmeLoading && !readmeError && !Object.keys(metadata).length && (
        <p className="dataset-note">README.md 中未找到元数据。</p>
      )}
    </div>
  );
}

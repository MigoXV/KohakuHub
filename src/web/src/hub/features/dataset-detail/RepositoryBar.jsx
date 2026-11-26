import { PaperBreadcrumb } from "@shared/PaperBreadcrumb";

const tabs = [
  ["card", "概览"],
  ["viewer", "数据工作台"],
  ["files", "文件与版本"],
];

export default function DatasetRepositoryBar({
  namespace,
  name,
  namespaceLink,
  tab,
  onTab,
  onCopy,
  viewerAvailable,
  onSettings,
  filesBadge,
}) {
  const selected =
    tab === "metadata" ? "card" : tab === "commits" ? "files" : tab;
  return (
    <div className="dataset-repository-bar">
      <div className="dataset-repository-location">
        <PaperBreadcrumb
          label="仓库位置"
          items={[
            { label: "数据集", to: "/datasets" },
            { label: namespace, to: namespaceLink },
            { label: name },
          ]}
        />
        <button
          className="repo-copy-id"
          onClick={onCopy}
          aria-label="复制仓库 ID"
        >
          <span className="i-carbon-copy" aria-hidden="true" />
        </button>
      </div>
      <div className="dataset-repository-actions">
        <nav className="dataset-repository-tabs" aria-label="数据集详情">
          {tabs.map(([id, label]) =>
            id !== "viewer" || viewerAvailable ? (
              <button
                key={id}
                type="button"
                aria-current={selected === id ? "page" : undefined}
                onClick={() => onTab(id)}
              >
                {label}
                {id === "files" && filesBadge}
              </button>
            ) : null,
          )}
        </nav>
        {onSettings && (
          <button
            type="button"
            className="dataset-repository-settings"
            onClick={onSettings}
          >
            设置
          </button>
        )}
      </div>
    </div>
  );
}

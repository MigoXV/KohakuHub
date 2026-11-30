const tabIcons = {
  card: "i-carbon-document",
  viewer: "i-carbon-data-table",
  files: "i-carbon-folder",
  commits: "i-carbon-commit",
  metadata: "i-carbon-information",
};

const datasetTabs = [
  ["card", "概览"],
  ["viewer", "数据工作台"],
  ["files", "文件与版本"],
];

export default function RepositoryTabs({
  type,
  tab,
  datasetDetail,
  external,
  onTab,
  filesBadge,
  headerAction,
}) {
  const tabs = datasetDetail
    ? datasetTabs
    : [
        ["card", { model: "模型说明", dataset: "数据集说明", space: "应用" }[type]],
        ["files", "文件"],
        ["commits", "提交"],
        ...(type === "model" ? [] : [["metadata", "元数据"]]),
        ...(type === "dataset" ? [["viewer", "数据预览"]] : []),
      ];
  const selected = datasetDetail
    ? { metadata: "card", commits: "files" }[tab] ?? tab
    : tab;

  return (
    <nav
      className={headerAction ? "repo-tabs repo-tabs-with-action" : "repo-tabs"}
      aria-label={datasetDetail ? "数据集详情" : "仓库页签"}
    >
      <div>
        {tabs.map(([id, label]) =>
          datasetDetail && id === "viewer" && external ? null : (
            <button
              key={id}
              type="button"
              aria-current={selected === id ? "page" : undefined}
              disabled={id === "commits" && external}
              onClick={() => onTab(id)}
            >
              <span className={`repo-tab-icon ${tabIcons[id]}`} aria-hidden="true" />
              {label}
              {id === "files" && filesBadge}
            </button>
          ),
        )}
      </div>
      {headerAction}
    </nav>
  );
}

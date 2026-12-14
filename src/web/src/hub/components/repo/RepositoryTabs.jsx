import { Button } from "@eacsu/mina-ui";
export default function RepositoryTabs({
  type,
  tab,
  external,
  onTab,
  filesBadge,
  headerAction,
  onSettings,
}) {
  const tabs = [
    ["card", "概览"],
    ["files", "文件"],
    ["commits", "提交记录"],
    ["metadata", "元数据"],
    ...(type === "dataset" && !external ? [["viewer", "数据工作台"]] : []),
  ];
  return (
    <nav
      className="repo-tabs"
      aria-label={type === "dataset" ? "数据集详情" : "仓库页签"}
    >
      <div>
        {tabs.map(([id, label]) => (
          <Button
            variant="ghost"
            key={id}
            type="button"
            aria-current={tab === id ? "page" : undefined}
            disabled={id === "commits" && external}
            onClick={() => onTab(id)}
          >
            {label}
            {id === "files" && filesBadge}
          </Button>
        ))}
        {onSettings && !external && (
          <Button
            variant="ghost"
            type="button"
            className="repo-settings-tab"
            aria-current={tab === "settings" ? "page" : undefined}
            onClick={onSettings}
          >
            设置
          </Button>
        )}
      </div>
      {headerAction}
    </nav>
  );
}

import { TabNav } from "@eacsu/mina-ui";
import { Link } from "react-router-dom";

export function repositoryTabPath(
  base,
  tab,
  revision,
  filePath = "",
  historyRevision = revision,
) {
  if (tab === "commits")
    return base + "/commits/" + encodeURIComponent(historyRevision);
  if (tab === "files") {
    const path = filePath
      ? "/" + filePath.split("/").map(encodeURIComponent).join("/")
      : "";
    return base + "/tree/" + encodeURIComponent(revision) + path;
  }
  if (tab === "settings") return base + "/settings";
  const params = new URLSearchParams();
  if (tab !== "card") params.set("tab", tab);
  if (revision !== "main") params.set("revision", revision);
  return base + (params.size ? "?" + params : "");
}

export default function RepositoryTabs({
  type,
  tab,
  external,
  base,
  revision,
  historyRevision,
  filePath,
  filesBadge,
  headerAction,
  canWrite,
}) {
  const tabs = [
    ["card", "概览"],
    ["files", "文件"],
    ["commits", "提交记录"],
    ["metadata", "元数据"],
    ...(type === "dataset" && !external ? [["viewer", "数据工作台"]] : []),
    ...(canWrite && !external ? [["settings", "设置"]] : []),
  ];
  return (
    <TabNav
      className="repo-tabs"
      label={type === "dataset" ? "数据集详情" : "仓库页签"}
      value={tab}
      items={tabs.map(([value, label]) => {
        if (value === "commits" && external)
          return { value, label, disabled: true };
        const to = repositoryTabPath(
          base,
          value,
          revision,
          filePath,
          historyRevision,
        );
        return {
          value,
          label,
          badge: value === "files" && filesBadge,
          end: value === "settings",
          asChild: true,
          children: <Link to={to} />,
        };
      })}
      actions={headerAction}
    />
  );
}

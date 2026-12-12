import { useId } from "react";
import { Link } from "react-router-dom";
import { DesignIcon } from "@shared/DesignIcon";
import AccountAvatar from "@/components/profile/AccountAvatar";
import { formatHumanReadable } from "@/utils/safetensors";
import { formatCount, labelFor } from "@/utils/repository-labels";
import "./ResourceCard.css";

const dateFormat = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "short",
  day: "numeric",
});

export default function ResourceCard({ repo, kind, typeLabel, note }) {
  const noteId = useId();
  const model = kind === "models";
  const fields = repo.metadata || {};
  const summary = fields.task?.[0]
    ? labelFor("task", fields.task[0])
    : fields[model ? "library" : "format"]?.[0];
  const date = repo.updated_at && new Date(repo.updated_at);
  const sizeLabel = model ? "参数" : "行";
  const config = repo.dataset_config
    ? "（" + repo.dataset_config + " 配置）"
    : "";
  const title = repo.id.replace("/", " / ");
  return (
    <Link
      to={
        "/" + kind + "/" + repo.id.split("/").map(encodeURIComponent).join("/")
      }
      className="discovery-card"
      title={title}
      aria-label={repo.id + (repo.private ? "，私有" : "")}
      aria-describedby={note ? noteId : undefined}
    >
      <div className="discovery-card-title">
        <AccountAvatar
          namespace={repo.author || repo.id.split("/")[0]}
          loading="lazy"
        />
        <span className="discovery-card-name">{title}</span>
        {repo.private && <span className="discovery-card-private">私有</span>}
      </div>
      <div className="discovery-card-meta">
        <div className="discovery-card-description">
          {typeLabel && <span className="resource-card-type">{typeLabel}</span>}
          {summary && (
            <span className="discovery-card-topic" title={summary}>
              {summary}
            </span>
          )}
          {repo.size != null && (
            <span
              className="discovery-card-size"
              title={
                repo.size.toLocaleString("zh-CN") + " " + sizeLabel + config
              }
            >
              {model ? formatHumanReadable(repo.size) : formatCount(repo.size)}{" "}
              {sizeLabel}
              {repo.dataset_config ? "（配置）" : ""}
            </span>
          )}
        </div>
        <div className="discovery-card-stats">
          {date && !Number.isNaN(date.getTime()) && (
            <time dateTime={date.toISOString()} title="最近更新">
              {dateFormat.format(date)}
            </time>
          )}
          {repo.downloads != null && (
            <span
              className="discovery-stat discovery-stat-downloads"
              title={"下载 " + repo.downloads.toLocaleString("zh-CN")}
            >
              <DesignIcon name="resultDownload" />
              {formatCount(repo.downloads)}
            </span>
          )}
          {repo.likes != null && (
            <span
              className="discovery-stat discovery-stat-likes"
              title={"喜欢 " + repo.likes.toLocaleString("zh-CN")}
            >
              <DesignIcon name="resultLike" />
              {formatCount(repo.likes)}
            </span>
          )}
        </div>
      </div>
      {note && (
        <p id={noteId} className="resource-card-note">
          {note}
        </p>
      )}
    </Link>
  );
}

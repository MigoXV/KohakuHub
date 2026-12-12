import { Link } from "react-router-dom";
import { DesignIcon } from "@shared/DesignIcon";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import AccountAvatar from "@/components/profile/AccountAvatar";
import { formatHumanReadable } from "@/utils/safetensors";
import { formatCount, labelFor } from "@/utils/repository-labels";
import "./RepositoryRows.css";

dayjs.extend(relativeTime);

function RepositoryRow({ repo, kind, discovery }) {
  const [owner, ...name] = repo.id.split("/");
  const model = kind === "models";
  const metadata = repo.metadata || {};
  const first = (value) => (Array.isArray(value) ? value[0] : value);
  const task = labelFor(
    "task",
    first(metadata.task) ||
      repo.pipeline_tag ||
      repo.cardData?.pipeline_tag ||
      first(repo.cardData?.task_categories),
  );
  const format = model
    ? labelFor(
        "library",
        first(metadata.library) ||
          repo.library_name ||
          repo.cardData?.library_name,
      )
    : labelFor(
        "format",
        first(metadata.format) ||
          repo.tags?.find((tag) => tag.startsWith("format:"))?.slice(7),
      );
  const size =
    discovery &&
    repo.size != null &&
    (model
      ? formatHumanReadable(repo.size) + " 参数"
      : formatCount(repo.size) + " 行");
  const date = repo.updated_at || repo.lastModified;
  const description = repo.description || repo.cardData?.description;
  const language = labelFor("language", first(metadata.language));
  const config = repo.dataset_config;
  const updated = date && dayjs(date);
  return (
    <Link
      to={
        "/" + kind + "/" + repo.id.split("/").map(encodeURIComponent).join("/")
      }
      className="repository-row"
      title={repo.id}
      aria-label={repo.id + (repo.private ? "，私有" : "")}
    >
      {discovery && (
        <AccountAvatar namespace={repo.author || owner} loading="lazy" />
      )}
      <div className="repository-row-content">
        <div className="repository-row-name">
          <div>
            <span>{owner} / </span>
            <strong>{name.join("/")}</strong>
          </div>
          {repo.private && <small>私有</small>}
        </div>
        {typeof description === "string" && description && (
          <p className="repository-row-description" title={description}>
            {description}
          </p>
        )}
        {(task || format || size || language) && (
          <div className="repository-row-details">
            {task && (
              <span className="repository-row-task" title={task}>
                {task}
              </span>
            )}
            {format && <span title={format}>{format}</span>}
            {size && (
              <span title={config ? config + " 配置 · " + size : size}>
                {config && config !== "default" ? config + " · " : ""}
                {size}
              </span>
            )}
            {language && <span>{language}</span>}
          </div>
        )}
        <div className="repository-row-stats">
          {repo.downloads != null && (
            <span
              className="repository-row-downloads"
              title={"下载 " + repo.downloads.toLocaleString("zh-CN")}
            >
              <DesignIcon name="resultDownload" />
              {formatCount(repo.downloads)}
            </span>
          )}
          {repo.likes != null && (
            <span title={"喜欢 " + repo.likes.toLocaleString("zh-CN")}>
              <DesignIcon name="resultLike" />
              {formatCount(repo.likes)}
            </span>
          )}
          {updated && updated.isValid() && (
            <time
              className="repository-row-time"
              dateTime={updated.toISOString()}
              title={updated.format("YYYY-MM-DD HH:mm")}
            >
              {updated.fromNow()}更新
            </time>
          )}
        </div>
      </div>
    </Link>
  );
}

export default function RepositoryRows({ repos, kind, discovery = false }) {
  if (!repos.length) return <p className="directory-empty">暂无资源</p>;
  return (
    <ul className="repository-rows" role="list">
      {repos.map((repo) => (
        <li key={repo.id}>
          <RepositoryRow repo={repo} kind={kind} discovery={discovery} />
        </li>
      ))}
    </ul>
  );
}

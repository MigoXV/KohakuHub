import { CardAction, CardGrid, ResourceCard } from "@eacsu/mina-ui";
import { useId } from "react";
import { Link } from "react-router-dom";
import { DesignIcon } from "@shared/DesignIcon";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import AccountAvatar from "@/components/profile/AccountAvatar";
import { formatHumanReadable } from "@/utils/safetensors";
import { formatCount, labelFor } from "@/utils/repository-labels";
import "./RepositoryRows.css";

dayjs.extend(relativeTime);

export function RepositoryRow({
  repo,
  kind,
  discovery,
  typeLabel,
  note,
  actions,
}) {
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
    (model || kind === "datasets") &&
    repo.size != null &&
    (model
      ? formatHumanReadable(repo.size) + " 参数"
      : formatCount(repo.size) + " 行");
  const date = repo.updated_at || repo.lastModified;
  const description = repo.description || repo.cardData?.description;
  const language = labelFor("language", first(metadata.language));
  const config = repo.dataset_config;
  const updated = date && dayjs(date);

  const noteId = useId();
  const stats = [];
  if (repo.downloads != null)
    stats.push({
      icon: <DesignIcon name="resultDownload" />,
      label: "下载",
      value: formatCount(repo.downloads),
      title: "下载 " + repo.downloads.toLocaleString("zh-CN"),
      className: "repository-row-downloads",
    });
  if (repo.likes != null)
    stats.push({
      icon: <DesignIcon name="resultLike" />,
      label: "喜欢",
      value: formatCount(repo.likes),
      title: "喜欢 " + repo.likes.toLocaleString("zh-CN"),
    });
  const path =
    "/" + kind + "/" + repo.id.split("/").map(encodeURIComponent).join("/");
  return (
    <ResourceCard
      role="listitem"
      className="repository-row"
      title={name.join("/") || owner}
      owner={name.length ? owner : undefined}
      leading={
        discovery && (
          <AccountAvatar namespace={repo.author || owner} loading="lazy" />
        )
      }
      renderAction={(title) => (
        <CardAction asChild>
          <Link
            to={path}
            title={repo.id}
            aria-label={repo.id + (repo.private ? "，私有" : "")}
            aria-describedby={note ? noteId : undefined}
          >
            {title}
          </Link>
        </CardAction>
      )}
      actions={actions || (repo.private && <small>私有</small>)}
      description={
        note ? (
          <span id={noteId}>{note}</span>
        ) : (
          typeof description === "string" && description
        )
      }
      meta={[
        typeLabel,
        actions && repo.private && "私有",
        task && (
          <span key="task" title={task} className="repository-row-task">
            {task}
          </span>
        ),
        format,
        size && (
          <span key="size" title={config ? config + " 配置 · " + size : size}>
            {config && config !== "default" ? config + " · " : ""}
            {size}
          </span>
        ),
        language,
      ]}
      stats={stats}
      trailing={
        updated &&
        updated.isValid() && (
          <time
            className="repository-row-time"
            dateTime={updated.toISOString()}
            title={updated.format("YYYY-MM-DD HH:mm")}
          >
            {updated.fromNow()}更新
          </time>
        )
      }
    />
  );
}

export default function RepositoryRows({ repos, kind, discovery = false }) {
  if (!repos.length) return <p className="directory-empty">暂无资源</p>;
  return (
    <CardGrid
      className="repository-rows"
      role="list"
      maxColumns={discovery ? 3 : 2}
    >
      {repos.map((repo) => (
        <RepositoryRow
          key={repo.id}
          repo={repo}
          kind={kind}
          discovery={discovery}
        />
      ))}
    </CardGrid>
  );
}

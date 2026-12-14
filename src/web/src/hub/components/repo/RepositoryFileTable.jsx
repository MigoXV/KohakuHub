import { Button } from "@eacsu/mina-ui";
import dayjs from "dayjs";
import "dayjs/locale/zh-cn";
import relativeTime from "dayjs/plugin/relativeTime";
import { RouterLink } from "@shared/router";
import { FileXetBadge } from "./XetBadge";
import "./RepositoryFileTable.css";

dayjs.extend(relativeTime);

const commitDateFormat = new Intl.DateTimeFormat("zh-CN", {
  dateStyle: "medium",
  timeStyle: "medium",
});

function CommitTime({ date }) {
  const time = new Date(typeof date === "number" ? date * 1000 : date);
  if (!date || Number.isNaN(time.getTime())) return "—";

  return (
    <time dateTime={time.toISOString()} title={commitDateFormat.format(time)}>
      {dayjs(time).locale("zh-cn").fromNow()}
    </time>
  );
}

function CommitTitle({ commit, commitHref }) {
  if (!commit?.title) return "—";

  const href = commit.id && commitHref?.(commit.id);
  return href ? (
    <RouterLink
      to={href}
      className="repository-file-truncate"
      title={commit.title}
    >
      {commit.title}
    </RouterLink>
  ) : (
    <span className="repository-file-truncate" title={commit.title}>
      {commit.title}
    </span>
  );
}

export default function RepositoryFileTable({
  files,
  search,
  onFile,
  downloadHref,
  commitHref,
  formatSize,
}) {
  return (
    <table className="repository-file-table">
      <thead>
        <tr>
          <th scope="col">名称</th>
          <th scope="col" className="repository-file-commit">
            最近提交
          </th>
          <th scope="col" className="repository-file-size">
            大小与下载
          </th>
          <th scope="col" className="repository-file-time">
            提交时间
          </th>
        </tr>
      </thead>
      <tbody>
        {files.map((file) => {
          const name = file.path.slice(file.path.lastIndexOf("/") + 1);
          const directory = file.type === "directory";
          return (
            <tr key={file.path}>
              <th scope="row">
                <Button
                  variant="ghost"
                  type="button"
                  className="repository-file-name"
                  title={file.path}
                  onClick={() => onFile(file)}
                >
                  <span
                    aria-hidden="true"
                    className={
                      directory ? "i-carbon-folder" : "i-carbon-document"
                    }
                  />
                  <span className="repository-file-truncate">{name}</span>
                </Button>
                <div className="repository-file-compact-commit">
                  <CommitTitle
                    commit={file.lastCommit}
                    commitHref={commitHref}
                  />
                  <CommitTime date={file.lastCommit?.date} />
                </div>
              </th>
              <td className="repository-file-commit">
                <CommitTitle commit={file.lastCommit} commitHref={commitHref} />
              </td>
              <td className="repository-file-size">
                {!directory && (
                  <div className="repository-file-actions">
                    <span>
                      {file.size === 0 ? "0 B" : formatSize(file.size)}
                    </span>
                    <FileXetBadge file={file} />
                    <a
                      href={downloadHref(file)}
                      download={name}
                      className="repository-file-download"
                      aria-label={`下载 ${name}`}
                      title={`下载 ${name}`}
                    >
                      <span aria-hidden="true" className="i-carbon-download" />
                    </a>
                  </div>
                )}
              </td>
              <td className="repository-file-time">
                <CommitTime date={file.lastCommit?.date} />
              </td>
            </tr>
          );
        })}
        {files.length === 0 && (
          <tr>
            <td colSpan={4}>{search ? "没有匹配的文件" : "此目录没有文件"}</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

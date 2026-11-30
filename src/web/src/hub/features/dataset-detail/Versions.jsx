import { useLayoutEffect, useRef, useState } from "react";
import { ElButton } from "@shared/ui";
import { PaperBreadcrumb } from "@shared/PaperBreadcrumb";
import RepositoryFileTable from "@/components/repo/RepositoryFileTable";
import DatasetRevisionPicker from "./RevisionPicker";

const dateFormat = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "long",
  day: "numeric",
});

function dateLabel(date) {
  const value = new Date(typeof date === "number" ? date * 1000 : date);
  return date && !Number.isNaN(value.getTime())
    ? dateFormat.format(value)
    : "未知日期";
}

function commitGroups(commits) {
  const groups = new Map();
  for (const commit of commits) {
    const label = dateLabel(commit.date);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(commit);
  }
  return groups;
}

function fileName(path) {
  return path.slice(path.lastIndexOf("/") + 1);
}

export default function DatasetVersions({
  namespace,
  name,
  branch,
  path,
  history,
  external,
  isOwner,
  state,
  files,
  filesLoading,
  filesError,
  hasMoreFiles,
  onMoreFiles,
  commits,
  commitsLoading,
  commitsError,
  hasMore,
  onBranch,
  onRefresh,
  onHistory,
  onReturn,
  onFolder,
  onFile,
  downloadHref,
  commitHref,
  onCommit,
  onMore,
  onUpload,
  onDelete,
  deleting,
  formatSize,
}) {
  const segments = path ? path.split("/") : [];
  const memory = history
    ? (state.history ??= {})
    : (state.folders.get(path) ?? {});
  if (!history) state.folders.set(path, memory);
  const [search, setSearch] = useState(() => memory.search ?? "");
  const scroll = useRef(null);

  useLayoutEffect(() => {
    if (scroll.current && (!history ? !filesLoading : !commitsLoading)) {
      scroll.current.scrollTop = memory.scroll ?? 0;
    }
  }, [history, filesLoading, commitsLoading, memory]);

  const visibleFiles = files.filter((file) =>
    fileName(file.path).toLowerCase().includes(search.trim().toLowerCase()),
  );
  const latest = commits[0];

  return (
    <section
      className="dataset-versions"
      aria-label={history ? "提交历史" : "文件与版本"}
    >
      <div className="dataset-versions-toolbar">
        <div className="dataset-versions-location">
          <DatasetRevisionPicker
            namespace={namespace}
            name={name}
            revision={branch}
            onChange={onBranch}
            onRefresh={onRefresh}
          />
          {!history && path && (
            <PaperBreadcrumb
              label="目录位置"
              items={[
                { label: "文件", onClick: () => onFolder("") },
                ...segments.map((segment, index) => ({
                  label: segment,
                  onClick: () =>
                    onFolder(segments.slice(0, index + 1).join("/")),
                })),
              ]}
            />
          )}
          {!history && !filesLoading && !filesError && (
            <span className="dataset-note">
              {hasMoreFiles ? "已加载 " : ""}
              {files.length} 项
            </span>
          )}
          {history &&
            !external &&
            !commitsError &&
            (!commitsLoading || commits.length > 0) && (
              <span className="dataset-note">
                {hasMore ? "已加载 " : ""}
                {commits.length} 条提交
              </span>
            )}
        </div>
        <div className="dataset-versions-actions">
          {history ? (
            <button
              type="button"
              className="dataset-quiet-button"
              onClick={onReturn}
            >
              返回文件
            </button>
          ) : (
            <>
              <input
                type="search"
                aria-label="搜索文件"
                placeholder="搜索文件"
                value={search}
                onChange={(event) => {
                  memory.search = event.target.value;
                  setSearch(memory.search);
                }}
              />
              {!external && (
                <button
                  type="button"
                  className="dataset-quiet-button"
                  onClick={onHistory}
                >
                  提交历史
                </button>
              )}
              {!external && isOwner && path && (
                <button
                  type="button"
                  className="dataset-quiet-button"
                  disabled={deleting}
                  onClick={onDelete}
                >
                  删除文件夹
                </button>
              )}
              {!external && isOwner && (
                <ElButton type="primary" size="small" onClick={onUpload}>
                  上传文件
                </ElButton>
              )}
            </>
          )}
        </div>
      </div>
      {history ? (
        <div className="dataset-sheet dataset-history-panel">
          <h2 className="sr-only">提交历史</h2>
          <div
            ref={scroll}
            className="dataset-history-scroll"
            tabIndex={0}
            aria-label="提交时间轴"
            onScroll={(event) => {
              memory.scroll = event.currentTarget.scrollTop;
            }}
          >
            {external ? (
              <p className="dataset-note">
                外部仓库的提交历史可在来源站点查看。
              </p>
            ) : (
              <>
                {commitsError && <p role="alert">{commitsError}</p>}
                {commits.length > 0 && (
                  <div className="dataset-commit-timeline">
                    {[...commitGroups(commits)].map(([date, entries]) => (
                      <section className="dataset-commit-group" key={date}>
                        <h3>{date}</h3>
                        <ol>
                          {entries.map((commit) => (
                            <li key={commit.id}>
                              <div className="dataset-commit-summary">
                                <button
                                  type="button"
                                  className="dataset-name-button"
                                  onClick={() => onCommit(commit.id)}
                                >
                                  {commit.title}
                                </button>
                                <span>{commit.author}</span>
                              </div>
                              <code title={commit.id}>
                                {commit.id.slice(0, 8)}
                              </code>
                            </li>
                          ))}
                        </ol>
                      </section>
                    ))}
                  </div>
                )}
                {commitsLoading && <p role="status">正在读取提交…</p>}
                {!commitsLoading && !commitsError && commits.length === 0 && (
                  <p className="dataset-note">暂无提交</p>
                )}
                {hasMore && (
                  <button
                    type="button"
                    className="dataset-quiet-button"
                    disabled={commitsLoading}
                    onClick={onMore}
                  >
                    加载更多
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="dataset-sheet dataset-file-panel dataset-version-panel">
          {latest && !external && (
            <div className="dataset-latest-commit">
              <span>最近提交</span>
              <button
                type="button"
                className="dataset-name-button"
                onClick={() => onCommit(latest.id)}
              >
                {latest.title}
              </button>
              <code>{latest.id.slice(0, 8)}</code>
              <time>{dateLabel(latest.date)}</time>
            </div>
          )}
          <div
            ref={scroll}
            className="dataset-sheet-scroll"
            tabIndex={0}
            aria-label="仓库文件"
            onScroll={(event) => {
              memory.scroll = event.currentTarget.scrollTop;
            }}
          >
            {filesError && <p role="alert">{filesError}</p>}
            {filesLoading && files.length === 0 ? (
              <p role="status">正在读取文件…</p>
            ) : files.length > 0 || !filesError ? (
              <RepositoryFileTable
                files={visibleFiles}
                search={search}
                onFile={onFile}
                downloadHref={downloadHref}
                commitHref={commitHref}
                formatSize={formatSize}
              />
            ) : null}
            {hasMoreFiles && (
              <button
                type="button"
                className="dataset-quiet-button dataset-more-files"
                disabled={filesLoading}
                onClick={onMoreFiles}
              >
                {filesLoading ? "正在读取文件…" : "加载更多文件"}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

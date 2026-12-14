import { Button, Loading, SearchInput } from "@eacsu/mina-ui";

import { useLayoutEffect, useRef, useState } from "react";
import { showMessage } from "@shared/ui";
import { copyToClipboard } from "@/utils/clipboard";
import { PaperBreadcrumb } from "@shared/PaperBreadcrumb";
import RepositoryFileTable from "@/components/repo/RepositoryFileTable";
import DatasetRevisionPicker from "@/features/dataset-detail/RevisionPicker";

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

function fileName(path) {
  return path.slice(path.lastIndexOf("/") + 1);
}

export default function RepositoryVersions({
  type,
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
  folderHref,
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
          {history && <h2>提交记录</h2>}
          <DatasetRevisionPicker
            repoType={type}
            namespace={namespace}
            name={name}
            revision={branch}
            onChange={onBranch}
            onRefresh={onRefresh}
          />
          {!history && !path && <strong>{name}</strong>}
          {!history && path && (
            <PaperBreadcrumb
              label="仓库文件路径"
              items={[
                { label: "根目录", to: folderHref("") },
                ...segments.map((segment, index) => ({
                  label: segment,
                  to: folderHref(segments.slice(0, index + 1).join("/")),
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
            <Button
              variant="ghost"
              type="button"
              className="dataset-quiet-button"
              onClick={onReturn}
            >
              返回文件
            </Button>
          ) : (
            <>
              <SearchInput
                aria-label="搜索文件"
                placeholder="搜索文件"
                value={search}
                onChange={(event) => {
                  memory.search = event.target.value;
                  setSearch(memory.search);
                }}
              />
              {!external && (
                <Button
                  variant="ghost"
                  type="button"
                  className="dataset-quiet-button"
                  onClick={onHistory}
                >
                  提交历史
                </Button>
              )}
              {!external && isOwner && path && (
                <Button
                  variant="ghost"
                  type="button"
                  className="dataset-quiet-button"
                  disabled={deleting}
                  onClick={onDelete}
                >
                  删除文件夹
                </Button>
              )}
              {!external && isOwner && (
                <Button variant="primary" onClick={onUpload}>
                  <span className="i-carbon-upload" aria-hidden="true" />
                  上传文件
                </Button>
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
                    <div className="repository-history-head">
                      <span>提交说明</span>
                      <span>作者</span>
                      <span>提交编号</span>
                      <span>提交时间</span>
                    </div>
                    <ol>
                      {commits.map((commit) => (
                        <li key={commit.id}>
                          <Button
                            variant="ghost"
                            type="button"
                            className="dataset-name-button"
                            onClick={() => onCommit(commit.id)}
                          >
                            <span
                              className="i-carbon-commit"
                              aria-hidden="true"
                            />
                            {commit.title ||
                              commit.message ||
                              commit.id.slice(0, 8)}
                          </Button>
                          <span>{commit.author}</span>
                          <Button
                            variant="ghost"
                            type="button"
                            className="dataset-name-button"
                            title={commit.id}
                            aria-label={`复制提交编号 ${commit.id.slice(0, 8)}`}
                            onClick={async () => {
                              if (await copyToClipboard(commit.id))
                                showMessage.success("提交编号已复制");
                              else showMessage.error("复制失败");
                            }}
                          >
                            <code>{commit.id.slice(0, 8)}</code>
                            <span
                              className="i-carbon-copy"
                              aria-hidden="true"
                            />
                          </Button>
                          <time>{dateLabel(commit.date)}</time>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
                {commitsLoading && <Loading label="正在读取提交…" />}
                {!commitsLoading && !commitsError && commits.length === 0 && (
                  <p className="dataset-note">暂无提交</p>
                )}
                {hasMore && (
                  <Button
                    variant="ghost"
                    type="button"
                    className="dataset-quiet-button"
                    disabled={commitsLoading}
                    onClick={onMore}
                  >
                    加载更多
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="dataset-sheet dataset-file-panel dataset-version-panel">
          {latest && !external && (
            <div className="dataset-latest-commit">
              <span className="i-carbon-commit" aria-hidden="true" />
              <span>{latest.author || "最近提交"}</span>
              <Button
                variant="ghost"
                type="button"
                className="dataset-name-button"
                onClick={() => onCommit(latest.id)}
              >
                {latest.title}
              </Button>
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
              <Loading label="正在读取文件…" />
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
              <Button
                variant="ghost"
                type="button"
                className="dataset-quiet-button dataset-more-files"
                disabled={filesLoading}
                onClick={onMoreFiles}
              >
                {filesLoading ? "正在读取文件…" : "加载更多文件"}
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

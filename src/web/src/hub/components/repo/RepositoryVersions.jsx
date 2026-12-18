import { Link, useNavigate } from "react-router-dom";
import {
  Button,
  Dropdown,
  IconButton,
  ListRow,
  Toolbar,
  FileBrowser,
} from "@eacsu/mina-ui";

import { VersionGraph, VersionHistory } from "@eacsu/mina-charts/versions";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { showMessage } from "@shared/ui";
import { copyToClipboard } from "@/utils/clipboard";
import DatasetRevisionPicker from "@/features/dataset-detail/RevisionPicker";
import dayjs from "dayjs";
import "dayjs/locale/zh-cn";
import relativeTime from "dayjs/plugin/relativeTime";
import { RouterLink } from "@shared/router";
import { FileXetBadge } from "./XetBadge";
import { resolveRepoTreeEntryPath } from "@/utils/repo-paths";

dayjs.extend(relativeTime);

const commitDateFormat = new Intl.DateTimeFormat("zh-CN", {
  dateStyle: "medium",
  timeStyle: "medium",
});

export function CommitTime({ date }) {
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

function commitTitle(commit) {
  return commit.title || commit.message || commit.id.slice(0, 8);
}

const commitColumns = [
  { id: "title", label: "提交说明", width: 322, value: (v) => v.title },
  { id: "author", label: "提交者", width: 124, value: (v) => v.author || "—" },
  {
    id: "date",
    label: "提交时间",
    width: 100,
    value: (v) => v.data.date ?? "—",
    render: (v) => <CommitTime date={v.data.date} />,
  },
];

function CopyCommit({ id }) {
  const shortId = id.slice(0, 8);
  return (
    <Button
      variant="ghost"
      title={id}
      aria-label={"复制提交编号 " + shortId}
      onClick={async () => {
        if (await copyToClipboard(id)) showMessage.success("提交编号已复制");
        else showMessage.error("复制失败");
      }}
    >
      <code>{shortId}</code>
      <span className="i-carbon-copy" aria-hidden="true" />
    </Button>
  );
}

function CommitRow({ version, href }) {
  return (
    <ListRow className="repository-commit">
      <Link
        className="repository-file-truncate"
        to={href}
        title={version.title}
      >
        {version.title}
      </Link>
      <span className="repository-file-truncate" title={version.author}>
        {version.author || "—"}
      </span>
      <CommitTime date={version.data.date} />
      <CopyCommit id={version.id} />
    </ListRow>
  );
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
  folderHref,
  onFile,
  downloadHref,
  commitHref,
  onMore,
  onUpload,
  onDelete,
  deleting,
  formatSize,
}) {
  const navigate = useNavigate();
  const memory = history
    ? (state.history ??= {})
    : (state.folders.get(path) ?? {});
  if (!history) state.folders.set(path, memory);
  const [search, setSearch] = useState(() => memory.search ?? "");
  const media = useMemo(() => matchMedia("(min-width: 900px)"), []);
  const [desktop, setDesktop] = useState(media.matches);
  useLayoutEffect(() => {
    const update = () => setDesktop(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [media]);
  const versions = useMemo(
    () =>
      commits.map((commit) => ({
        id: commit.id,
        parentIds: commit.parents,
        title: commitTitle(commit),
        author: commit.author,
        data: commit,
      })),
    [commits],
  );
  const scroll = useRef(null);
  const browser = useRef(null);
  const visibleFiles = files.filter((file) =>
    fileName(file.path).toLowerCase().includes(search.trim().toLowerCase()),
  );
  const hasRows = visibleFiles.length > 0;

  const loading = history
    ? commitsLoading && !commits.length
    : filesLoading && !files.length;
  useLayoutEffect(() => {
    const list = history
      ? scroll.current
      : browser.current?.querySelector(".mi-file-table-container");
    if (!list || loading) return;
    const restore = () => {
      if (desktop) list.scrollTop = memory.scroll ?? 0;
      else window.scrollTo(0, memory.pageScroll ?? 0);
    };
    const remember = () => {
      if (desktop) memory.scroll = list.scrollTop;
      else memory.pageScroll = window.scrollY;
    };
    restore();
    list.addEventListener("scroll", remember);
    window.addEventListener("scroll", remember);
    return () => {
      list.removeEventListener("scroll", remember);
      window.removeEventListener("scroll", remember);
    };
  }, [loading, memory, history, hasRows, desktop]);

  const latest = commits[0];
  const picker = (
    <DatasetRevisionPicker
      compact
      repoType={type}
      namespace={namespace}
      name={name}
      revision={branch}
      onChange={onBranch}
      onRefresh={onRefresh}
    />
  );
  if (history) {
    const History = desktop ? VersionGraph : VersionHistory;
    return (
      <section
        className="dataset-versions repository-history"
        aria-label="提交历史"
      >
        {external ? (
          <div>
            <Toolbar label="提交记录工具栏">{picker}</Toolbar>
            <p className="dataset-note">外部仓库的提交历史可在来源站点查看。</p>
          </div>
        ) : (
          <History
            versions={versions}
            columns={commitColumns}
            height={desktop ? "100%" : "auto"}
            toolbarStart={picker}
            viewportRef={scroll}
            currentId={latest?.id}
            loading={commitsLoading}
            error={commitsError}
            onRetry={commits.length && hasMore ? onMore : onRefresh}
            onLoadMore={hasMore ? onMore : undefined}
            actionWidth={132}
            actionLabel="提交编号"
            renderTitle={(v) => (
              <CommitTitle commit={v} commitHref={commitHref} />
            )}
            renderActions={(v) => <CopyCommit id={v.id} />}
            renderHistoryRow={(v) => (
              <CommitRow version={v} href={commitHref(v.id)} />
            )}
          />
        )}
      </section>
    );
  }
  const entries = visibleFiles.map((file) => ({
    ...file,
    path: resolveRepoTreeEntryPath(path, file.path),
    commit: <CommitTitle commit={file.lastCommit} commitHref={commitHref} />,
    updatedAt: <CommitTime date={file.lastCommit?.date} />,
    downloadHref: file.type === "file" ? downloadHref(file) : undefined,
  }));
  return (
    <FileBrowser
      ref={browser}
      className="dataset-versions repository-browser"
      aria-label="文件与版本"
      path={path}
      branch={picker}
      onPathChange={(next) => navigate(folderHref(next))}
      entries={entries}
      onOpenFile={onFile}
      formatSize={(n) => (n === 0 ? "0 B" : formatSize(n))}
      renderActions={(file) => <FileXetBadge file={file} />}
      query={search}
      onQueryChange={(value) => {
        const table = browser.current?.querySelector(
          ".mi-file-table-container",
        );
        if (table) table.scrollTop = 0;
        memory.scroll = 0;
        memory.search = value;
        setSearch(value);
      }}
      toolbar={
        <>
          {!external && isOwner && (
            <Button variant="primary" onClick={onUpload}>
              <span className="i-carbon-upload" aria-hidden="true" />
              上传文件
            </Button>
          )}
          {!external && isOwner && path && (
            <Dropdown
              label="文件夹操作"
              trigger={
                <IconButton
                  label="更多文件操作"
                  variant="ghost"
                  disabled={deleting}
                >
                  <span
                    className="i-carbon-overflow-menu-horizontal"
                    aria-hidden="true"
                  />
                </IconButton>
              }
              items={[
                {
                  id: "delete",
                  label: "删除文件夹",
                  disabled: deleting,
                  onSelect: onDelete,
                },
              ]}
            />
          )}
        </>
      }
      summary={
        latest && !external ? (
          <div className="dataset-latest-commit">
            <span className="i-carbon-commit" aria-hidden="true" />
            <span className="repository-file-truncate" title={latest.author}>
              {latest.author || "最近提交"}
            </span>
            <Link
              className="repository-file-truncate"
              to={commitHref(latest.id)}
              title={commitTitle(latest)}
            >
              {commitTitle(latest)}
            </Link>
            <code>{latest.id.slice(0, 8)}</code>
            <CommitTime date={latest.date} />
          </div>
        ) : null
      }
      loading={filesLoading}
      error={filesError}
      onRetry={files.length && hasMoreFiles ? onMoreFiles : onRefresh}
      onLoadMore={hasMoreFiles ? onMoreFiles : undefined}
    />
  );
}

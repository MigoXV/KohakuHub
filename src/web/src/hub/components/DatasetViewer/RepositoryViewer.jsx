import { useEffect, useRef, useState } from "react";
import { PaperBreadcrumb } from "@shared/PaperBreadcrumb";
import { ElButton } from "@shared/ui";
import hubApi from "@/utils/api";
import { DatasetAudioControls } from "./DatasetAudioControls";
import "./RepositoryViewer.css";

const PAGE_SIZE = 50;
const DEFAULT_QUERY = "SELECT * FROM dataset LIMIT 20";

async function request(url, signal, body) {
  const response = await hubApi.request({
    url,
    signal,
    method: body ? "POST" : "GET",
    data: body,
    validateStatus: () => true,
  });
  if (response.status >= 200 && response.status < 300) return response.data;
  const error = response.data || {};
  if (response.status === 404 && error.error === "Endpoint not found") {
    throw new Error("此实例未启用数据集查看器。");
  }
  throw Object.assign(
    new Error(
      typeof error.error === "string" && error.error
        ? error.error
        : `读取失败（HTTP ${response.status}）`,
    ),
    { status: response.status },
  );
}

function formatSize(size) {
  if (size == null) return "";
  if (size < 1024) return `${size} B`;
  if (size < 1024 ** 2) return `${(size / 1024).toFixed(1)} KiB`;
  return `${(size / 1024 ** 2).toFixed(1)} MiB`;
}

function cellText(value) {
  if (value?.type === "audio") return value.path || "内嵌音频";
  if (embeddedImage(value)) return "内嵌图片";
  return value == null ? "—" : String(value);
}

function audioLink(value, inRepository) {
  if (value?.type === "audio" && value.deferred)
    return inRepository ? { directUrl: "" } : null;
  if (value?.type === "audio" && value.embedded)
    return inRepository ? { directUrl: "" } : null;
  const path = value?.type === "audio" ? value.path : value;
  if (typeof path !== "string") return null;
  const file = /\.(?:wav|flac|mp3|ogg|opus|m4a|aac|weba)$/i;
  if (!file.test(path.split(/[?#]/, 1)[0])) return null;
  try {
    const url = new URL(path);
    return ["https:", "http:"].includes(url.protocol) && file.test(url.pathname)
      ? { directUrl: url.href }
      : null;
  } catch {
    return inRepository &&
      !path.startsWith("//") &&
      !path.includes("\\") &&
      file.test(path)
      ? { directUrl: "" }
      : null;
  }
}

function mediaType(value) {
  if (typeof value !== "string") return null;
  if (embeddedImage(value)) return "image";
  try {
    const url = new URL(value);
    if (!["https:", "http:"].includes(url.protocol)) return null;
    if (/\.(?:png|jpe?g|gif|webp|bmp|svg|ico)$/i.test(url.pathname))
      return "image";
    if (/\.(?:mp4|webm|ogg|mov)$/i.test(url.pathname)) return "video";
  } catch {
    return null;
  }
  return null;
}

function embeddedImage(value) {
  return (
    typeof value === "string" &&
    /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(value)
  );
}

function AudioPreview({
  directUrl,
  api,
  task,
  rowIndex,
  column,
  label,
  focusPlayer,
}) {
  const [source, setSource] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer;
    const locator = {
      revision: task.revision,
      path: task.path,
      row: task.offset + rowIndex,
      column,
      member: task.member,
    };
    const deadline = Date.now() + 120_000;

    async function prepare() {
      try {
        const result = await request(`${api}/audio/prepare`, signal, locator);
        if (signal.aborted) return;
        if (result.status === "ready" && result.src) {
          setSource(result.src);
        } else if (result.status === "preparing" && Date.now() < deadline) {
          timer = setTimeout(prepare, (result.retry_after || 2) * 1000);
        } else {
          setError("音频准备超时，请重试。");
        }
      } catch (error) {
        if (!signal.aborted) setError(error.message);
      }
    }

    if (directUrl) setSource(directUrl);
    else prepare();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [api, attempt, column, directUrl, rowIndex, task]);

  if (error)
    return (
      <>
        <p role="alert">{error}</p>
        <ElButton
          size="small"
          onClick={() => {
            setSource("");
            setError("");
            setAttempt((n) => n + 1);
          }}
        >
          重试音频
        </ElButton>
      </>
    );
  if (!source) return <p role="status">正在准备音频…</p>;
  return (
    <DatasetAudioControls
      source={source}
      label={label}
      focusPlayer={focusPlayer}
      onError={() =>
        setError("无法播放音频，请检查文件是否可访问或格式是否受浏览器支持。")
      }
    />
  );
}

function RowDialog({
  api,
  task,
  columns,
  row,
  number,
  rowIndex,
  onPlayAudio,
  onClose,
}) {
  const dialog = useRef(null);
  const [previewColumn, setPreviewColumn] = useState(null);
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="dataset-row-title"
      onClose={onClose}
      className="data-row-dialog"
    >
      <header>
        <h3 id="dataset-row-title">第 {number} 行</h3>
        <form method="dialog">
          <ElButton nativeType="submit" size="small" text>
            关闭
          </ElButton>
        </form>
      </header>
      <dl>
        {columns.map((column, index) => {
          const value = row[index];
          const audio = audioLink(value, !task.query);
          const media = audio ? "audio" : mediaType(value);
          return (
            <div key={column}>
              <dt>{column}</dt>
              <dd>
                {cellText(value)}
                {media && previewColumn !== index && (
                  <ElButton
                    size="small"
                    onClick={() => {
                      if (audio) onPlayAudio();
                      setPreviewColumn(index);
                    }}
                  >
                    {media === "audio" && "播放音频"}
                    {media === "image" && "查看图片"}
                    {media === "video" && "查看视频"}
                  </ElButton>
                )}
                {previewColumn === index && audio && (
                  <AudioPreview
                    directUrl={audio.directUrl}
                    api={api}
                    task={task}
                    rowIndex={rowIndex}
                    column={index}
                    label={column}
                  />
                )}
                {previewColumn === index && media === "image" && (
                  <img src={value} alt={column} referrerPolicy="no-referrer" />
                )}
                {previewColumn === index && media === "video" && (
                  <video
                    src={value}
                    controls
                    preload="none"
                    aria-label={column}
                  />
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </dialog>
  );
}

function DatasetSourcePicker({ subsets, selection, total, onSelect }) {
  const { subset, split } = selection;
  const showSplit = split.name || subset.splits.length > 1;
  if (subsets.length < 2 && !showSplit) return null;
  return (
    <div className="dataset-source-pickers">
      {subsets.length > 1 && (
        <label className="dataset-source-picker">
          <span>子集（{subsets.length}）</span>
          <select
            aria-label="子集"
            value={subset.name}
            onChange={(event) => {
              const next = subsets.find(
                ({ name }) => name === event.target.value,
              );
              if (next)
                onSelect(
                  next,
                  next.splits.find(({ name }) => name === split.name) ??
                    next.splits[0],
                );
            }}
          >
            {subsets.map(({ name }) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      {showSplit && (
        <div className="dataset-source-picker">
          <span>
            数据划分{subset.splits.length > 1 && `（${subset.splits.length}）`}
          </span>
          {subset.splits.length > 1 ? (
            <select
              aria-label="数据划分"
              value={split.name ?? ""}
              onChange={(event) => {
                const next = subset.splits.find(
                  ({ name }) => (name ?? "") === event.target.value,
                );
                if (next) onSelect(subset, next);
              }}
            >
              {subset.splits.map(({ name }) => (
                <option key={name ?? ""} value={name ?? ""}>
                  {name || "全部数据"}
                </option>
              ))}
            </select>
          ) : (
            <strong>{split.name}</strong>
          )}
          {total != null && <small>{total.toLocaleString("zh-CN")} 行</small>}
        </div>
      )}
    </div>
  );
}

export default function RepositoryViewer({
  namespace,
  name,
  branch = "main",
  compact = false,
  onOpen,
}) {
  const root = [namespace, name].map(encodeURIComponent).join("/");
  const api = `/api/dataset-viewer/${root}`;
  const pageSize = compact ? 10 : PAGE_SIZE;
  const [revision, setRevision] = useState(branch);
  const [refs, setRefs] = useState([]);
  const [files, setFiles] = useState([]);
  const [next, setNext] = useState(null);
  const [snapshot, setSnapshot] = useState("");
  const [folder, setFolder] = useState("");
  const [listing, setListing] = useState({
    folder: "",
    cursor: "",
    commit: "",
    autoPreview: true,
  });
  const [fileBusy, setFileBusy] = useState(true);
  const [fileError, setFileError] = useState("");
  const [filter, setFilter] = useState("");
  const [file, setFile] = useState(null);
  const [previewFiles, setPreviewFiles] = useState([]);
  const [subsets, setSubsets] = useState([]);
  const [selection, setSelection] = useState(null);
  const [member, setMember] = useState(null);
  const [mode, setMode] = useState("rows");
  const [sql, setSql] = useState(DEFAULT_QUERY);
  const [task, setTask] = useState(null);
  const [previousPages, setPreviousPages] = useState([]);
  const [result, setResult] = useState(null);
  const [rowError, setRowError] = useState("");
  const [detail, setDetail] = useState(null);
  const [activeAudio, setActiveAudio] = useState(null);

  useEffect(() => {
    if (compact) return;
    const controller = new AbortController();
    request(`/api/datasets/${root}/refs`, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted)
          setRefs([
            ...(data.branches ?? []).map((ref) => ref.name),
            ...(data.tags ?? []).map((ref) => ref.name),
          ]);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [compact, root]);

  useEffect(() => {
    const controller = new AbortController();
    setFileBusy(true);
    setFileError("");
    request(
      `${api}/files?${new URLSearchParams({
        revision: listing.commit || revision,
        folder: listing.folder,
        cursor: listing.cursor,
        ...(listing.autoPreview ? { auto_preview: "true" } : {}),
      })}`,
      controller.signal,
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        const suggested = listing.autoPreview ? data.suggested_file : null;
        if (compact) {
          const available = data.preview_subsets ?? [];
          const subset = available[0];
          setPreviewFiles(data.preview_files ?? []);
          setSubsets(available);
          setSelection(subset ? { subset, split: subset.splits[0] } : null);
        }
        setFiles((previous) => {
          if (listing.cursor) return [...previous, ...data.files];
          return suggested &&
            !data.files.some((entry) => entry.path === suggested.path)
            ? [suggested, ...data.files]
            : data.files;
        });
        setSnapshot(data.commit);
        setFolder(data.folder ?? listing.folder);
        setNext(data.next_cursor);
        if (suggested) {
          setFile(suggested);
          setPreviousPages([]);
          setTask({
            path: suggested.path,
            revision: data.commit || revision,
            offset: 0,
            limit: pageSize,
          });
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) setFileError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setFileBusy(false);
      });
    return () => controller.abort();
  }, [api, revision, listing, pageSize, compact]);

  useEffect(() => {
    if (!task) return;
    const controller = new AbortController();
    request(`${api}/rows`, controller.signal, task)
      .then((data) => {
        if (!controller.signal.aborted) setResult(data);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (
          error.status === 413 &&
          !task.query &&
          task.limit > 1 &&
          /\.parquet$/i.test(task.path)
        ) {
          setTask({ ...task, limit: Math.floor(task.limit / 2) });
        } else {
          setRowError(error.message);
        }
      });
    return () => controller.abort();
  }, [api, task]);

  function clearSelection() {
    setFile(null);
    setMember(null);
    setTask(null);
    setPreviousPages([]);
    setResult(null);
    setRowError("");
    setMode("rows");
    setDetail(null);
    setSql(DEFAULT_QUERY);
  }

  function browse(folder, nextRevision = revision, reload = false) {
    setRevision(nextRevision);
    setFiles([]);
    setFolder(folder);
    setNext(null);
    setFilter("");
    setListing({
      folder,
      cursor: "",
      commit: reload || nextRevision !== revision ? "" : snapshot,
      autoPreview: !folder && reload,
    });
    clearSelection();
  }

  function showPage(nextTask) {
    setResult(null);
    setRowError("");
    setDetail(null);
    setTask(nextTask);
  }

  function load(path, offset = 0, selectedMember = null, query = null) {
    setPreviousPages([]);
    showPage({
      path,
      revision: snapshot || revision,
      member: selectedMember,
      offset,
      limit: pageSize,
      query,
    });
  }

  function select(entry) {
    if (entry.directory) {
      browse(entry.path);
      return;
    }
    if (entry.path === file?.path) return;
    setFile(entry);
    setMode("rows");
    setSql(DEFAULT_QUERY);
    setMember(null);
    load(entry.path);
  }

  function selectSubset(subset, split) {
    const entry = previewFiles.find(({ path }) => path === split.files[0]);
    if (!entry) return;
    setSelection({ subset, split });
    setFile(entry);
    setMode("rows");
    setSql(DEFAULT_QUERY);
    setMember(null);
    load(entry.path);
  }

  function selectMode(nextMode) {
    if (mode === nextMode) return;
    setMode(nextMode);
    setTask(null);
    setResult(null);
    setRowError("");
    setDetail(null);
    if (nextMode === "rows") load(file.path, 0, member);
  }

  const pageOffset = task?.displayOffset ?? task?.offset ?? 0;
  const querying = mode === "sql";
  const shards = selection?.split.files ?? [];
  const shardIndex = shards.indexOf(file?.path);
  const nextShard = shardIndex < 0 ? null : shards[shardIndex + 1];
  const totalRows =
    shards.length > 1
      ? result && !result.has_more && !nextShard
        ? pageOffset + result.rows.length
        : null
      : result?.total_rows;

  function nextPage() {
    const sameFile = result.has_more;
    const path = sameFile ? task.path : nextShard;
    if (!path) return;
    if (!sameFile) setFile(previewFiles.find((entry) => entry.path === path));
    setPreviousPages([...previousPages, task]);
    showPage({
      ...task,
      path,
      offset: sameFile ? task.offset + result.rows.length : 0,
      displayOffset: pageOffset + result.rows.length,
      limit: sameFile ? task.limit : pageSize,
    });
  }

  function previousPage() {
    const previous = previousPages.at(-1);
    if (!previous) return;
    if (previous.path !== task.path) {
      setFile(previewFiles.find(({ path }) => path === previous.path));
    }
    setPreviousPages(previousPages.slice(0, -1));
    showPage(previous);
  }

  const fileList = files.filter(({ path }) =>
    path.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  const folderSegments = folder ? folder.split("/") : [];
  const source = member || file?.path || "";
  const busy = task != null && result == null && !rowError;

  return (
    <section
      className={`dataset-workbench${compact ? " dataset-workbench-compact" : ""}`}
      aria-label="数据集查看器"
    >
      <header className="dataset-workbench-bar">
        <h2>数据集查看器</h2>
        {compact ? (
          <ElButton text size="small" onClick={onOpen}>
            完整查看器
          </ElButton>
        ) : (
          <>
            <label>
              版本
              <select
                value={revision}
                onChange={(event) => browse("", event.target.value, true)}
              >
                {[...new Set([revision, "main", ...refs])].map((ref) => (
                  <option key={ref}>{ref}</option>
                ))}
              </select>
            </label>
            {snapshot && <code title={snapshot}>{snapshot.slice(0, 8)}</code>}
            <ElButton
              text
              size="small"
              onClick={() => browse("", revision, true)}
            >
              刷新版本
            </ElButton>
          </>
        )}
      </header>
      {compact && selection && (
        <DatasetSourcePicker
          subsets={subsets}
          selection={selection}
          total={querying || member ? null : totalRows}
          onSelect={selectSubset}
        />
      )}
      <div className="dataset-workbench-body">
        {!compact && (
          <aside className="dataset-files" aria-label="数据文件">
            <div className="dataset-file-controls">
              <PaperBreadcrumb
                label="数据文件路径"
                items={[
                  { label: "仓库文件", onClick: () => browse("") },
                  ...folderSegments.map((segment, index) => ({
                    label: segment,
                    onClick: () =>
                      browse(folderSegments.slice(0, index + 1).join("/")),
                  })),
                ]}
              />
              <input
                aria-label="筛选当前目录"
                placeholder="筛选当前目录"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              />
            </div>
            <div className="dataset-file-list">
              {fileList.map((entry) => (
                <button
                  type="button"
                  key={entry.path}
                  aria-pressed={!entry.directory && file?.path === entry.path}
                  onClick={() => select(entry)}
                >
                  <span
                    className={
                      entry.directory ? "i-carbon-folder" : "i-carbon-document"
                    }
                    aria-hidden="true"
                  />
                  <span title={entry.path}>{entry.path.split("/").at(-1)}</span>
                  <small>
                    {entry.directory ? "目录" : entry.format.toUpperCase()}
                  </small>
                </button>
              ))}
              {fileBusy && <p role="status">正在读取文件列表…</p>}
              {fileError && <p role="alert">{fileError}</p>}
              {!fileBusy && !fileError && !fileList.length && (
                <p>{filter ? "没有匹配的文件" : "当前页没有可预览文件"}</p>
              )}
              {next && (
                <ElButton
                  text
                  size="small"
                  disabled={fileBusy}
                  onClick={() =>
                    setListing({
                      folder,
                      cursor: next,
                      commit: snapshot,
                    })
                  }
                >
                  更多文件
                </ElButton>
              )}
            </div>
          </aside>
        )}
        <div className="dataset-data">
          {file ? (
            <>
              <header className="dataset-data-bar">
                <div className="dataset-file-heading">
                  {(!compact || member) && <h3 title={source}>{source}</h3>}
                  <span>
                    {(result?.format || file.format).toUpperCase()}
                    {!member &&
                      shards.length < 2 &&
                      file.size != null &&
                      ` · ${formatSize(file.size)}`}
                  </span>
                </div>
                {member && (
                  <ElButton
                    size="small"
                    onClick={() => {
                      setMember(null);
                      load(file.path);
                    }}
                  >
                    返回归档
                  </ElButton>
                )}
                {file.format !== "tar" && shards.length < 2 && (
                  <div
                    className="dataset-view-modes"
                    role="group"
                    aria-label="查看方式"
                  >
                    <button
                      type="button"
                      aria-pressed={!querying}
                      onClick={() => selectMode("rows")}
                    >
                      数据行
                    </button>
                    <button
                      type="button"
                      aria-pressed={querying}
                      onClick={() => selectMode("sql")}
                    >
                      SQL
                    </button>
                  </div>
                )}
              </header>
              {querying && (
                <form
                  className="dataset-sql"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (sql.trim() && !busy)
                      load(file.path, 0, null, sql.trim());
                  }}
                >
                  <textarea
                    aria-label="SQL 查询"
                    value={sql}
                    maxLength={4096}
                    onChange={(event) => setSql(event.target.value)}
                  />
                  <div>
                    <span>
                      对文件前 2,000 行运行只读查询，表名 <code>dataset</code>
                    </span>
                    <ElButton
                      size="small"
                      type="primary"
                      nativeType="submit"
                      disabled={busy || !sql.trim()}
                    >
                      运行查询
                    </ElButton>
                  </div>
                </form>
              )}
              <div
                className="dataset-table-scroll"
                tabIndex={0}
                aria-label={member ? "归档条目数据" : "数据预览"}
              >
                {busy && (
                  <p role="status">正在{querying ? "执行查询" : "读取数据"}…</p>
                )}
                {rowError && (
                  <div className="dataset-message" role="alert">
                    <p>{rowError}</p>
                    <ElButton
                      size="small"
                      onClick={() => showPage({ ...task })}
                    >
                      重试
                    </ElButton>
                  </div>
                )}
                {result && result.rows.length > 0 && (
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">#</th>
                        {result.columns.map((column) => (
                          <th scope="col" key={column}>
                            {column}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {result.rows.map((row, index) => (
                        <tr key={index}>
                          <th scope="row">
                            <button
                              type="button"
                              title="查看行详情"
                              aria-label={`查看第 ${pageOffset + index + 1} 行详情`}
                              onClick={() =>
                                setDetail({
                                  row,
                                  number: pageOffset + index + 1,
                                })
                              }
                            >
                              {pageOffset + index + 1}
                            </button>
                          </th>
                          {row.map((value, col) => {
                            const audio = audioLink(value, !querying);
                            const label = `第 ${pageOffset + index + 1} 行，${result.columns[col]}`;
                            const active =
                              activeAudio?.task === task &&
                              activeAudio.row === index &&
                              activeAudio.column === col;
                            return (
                              <td key={col} title={cellText(value)}>
                                {result.format === "tar" &&
                                col === 0 &&
                                row[2] &&
                                row[2] !== "tar" &&
                                row[1] <= 8 * 1024 ** 2 &&
                                !String(value).endsWith("…") ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setMember(value);
                                      load(file.path, 0, value);
                                    }}
                                  >
                                    {value}
                                  </button>
                                ) : audio ? (
                                  <div className="dataset-cell-audio">
                                    {active ? (
                                      <AudioPreview
                                        directUrl={audio.directUrl}
                                        api={api}
                                        task={task}
                                        rowIndex={index}
                                        column={col}
                                        label={label}
                                        focusPlayer={activeAudio.focusPlayer}
                                      />
                                    ) : (
                                      <button
                                        type="button"
                                        className="dataset-play-audio"
                                        aria-label={`播放音频，${label}`}
                                        onClick={(event) =>
                                          setActiveAudio({
                                            task,
                                            row: index,
                                            column: col,
                                            focusPlayer: event.detail === 0,
                                          })
                                        }
                                      >
                                        <span
                                          className="i-carbon-play"
                                          aria-hidden="true"
                                        />
                                        播放音频
                                      </button>
                                    )}
                                  </div>
                                ) : embeddedImage(value) ? (
                                  <img
                                    className="dataset-cell-image"
                                    src={value}
                                    alt={label}
                                    loading="lazy"
                                  />
                                ) : (
                                  cellText(value)
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {result && !result.rows.length && (
                  <p role="status">
                    {querying ? "查询没有匹配的结果" : "当前页没有数据"}
                  </p>
                )}
                {querying && !result && !busy && !rowError && (
                  <p>运行查询后在这里查看结果。</p>
                )}
              </div>
              {result && (
                <footer className="dataset-pager" aria-label="数据分页">
                  <span role="status">
                    {result.rows.length
                      ? `${pageOffset + 1}–${pageOffset + result.rows.length} 行`
                      : "0 行"}
                    {totalRows != null && ` / 共 ${totalRows} 行`}
                    {result.column_count > result.columns.length &&
                      ` · 显示前 ${result.columns.length} 列`}
                    {querying && ` · 查询样本 ${result.sample_rows} 行`}
                    {querying &&
                      result.has_more &&
                      ` · 显示前 ${pageSize} 条结果`}
                  </span>
                  {!querying && (
                    <div>
                      <ElButton
                        text
                        size="small"
                        disabled={previousPages.length === 0}
                        onClick={previousPage}
                      >
                        上一页
                      </ElButton>
                      <ElButton
                        text
                        size="small"
                        disabled={!result.has_more && !nextShard}
                        onClick={nextPage}
                      >
                        下一页
                      </ElButton>
                    </div>
                  )}
                </footer>
              )}
              {detail && result && (
                <RowDialog
                  api={api}
                  task={task}
                  columns={result.columns}
                  row={detail.row}
                  number={detail.number}
                  rowIndex={detail.number - pageOffset - 1}
                  onPlayAudio={() => setActiveAudio(null)}
                  onClose={() => setDetail(null)}
                />
              )}
            </>
          ) : (
            <div className="dataset-unselected">
              <span className="i-carbon-data-table" aria-hidden="true" />
              {fileBusy ? (
                <p role="status">正在查找数据文件…</p>
              ) : fileError ? (
                <div role="alert">
                  <p>{fileError}</p>
                  <ElButton
                    text
                    size="small"
                    onClick={() => browse("", revision, true)}
                  >
                    重试
                  </ElButton>
                </div>
              ) : (
                <p>
                  {compact
                    ? "未自动找到可预览的数据文件"
                    : "选择数据文件查看内容"}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
      <footer className="dataset-license">
        Dataset Viewer · © 2025 KohakuBlueLeaf · Kohaku Software License 1.0 ·{" "}
        <a href="/docs/non-commercial/dataset-viewer">使用与许可</a>
      </footer>
    </section>
  );
}

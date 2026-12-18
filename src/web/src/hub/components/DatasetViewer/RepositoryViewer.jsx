import {
  Button,
  Dialog as MinaDialog,
  DialogSplit,
  Loading,
  Drawer,
  Sidebar,
  SidebarToggle,
} from "@eacsu/mina-ui";

import { ChoiceField } from "@shared/ui";
import { useEffect, useId, useRef, useState } from "react";

import hubApi from "@/utils/api";
import DatasetRevisionPicker from "@/features/dataset-detail/RevisionPicker.jsx";
import {
  datasetSources,
  exactPreviewCount,
  selectDatasetSource,
} from "@/features/dataset-detail/sources";
import { AudioControls } from "@/components/common/AudioControls.jsx";
import ColumnProfile from "./ColumnProfile";
import DatasetColumnResize from "./DatasetColumnResize";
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
        : typeof error.detail === "string"
          ? error.detail
          : `读取失败（HTTP ${response.status}）`,
    ),
    { status: response.status },
  );
}

function cellText(value) {
  if (value?.type === "audio") return value.path || "内嵌音频";
  if (embeddedImage(value)) return "内嵌图片";
  return value == null ? "—" : String(value);
}

function audioLink(value, inRepository) {
  const typedAudio = value?.type === "audio";
  if (typedAudio && (value.deferred || value.embedded))
    return inRepository ? { directUrl: "" } : null;
  const path = typedAudio ? value.path : value;
  if (typeof path !== "string") return null;
  const file = /\.(?:wav|flac|mp3|ogg|opus|m4a|aac|weba)$/i;
  if (!file.test(path.split(/[?#]/, 1)[0])) return null;
  try {
    const url = new URL(path);
    return ["https:", "http:"].includes(url.protocol) && file.test(url.pathname)
      ? { directUrl: url.href }
      : null;
  } catch {
    return typedAudio &&
      inRepository &&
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

function previewType(value) {
  if (value == null) return null;
  if (embeddedImage(value)) {
    const format = value.slice("data:image/".length, value.indexOf(";"));
    return `image · ${format.toUpperCase()}`;
  }
  if (audioLink(value, true)) {
    const path = value?.type === "audio" ? value.path : value;
    const format =
      typeof path === "string"
        ? path.split(/[?#]/, 1)[0].match(/\.([a-z0-9]+)$/i)?.[1]
        : null;
    return format ? `audio · ${format.toUpperCase()}` : "audio";
  }
  return Array.isArray(value) ? "array" : typeof value;
}

function AudioPreview({
  directUrl,
  location,
  api,
  task,
  rowIndex,
  column,
  label,
  active = true,
  onActivate,
  focusPlayer,
  inline = false,
}) {
  const [media, setMedia] = useState(null);
  const [playback, setPlayback] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setMedia(null);
    setPlayback(null);
    setError("");
    if (!active) {
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    let timer;
    const locator = {
      revision: task.revision,
      path: location?.path ?? task.path,
      row: location?.row ?? task.offset + rowIndex,
      column: location?.columns[column] ?? column,
      member: task.member,
      delivery: "progressive",
      accept_opus: Boolean(
        document.createElement("audio").canPlayType('audio/ogg; codecs="opus"'),
      ),
      include_timing: true,
    };
    const deadline = Date.now() + 120_000;

    async function prepare() {
      try {
        const result = await request(`${api}/audio/prepare`, signal, locator);
        if (signal.aborted) return;
        if (result.status === "ready" && result.src) {
          setMedia(result);
        } else if (result.status === "preparing" && Date.now() < deadline) {
          timer = setTimeout(prepare, (result.retry_after || 2) * 1000);
        } else {
          setError("音频准备超时，请重试。");
        }
      } catch (error) {
        if (!signal.aborted) setError(error.message);
      }
    }

    if (directUrl) setMedia({ src: directUrl });
    else prepare();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [active, api, attempt, column, directUrl, location, rowIndex, task]);

  function useOriginal(position, resume) {
    setMedia({
      src: media.fallback_src,
      duration_ms: media.duration_ms,
      seek_mode: "native",
    });
    setPlayback({ initialSeek: position, resume });
  }

  function seek(position, resume) {
    const startMs = Math.max(
      0,
      Math.min(Math.round(position * 1000), media.duration_ms - 1),
    );
    if (media.seek_mode === "original") {
      useOriginal(startMs / 1000, resume);
      return;
    }
    setPlayback((previous) => ({
      src: startMs ? `${media.src}&start_ms=${startMs}` : media.src,
      offset: startMs / 1000,
      resume,
      loadId: (previous?.loadId || 0) + 1,
    }));
  }

  if (active && error)
    return (
      <div className={inline ? "dataset-audio-inline-state" : undefined}>
        <p role="alert" title={inline ? error : undefined}>
          {error}
        </p>
        <Button
          data-size={"small"}
          onClick={() => {
            setMedia(null);
            setPlayback(null);
            setError("");
            setAttempt((n) => n + 1);
          }}
        >
          重试音频
        </Button>
      </div>
    );
  const source = playback?.src || media?.src;
  const resume = playback?.resume ?? true;
  const canRequestSeek =
    media?.seek_mode === "server" || media?.seek_mode === "original";
  if (!inline && !source) return <p role="status">正在准备音频…</p>;
  return (
    <AudioControls
      source={active ? source || "" : ""}
      preparing={active && !source}
      onActivate={onActivate}
      label={label}
      focusPlayer={focusPlayer}
      inline={inline}
      autoPlay={resume}
      startWhenReady={resume}
      progressive={
        Boolean(media?.fallback_src) && media?.seek_mode !== "native"
      }
      durationMs={media?.duration_ms}
      startOffset={playback?.offset}
      initialSeek={playback?.initialSeek}
      loadId={playback?.loadId}
      onSeek={canRequestSeek ? seek : undefined}
      onError={(position, wasPlaying) => {
        if (media?.fallback_src) {
          useOriginal(position, wasPlaying);
        } else {
          setError(
            "无法播放音频，请检查文件是否可访问或格式是否受浏览器支持。",
          );
        }
      }}
    />
  );
}

function RowDialog({
  location,
  api,
  task,
  columns,
  row,
  number,
  rowIndex,
  onPlayAudio,
  onClose,
}) {
  const [selected, setSelected] = useState(null);
  const media = columns.flatMap((label, index) => {
    const value = row[index];
    const audio = audioLink(value, !task.query);
    const type = audio ? "audio" : mediaType(value);
    return type ? [{ label, index, value, audio, type }] : [];
  });
  const current = media.find((item) => item.index === selected);
  const fields = (
    <div className="data-row-dialog">
      <dl>
        {columns.map((column, index) => (
          <div key={column}>
            <dt>{column}</dt>
            <dd>{cellText(row[index])}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
  const preview = (
    <div className="data-row-media">
      <div className="data-row-actions">
        {media.map(({ index, label, audio, type }) => (
          <Button
            key={index}
            selected={selected === index}
            aria-pressed={selected === index}
            onClick={() => {
              if (audio) onPlayAudio();
              setSelected(index);
            }}
          >
            {type === "audio"
              ? "播放音频"
              : type === "image"
                ? "查看图片"
                : "查看视频"}
            {media.length > 1 && " · " + label}
          </Button>
        ))}
      </div>
      {current?.audio && (
        <AudioPreview
          key={current.index}
          directUrl={current.audio.directUrl}
          location={location}
          api={api}
          task={task}
          rowIndex={rowIndex}
          column={current.index}
          label={current.label}
        />
      )}
      {current?.type === "image" && (
        <img
          src={current.value}
          alt={current.label}
          referrerPolicy="no-referrer"
        />
      )}
      {current?.type === "video" && (
        <video
          src={current.value}
          controls
          preload="none"
          aria-label={current.label}
        />
      )}
    </div>
  );
  return (
    <MinaDialog
      title={"第 " + number + " 行"}
      size={media.length ? "xl" : "lg"}
      open
      onOpenChange={onClose}
    >
      {media.length ? (
        <DialogSplit
          primaryLabel="媒体预览"
          primary={preview}
          secondaryLabel="字段详情"
          secondary={fields}
          ratio="3:2"
        />
      ) : (
        fields
      )}
    </MinaDialog>
  );
}

function DatasetSourcePicker({ subsets, selection, total, onSelect }) {
  const { subset, split } = selection;
  const showSplit = split.name || subset.splits.length > 1;
  if (subsets.length < 2 && !showSplit && total == null) return null;
  return (
    <div className="dataset-source-pickers">
      {subsets.length > 1 && (
        <label className="dataset-source-picker">
          <span>子集（{subsets.length}）</span>
          <ChoiceField
            label={"子集"}
            value={subset.name}
            onValueChange={(selected) => {
              const next = subsets.find(({ name }) => name === selected);
              if (next)
                onSelect(
                  next,
                  next.splits.find(({ name }) => name === split.name) ??
                    next.splits[0],
                );
            }}
            options={[
              ...subsets.map(({ name }) => ({ value: name, label: name })),
            ]}
          />
        </label>
      )}
      {showSplit && (
        <div className="dataset-source-picker dataset-source-split">
          <span>划分</span>
          {subset.splits.length > 1 ? (
            <ChoiceField
              label={"数据划分"}
              value={split.name ?? ""}
              onValueChange={(selected) => {
                const next = subset.splits.find(
                  ({ name }) => (name ?? "") === selected,
                );
                if (next) onSelect(subset, next);
              }}
              options={[
                ...subset.splits.map(({ name }) => ({
                  value: name ?? "",
                  label: subset.name + " / " + (name || "全部数据"),
                })),
              ]}
            />
          ) : (
            <strong>
              {subset.name} / {split.name}
            </strong>
          )}
        </div>
      )}
      {total != null && (
        <span className="dataset-source-count">
          共 {total.toLocaleString("zh-CN")} 行
        </span>
      )}
    </div>
  );
}

function DatasetLicense() {
  return (
    <footer className="dataset-license">
      Dataset Viewer · © 2025 KohakuBlueLeaf · Kohaku Software License 1.0 ·{" "}
      <a href="/docs/non-commercial/dataset-viewer">使用与许可</a>
    </footer>
  );
}

const WIDTH_KEY = "kohaku:sql-width";

function SampleSql({
  api,
  file,
  snapshot,
  enabled,
  viewState,
  open,
  onOpenChange,
  trigger,
  layout,
  id,
}) {
  const scope = JSON.stringify([snapshot, file?.path]);
  const [draft, setDraft] = useState(
    () => viewState?.drafts?.get(scope) ?? DEFAULT_QUERY,
  );
  function onDraft(value) {
    setDraft(value);
    if (viewState) (viewState.drafts ??= new Map()).set(scope, value);
  }
  const [width, setWidth] = useState(() => {
    try {
      return Number(localStorage.getItem(WIDTH_KEY)) || 360;
    } catch {
      return 360;
    }
  });
  const [space, setSpace] = useState(null);
  useEffect(() => {
    const element = layout.current;
    const update = () =>
      setSpace(
        matchMedia("(min-width: 900px)").matches ? element.clientWidth : 0,
      );
    const observer = new ResizeObserver(update);
    observer.observe(element);
    update();
    return () => observer.disconnect();
  }, [layout]);
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(WIDTH_KEY, String(width));
      } catch {
        /* Storage unavailable */
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [width]);
  const [submitted, setSubmitted] = useState(null);
  const [response, setResponse] = useState(null);
  const [failure, setFailure] = useState("");
  const pending = submitted !== null && !response && !failure;
  const numericColumns = response?.columns.map(
    (_, index) =>
      index > 0 &&
      typeof response.rows.find((row) => row[index] != null)?.[index] ===
        "number",
  );
  useEffect(() => {
    if (!submitted) return;
    const controller = new AbortController();
    request(`${api}/rows`, controller.signal, submitted)
      .then((value) => {
        if (!controller.signal.aborted) setResponse(value);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setFailure(error.message);
      });
    return () => controller.abort();
  }, [api, submitted]);

  function execute(event) {
    event.preventDefault();
    if (pending || !draft.trim() || !enabled) return;
    setResponse(null);
    setFailure("");
    setSubmitted({
      revision: snapshot,
      path: file.path,
      query: draft.trim(),
      limit: PAGE_SIZE,
    });
  }

  const content = (
    <div className="dataset-sql-panel">
      {enabled ? (
        <div className="dataset-sql-content">
          <form className="dataset-sql-form" onSubmit={execute}>
            <textarea
              aria-label="SQL 查询"
              value={draft}
              maxLength={4096}
              onChange={(event) => onDraft(event.target.value)}
            />
            <div>
              <span>只读 · 当前文件前 2,000 行</span>
              <Button
                variant="primary"
                type={"submit"}
                disabled={pending || !draft.trim()}
              >
                运行查询
              </Button>
            </div>
          </form>
          <h3>查询结果</h3>
          {pending && <p role="status">正在执行查询…</p>}
          {failure && <p role="alert">{failure}</p>}
          {!pending && !failure && !response && <p>尚未运行查询</p>}
          {response && (
            <>
              <p
                role="status"
                className={
                  response.sample_rows === 2000 && !response.has_more
                    ? "sr-only"
                    : undefined
                }
              >
                查询样本 {response.sample_rows} 行
                {response.has_more &&
                  ` · 显示前 ${response.rows.length} 条结果`}
              </p>
              {response.rows.length === 0 ? (
                <p>查询没有匹配的结果</p>
              ) : (
                <div
                  className="dataset-sql-results dataset-scrollbar"
                  tabIndex={0}
                  aria-label="SQL 查询结果"
                >
                  <table>
                    <thead>
                      <tr>
                        {response.columns.map((column, index) => (
                          <th
                            key={column}
                            scope="col"
                            className={
                              numericColumns[index]
                                ? "dataset-sql-number"
                                : undefined
                            }
                          >
                            {column}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {response.rows.map((row, index) => (
                        <tr key={index}>
                          {row.map((value, column) => (
                            <td
                              key={column}
                              className={
                                numericColumns[column]
                                  ? "dataset-sql-number"
                                  : undefined
                              }
                            >
                              {cellText(value)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <p className="dataset-sql-content">样本 SQL 适用于单个表格文件。</p>
      )}
      <DatasetLicense />
    </div>
  );
  if (space === null) return null;
  if (space < 800)
    return (
      <Drawer
        title="SQL 查询"
        side="right"
        open={open}
        onOpenChange={onOpenChange}
        returnFocusTo={trigger.current}
      >
        <div id={id}>{content}</div>
      </Drawer>
    );
  return (
    <Sidebar
      id={id}
      title="SQL 查询"
      open={open}
      onOpenChange={onOpenChange}
      returnFocusTo={trigger}
      width={width}
      onWidthChange={setWidth}
      maxWidth={Math.min(600, space - 520)}
    >
      {content}
    </Sidebar>
  );
}

export default function RepositoryViewer({
  namespace,
  name,
  branch = "main",
  compact = false,
  onOpen,
  onOpenRow,
  onRevisionChange,
  onPreview,
  viewState,
  sqlOpen,
  setSqlOpen,
}) {
  const root = [namespace, name].map(encodeURIComponent).join("/");
  const api = `/api/dataset-viewer/${root}`;
  const layout = useRef(null);
  const sqlTrigger = useRef(null);
  const panelId = useId();
  const [showProfiles, setShowProfiles] = useState(false);
  const [generation, refresh] = useState(0);
  const [catalog, setCatalog] = useState(null);
  const [fileError, setFileError] = useState("");
  const [selection, setSelection] = useState(null);
  const [file, setFile] = useState(null);
  const [task, setTask] = useState(null);
  const [previousPages, setPreviousPages] = useState([]);
  const [pendingPage, setPendingPage] = useState(null);
  const [result, setResult] = useState(null);
  const [distribution, setDistribution] = useState(null);
  const [knownCount, setKnownCount] = useState(null);
  const [rowError, setRowError] = useState("");
  const [expandedRow, setExpandedRow] = useState(null);
  const [detail, setDetail] = useState(null);
  const [activeAudio, setActiveAudio] = useState(null);
  const [columnSizing, setColumnSizing] = useState(null);
  const [collapsed, setCollapsed] = useState(
    () => viewState?.collapsed ?? false,
  );
  const table = useRef(null);
  const restoreScroll = useRef(0);
  const focusAfterPaging = useRef(false);
  const rowTarget = useRef(compact ? null : (viewState?.rowTarget ?? null));
  const revealRow = useRef(null);
  const previewCallback = useRef(onPreview);
  previewCallback.current = onPreview;
  const snapshot = catalog?.commit || branch;
  const pageOffset = task?.displayOffset ?? task?.offset ?? 0;
  const shards = selection?.split.files ?? [];
  const shardIndex = shards.indexOf(file?.path);
  const nextShard = shardIndex < 0 ? null : shards[shardIndex + 1];
  const hasPreviousPage = previousPages.length > 0;
  const hasNextPage = Boolean(
    result?.has_more || (!task?.direction && nextShard),
  );
  const profileScope =
    catalog?.api === api && file
      ? JSON.stringify({
          revision: snapshot,
          ...(selection
            ? { subset: selection.subset.name, split: selection.split.name }
            : { path: file.path }),
        })
      : null;
  const profileKey = api + profileScope;
  const stats = distribution?.key === profileKey ? distribution : null;
  useEffect(() => {
    if (!profileScope || collapsed) return;
    const controller = new AbortController();
    request(api + "/statistics", controller.signal, JSON.parse(profileScope))
      .then((data) => {
        if (!controller.signal.aborted && data.columns)
          setDistribution({ key: profileKey, data });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setDistribution({ key: profileKey, error: error.message });
      });
    return () => controller.abort();
  }, [api, profileScope, profileKey, collapsed]);
  const countKey = JSON.stringify([
    api,
    snapshot,
    generation,
    selection?.subset.name,
    selection?.split.name,
    selection ? shards : file?.path,
  ]);
  const exactRows =
    catalog?.api === api && task?.revision === snapshot
      ? task.direction
        ? result?.total_rows
        : exactPreviewCount(result, shards, file, pageOffset)
      : null;
  const totalRows =
    exactRows ??
    (stats?.data && !stats.data.partial ? stats.data.row_count : null) ??
    (knownCount?.key === countKey ? knownCount.rows : null);
  const twoFields =
    result?.columns.length === 2 &&
    (result.column_count ?? result.columns.length) === 2;
  const columnKey = JSON.stringify([api, result?.columns]);
  const columnWidths =
    columnSizing?.key === columnKey ? columnSizing.widths : null;
  const requestedTask = pendingPage?.task ?? task;
  const isPaging = pendingPage != null && !rowError;
  const busy =
    requestedTask != null && (result == null || isPaging) && !rowError;
  const waitingForFiles = !catalog && !fileError;
  const reservePreview =
    compact && (waitingForFiles || (file && busy && !result));

  useEffect(() => {
    if (
      !compact &&
      viewState?.rowTarget === rowTarget.current &&
      rowTarget.current
    )
      delete viewState.rowTarget;
  }, [compact, viewState]);

  useEffect(() => {
    if (exactRows != null) setKnownCount({ key: countKey, rows: exactRows });
  }, [countKey, exactRows]);

  useEffect(() => {
    const controller = new AbortController();
    setFileError("");
    request(
      `${api}/files?${new URLSearchParams({ revision: branch, auto_preview: "true" })}`,
      controller.signal,
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        const sources = datasetSources(data);
        const revision = data.commit || branch;
        const target = rowTarget.current;
        if (target?.commit !== revision) rowTarget.current = null;
        const saved =
          rowTarget.current ??
          (viewState?.commit === revision ? viewState : undefined);
        const preferred = selectDatasetSource(sources, saved);
        const validPaths = preferred.selection?.split.files ?? [
          preferred.file?.path,
        ];
        const savedTask = saved?.task;
        const savedFile =
          savedTask && validPaths.includes(savedTask.path)
            ? sources.files.get(savedTask.path)
            : null;
        const selected = savedFile ?? preferred.file;
        if (!savedFile) rowTarget.current = null;
        setCatalog({ ...sources, commit: revision, api });
        setSelection(preferred.selection);
        setFile(selected ?? null);
        setPendingPage(null);
        setPreviousPages(savedFile ? (saved.previousPages ?? []) : []);
        restoreScroll.current = savedFile ? (saved.scroll ?? 0) : 0;
        setTask(
          selected
            ? savedFile
              ? savedTask
              : { path: selected.path, revision, offset: 0, limit: PAGE_SIZE }
            : null,
        );
      })
      .catch((error) => {
        if (!controller.signal.aborted) setFileError(error.message);
      });
    return () => controller.abort();
  }, [api, branch, generation, viewState]);

  useEffect(() => {
    if (
      !requestedTask ||
      catalog?.api !== api ||
      requestedTask.revision !== snapshot
    )
      return;
    const controller = new AbortController();
    request(
      api + (requestedTask.direction ? "/sorted-rows" : "/rows"),
      controller.signal,
      requestedTask,
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        if (pendingPage) {
          setActiveAudio(null);
          setDetail(null);
          setTask(requestedTask);
          setFile(pendingPage.file);
          setPreviousPages(pendingPage.previousPages);
          setPendingPage(null);
          restoreScroll.current = 0;
          focusAfterPaging.current = compact;
          if (viewState) viewState.scroll = 0;
        }
        const target = rowTarget.current;
        rowTarget.current = null;
        const targetIndex =
          target?.commit === requestedTask.revision &&
          target.task.path === requestedTask.path
            ? target.fileRow - requestedTask.offset
            : -1;
        const expanded =
          targetIndex >= 0 && targetIndex < data.rows.length
            ? targetIndex
            : null;
        revealRow.current = expanded;
        setExpandedRow(expanded);
        setResult(data);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (
          error.status === 413 &&
          requestedTask.limit > 1 &&
          /\.parquet$/i.test(requestedTask.path)
        ) {
          const smaller = {
            ...requestedTask,
            limit: Math.floor(requestedTask.limit / 2),
          };
          if (pendingPage) setPendingPage({ ...pendingPage, task: smaller });
          else setTask(smaller);
        } else {
          setRowError(error.message);
        }
      });
    return () => controller.abort();
    // Committing a loaded page preserves the request object, so it is not fetched twice.
  }, [api, requestedTask, catalog?.api, snapshot, compact, viewState]);

  useEffect(() => {
    if (!viewState) return;
    viewState.collapsed = collapsed;
    if (catalog) {
      Object.assign(viewState, {
        commit: snapshot,
        task,
        previousPages,
        subset: selection?.subset.name,
        split: selection?.split.name,
      });
    }
  }, [viewState, collapsed, catalog, snapshot, task, previousPages, selection]);

  useEffect(() => {
    if (!result || !table.current) return;
    table.current.scrollTop = restoreScroll.current;
    if (revealRow.current != null) {
      const viewport = table.current;
      const row = viewport.querySelector("tbody")?.rows[revealRow.current];
      revealRow.current = null;
      if (row) {
        const headerHeight = viewport.querySelector("thead")?.offsetHeight ?? 0;
        viewport.scrollTop +=
          row.getBoundingClientRect().top -
          viewport.getBoundingClientRect().top -
          headerHeight;
        row.focus({ preventScroll: true });
      }
    }
    if (focusAfterPaging.current) {
      focusAfterPaging.current = false;
      table.current.scrollIntoView({ block: "start", inline: "nearest" });
      table.current.focus({ preventScroll: true });
    }
  }, [result, collapsed]);

  useEffect(() => {
    if (!catalog) return;
    const modalities = new Set();
    for (const row of result?.rows ?? []) {
      for (const value of row) {
        if (embeddedImage(value)) modalities.add("图像");
        else if (audioLink(value, true)) modalities.add("音频");
        else if (typeof value === "string" && value.trim())
          modalities.add("文本");
      }
    }
    previewCallback.current?.({
      revision: snapshot,
      subset: selection?.subset.name,
      split: selection?.split.name,
      file,
      totalRows,
      columns: result?.columns,
      modalities: ["图像", "音频", "文本"].filter((value) =>
        modalities.has(value),
      ),
    });
  }, [catalog, snapshot, selection, file, totalRows, result]);

  function showPage(nextTask) {
    restoreScroll.current = 0;
    focusAfterPaging.current = false;
    if (viewState) viewState.scroll = 0;
    setActiveAudio(null);
    setDetail(null);
    setResult(null);
    setRowError("");
    setPendingPage(null);
    setTask(nextTask);
  }

  function requestPage(nextTask, history) {
    if (isPaging) return;
    setActiveAudio(null);
    setDetail(null);
    setRowError("");
    setPendingPage({
      task: nextTask,
      file: catalog.files.get(nextTask.path),
      previousPages: history,
    });
  }

  function selectSubset(subset, split) {
    const entry = catalog.files.get(split.files[0]);
    if (!entry) return;
    rowTarget.current = null;
    setSelection({ subset, split });
    setFile(entry);
    setPreviousPages([]);
    showPage({
      path: entry.path,
      revision: snapshot,
      offset: 0,
      limit: PAGE_SIZE,
    });
  }

  function sortBy(column) {
    if (isPaging || !profileScope) return;
    const direction =
      task.column !== column
        ? "asc"
        : task.direction === "asc"
          ? "desc"
          : task.direction === "desc"
            ? null
            : "asc";
    const path = shards[0] ?? file.path;
    const next = { path, revision: snapshot, offset: 0, limit: PAGE_SIZE };
    if (direction)
      Object.assign(next, JSON.parse(profileScope), { column, direction });
    requestPage(next, []);
  }

  function activateRow(index) {
    if (compact) {
      onOpenRow?.({
        commit: snapshot,
        subset: selection?.subset.name,
        split: selection?.split.name,
        task,
        previousPages,
        fileRow: task.offset + index,
      });
      return;
    }
    setExpandedRow((current) => (current === index ? null : index));
  }

  function nextPage() {
    const sameFile = result.has_more;
    const path = sameFile ? task.path : nextShard;
    if (!path || !result.rows.length) return;
    requestPage(
      {
        ...task,
        path,
        offset: sameFile ? task.offset + result.rows.length : 0,
        displayOffset: pageOffset + result.rows.length,
        limit: sameFile ? task.limit : PAGE_SIZE,
      },
      [...previousPages, task],
    );
  }

  function previousPage() {
    const previous = previousPages.at(-1);
    if (!previous) return;
    requestPage(previous, previousPages.slice(0, -1));
  }

  function refreshVersion() {
    if (viewState) Object.assign(viewState, { commit: undefined, scroll: 0 });
    setCatalog(null);
    setFile(null);
    setPreviousPages([]);
    showPage(null);
    refresh((value) => value + 1);
  }

  return (
    <section
      className={`dataset-workbench dataset-standard-viewer${compact ? " dataset-workbench-compact" : ""}`}
      aria-label="数据集查看器"
    >
      {compact && (
        <header className="dataset-sample-heading dataset-standard-toolbar">
          <div className="dataset-sample-label">
            <h2>
              <Button
                variant="ghost"
                type="button"
                aria-expanded={!collapsed}
                aria-controls="dataset-preview-content"
                onClick={() => {
                  if (!collapsed) {
                    restoreScroll.current = table.current?.scrollTop ?? 0;
                    focusAfterPaging.current = false;
                    setActiveAudio(null);
                    setDetail(null);
                  }
                  setCollapsed(!collapsed);
                }}
              >
                样本预览{" "}
                <span
                  aria-hidden="true"
                  className={
                    collapsed ? "i-carbon-chevron-down" : "i-carbon-chevron-up"
                  }
                />
              </Button>
            </h2>
            {totalRows != null && (
              <span className="dataset-sample-count" role="status">
                共 {totalRows.toLocaleString("zh-CN")} 行
              </span>
            )}
          </div>
          {!collapsed && selection && (
            <DatasetSourcePicker
              subsets={catalog.subsets}
              selection={selection}
              onSelect={selectSubset}
            />
          )}
          <Button
            variant="ghost"
            type="button"
            className="dataset-open"
            onClick={onOpen}
          >
            进入数据工作台 <span className="i-carbon-arrow-right" />
          </Button>
        </header>
      )}
      {!collapsed && (
        <div
          ref={layout}
          id={compact ? "dataset-preview-content" : undefined}
          className="dataset-standard-layout"
        >
          <div className="dataset-standard-data">
            {!compact && (
              <div className="dataset-standard-toolbar">
                <h2>数据浏览</h2>
                {totalRows != null && (
                  <span className="dataset-sample-count">
                    共 {totalRows.toLocaleString("zh-CN")} 行
                  </span>
                )}
                {selection && (
                  <DatasetSourcePicker
                    subsets={catalog.subsets}
                    selection={selection}
                    onSelect={selectSubset}
                  />
                )}
                <DatasetRevisionPicker
                  compact
                  namespace={namespace}
                  name={name}
                  revision={branch}
                  onChange={onRevisionChange}
                  onRefresh={refreshVersion}
                />
                <SidebarToggle
                  ref={sqlTrigger}
                  controls={panelId}
                  open={sqlOpen}
                  aria-label="SQL 查询"
                  onOpenChange={(next) => {
                    if (next && window.innerWidth < 900) setActiveAudio(null);
                    setSqlOpen(next);
                  }}
                >
                  <span className="i-carbon-query" aria-hidden="true" /> SQL
                </SidebarToggle>
              </div>
            )}
            {file || (compact && waitingForFiles) ? (
              <div
                className="dataset-standard-card"
                data-profiles={showProfiles}
              >
                {showProfiles && stats?.data && (
                  <p className="dataset-stats-status">
                    {stats.data.partial ? "抽样统计" : "全量统计"} ·{" "}
                    {stats.data.row_count.toLocaleString("zh-CN")} 行
                  </p>
                )}
                {showProfiles && stats?.error && (
                  <p className="dataset-stats-status">
                    列统计暂不可用 · {stats.error}
                  </p>
                )}
                <div
                  className={`dataset-table-scroll dataset-scrollbar${reservePreview ? " dataset-table-loading" : ""}`}
                  tabIndex={0}
                  aria-label="数据预览"
                  aria-busy={isPaging}
                  ref={table}
                  onScroll={(event) => {
                    if (viewState)
                      viewState.scroll = event.currentTarget.scrollTop;
                  }}
                >
                  {waitingForFiles ? (
                    <p role="status">正在查找数据文件…</p>
                  ) : (
                    busy && !result && <Loading label="正在读取数据…" />
                  )}
                  {rowError && !pendingPage && (
                    <div className="dataset-message" role="alert">
                      <p>{rowError}</p>
                      <Button
                        data-size={"small"}
                        onClick={() => showPage({ ...task })}
                      >
                        重试
                      </Button>
                    </div>
                  )}
                  {result && result.columns.length > 0 && (
                    <table
                      className={
                        columnWidths
                          ? "dataset-table-custom-widths"
                          : twoFields
                            ? "dataset-table-two-fields"
                            : undefined
                      }
                      style={
                        columnWidths
                          ? {
                              width: columnWidths.reduce(
                                (sum, width) => sum + width,
                                0,
                              ),
                            }
                          : undefined
                      }
                    >
                      {(columnWidths || twoFields) && (
                        <colgroup>
                          {(
                            columnWidths ?? [undefined, undefined, undefined]
                          ).map((width, index) => (
                            <col
                              key={index}
                              style={width == null ? undefined : { width }}
                            />
                          ))}
                        </colgroup>
                      )}
                      <thead>
                        <tr>
                          <th scope="col">#</th>
                          {result.columns.map((column, index) => {
                            const sample = result.rows.find(
                              (row) => row[index] != null,
                            );
                            const type = previewType(sample?.[index]);
                            const media = type?.startsWith("image · ")
                              ? "dataset-image-column"
                              : type?.startsWith("audio")
                                ? "dataset-audio-column"
                                : undefined;
                            return (
                              <th
                                scope="col"
                                key={column}
                                className={media}
                                aria-label={column}
                                aria-sort={
                                  task.column !== column
                                    ? undefined
                                    : task.direction === "asc"
                                      ? "ascending"
                                      : "descending"
                                }
                              >
                                <ColumnProfile
                                  column={column}
                                  fallback={type}
                                  profile={stats?.data?.columns[column]}
                                  order={
                                    task.column === column
                                      ? task.direction
                                      : null
                                  }
                                  onSort={() => sortBy(column)}
                                  disabled={isPaging}
                                />
                                <DatasetColumnResize
                                  column={column}
                                  index={index + 1}
                                  minWidth={
                                    media === "dataset-audio-column"
                                      ? 272
                                      : media === "dataset-image-column"
                                        ? 88
                                        : 80
                                  }
                                  width={columnWidths?.[index + 1]}
                                  onResize={(widths) =>
                                    setColumnSizing({ key: columnKey, widths })
                                  }
                                />
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody>
                        {result.rows.map((row, index) => (
                          <tr
                            key={index}
                            tabIndex={!compact || onOpenRow ? 0 : undefined}
                            aria-expanded={
                              compact ? undefined : expandedRow === index
                            }
                            onClick={
                              compact && !onOpenRow
                                ? undefined
                                : (event) => {
                                    if (
                                      event.target.closest(
                                        "button, input, a, .dataset-audio-player",
                                      )
                                    )
                                      return;
                                    const selection = window.getSelection();
                                    if (selection && !selection.isCollapsed)
                                      return;
                                    activateRow(index);
                                  }
                            }
                            onKeyDown={
                              compact && !onOpenRow
                                ? undefined
                                : (event) => {
                                    if (
                                      event.target !== event.currentTarget ||
                                      (event.key !== "Enter" &&
                                        event.key !== " ")
                                    )
                                      return;
                                    event.preventDefault();
                                    activateRow(index);
                                  }
                            }
                          >
                            <th scope="row">
                              <Button
                                variant="ghost"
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
                              </Button>
                            </th>
                            {row.map((value, col) => {
                              const audio = audioLink(value, true);
                              const label = `第 ${pageOffset + index + 1} 行，${result.columns[col]}`;
                              const active =
                                activeAudio?.task === task &&
                                activeAudio.row === index &&
                                activeAudio.column === col;
                              return (
                                <td
                                  key={col}
                                  data-media={
                                    audio
                                      ? "audio"
                                      : embeddedImage(value)
                                        ? "image"
                                        : undefined
                                  }
                                  data-field={result.columns[col]}
                                  title={cellText(value)}
                                >
                                  {audio ? (
                                    <div className="dataset-cell-audio">
                                      <AudioPreview
                                        directUrl={audio.directUrl}
                                        location={result.locations?.[index]}
                                        api={api}
                                        task={task}
                                        rowIndex={index}
                                        column={col}
                                        label={label}
                                        active={!!active}
                                        focusPlayer={
                                          active && activeAudio.focusPlayer
                                        }
                                        onActivate={(event) =>
                                          setActiveAudio({
                                            task,
                                            row: index,
                                            column: col,
                                            focusPlayer: event.detail === 0,
                                          })
                                        }
                                        inline
                                      />
                                    </div>
                                  ) : embeddedImage(value) ? (
                                    <img
                                      className="dataset-cell-image"
                                      src={value}
                                      alt={label}
                                      loading="lazy"
                                    />
                                  ) : (
                                    <span
                                      className={
                                        value == null
                                          ? "dataset-cell-empty"
                                          : "dataset-cell-text"
                                      }
                                    >
                                      {cellText(value)}
                                    </span>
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
                    <p role="status">当前页没有数据</p>
                  )}
                </div>
                {reservePreview && (
                  <footer className="dataset-pager" aria-hidden="true" />
                )}
                {result && (
                  <footer className="dataset-pager" aria-label="数据分页">
                    <span role="status">
                      {result.rows.length
                        ? `${pageOffset + 1}–${pageOffset + result.rows.length} 行`
                        : "0 行"}
                      {!compact &&
                        !selection &&
                        totalRows != null &&
                        ` / 共 ${totalRows.toLocaleString("zh-CN")} 行`}
                      {result.column_count > result.columns.length &&
                        ` · 显示前 ${result.columns.length} 列`}
                    </span>
                    {isPaging && (
                      <span role="status" className="sr-only">
                        正在读取数据…
                      </span>
                    )}
                    <div>
                      <Button
                        variant="ghost"
                        className="dataset-name-button"
                        type="button"
                        aria-pressed={showProfiles}
                        onClick={() => setShowProfiles(!showProfiles)}
                      >
                        {showProfiles ? "收起列统计" : "列统计"}
                      </Button>
                      {pendingPage && rowError && (
                        <>
                          <span role="alert" title={rowError}>
                            翻页失败
                          </span>
                          <Button
                            variant="ghost"
                            data-size={"small"}
                            onClick={() =>
                              requestPage(
                                { ...pendingPage.task },
                                pendingPage.previousPages,
                              )
                            }
                          >
                            重试
                          </Button>
                        </>
                      )}
                      {(hasPreviousPage || hasNextPage) && (
                        <>
                          <Button
                            variant="ghost"
                            data-size={"small"}
                            disabled={isPaging || !hasPreviousPage}
                            onClick={previousPage}
                          >
                            上一页
                          </Button>
                          <Button
                            variant="ghost"
                            data-size={"small"}
                            disabled={isPaging || !hasNextPage}
                            onClick={nextPage}
                          >
                            下一页
                          </Button>
                        </>
                      )}
                    </div>
                  </footer>
                )}
                {detail && result && (
                  <RowDialog
                    location={
                      result.locations?.[detail.number - pageOffset - 1]
                    }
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
              </div>
            ) : (
              <div className="dataset-unselected">
                {fileError ? (
                  <div role="alert">
                    <p>{fileError}</p>
                    <Button variant="ghost" onClick={refreshVersion}>
                      重试
                    </Button>
                  </div>
                ) : !catalog ? (
                  <p role="status">正在查找数据文件…</p>
                ) : (
                  <p>当前版本没有可预览的标准表格文件。</p>
                )}
              </div>
            )}
          </div>
          {!compact && (
            <SampleSql
              key={JSON.stringify([snapshot, file?.path, shards.length])}
              api={api}
              file={file}
              snapshot={snapshot}
              viewState={viewState}
              open={sqlOpen}
              onOpenChange={setSqlOpen}
              trigger={sqlTrigger}
              layout={layout}
              id={panelId}
              enabled={Boolean(file && shards.length <= 1)}
            />
          )}
        </div>
      )}
      {compact && !collapsed && (
        <>
          <Button
            variant="ghost"
            type="button"
            className="dataset-open dataset-open-mobile"
            onClick={onOpen}
          >
            进入数据工作台 <span className="i-carbon-arrow-right" />
          </Button>
          <DatasetLicense />
        </>
      )}
    </section>
  );
}

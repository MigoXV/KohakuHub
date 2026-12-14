import {
  Button,
  Checkbox,
  Dropdown,
  Loading,
  ScrollArea,
} from "@eacsu/mina-ui";

import ResourceDirectoryFilter from "@/components/pages/ResourceDirectoryFilter";
import { CollectionPicker } from "@/features/collections/Collections.jsx";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { observer } from "mobx-react-lite";
import { dialogs } from "@shared/ui";
import api from "@/utils/api";
import { AudioControls } from "@/components/common/AudioControls.jsx";
import { useAuthStore } from "@/stores/auth";
import { BucketPath } from "./BucketControls";
import {
  detailPath,
  displayName,
  encodePath,
  errorText,
  formatDate,
  formatSize,
  isAudio,
  nextLink,
  treePath,
} from "./model";
import type { Bucket, Entry, ObjectPage } from "./model";
import "@/components/pages/ResourceDirectory.css";
import "./buckets.css";

export { BucketsDirectory } from "./BucketDirectory";

function ObjectDetails({
  entry,
  url,
  listening,
  canWrite,
  disabled,
  onListen,
  onRemove,
  onClose,
}: {
  entry: Entry;
  url: string;
  listening: boolean;
  canWrite: boolean;
  disabled: boolean;
  onListen: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [contentType, setContentType] = useState("");
  const [audioError, setAudioError] = useState(false);
  const heading = useRef<HTMLHeadingElement | null>(null);
  const name = displayName(entry.path);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    api
      .head(url, { signal: controller.signal })
      .then(({ headers }) => {
        if (!controller.signal.aborted)
          setContentType(String(headers["content-type"] || "").split(";")[0]);
      })
      .catch(() => {
        if (!controller.signal.aborted) setContentType("");
      });
    return () => controller.abort();
  }, [url]);

  return (
    <aside className="bucket-side" aria-labelledby="bucket-object-detail">
      <div className="bucket-side-title">
        <h2 ref={heading} id="bucket-object-detail" tabIndex={-1}>
          对象详情
        </h2>
        <Button
          variant="ghost"
          className="bucket-quiet"
          type="button"
          onClick={onClose}
        >
          关闭
        </Button>
      </div>
      <p className="bucket-object-title" title={entry.path}>
        {name}
      </p>
      <div className="bucket-side-actions">
        {isAudio(entry.path) && (
          <Button
            variant="ghost"
            type="button"
            className="bucket-button"
            onClick={() => {
              setAudioError(false);
              onListen();
            }}
          >
            {listening ? "停止试听" : "试听"}
          </Button>
        )}
        <a className="bucket-button" href={url} download>
          下载
        </a>
        {canWrite && (
          <Button
            variant="ghost"
            className="bucket-quiet"
            type="button"
            disabled={disabled}
            onClick={onRemove}
          >
            删除
          </Button>
        )}
      </div>
      {listening && (
        <AudioControls
          source={url}
          label={name}
          objectPreview
          onError={() => setAudioError(true)}
        />
      )}
      {listening && audioError && (
        <p className="bucket-message" role="alert">
          暂时无法试听这个文件。
        </p>
      )}
      <dl className="bucket-facts">
        <dt>大小</dt>
        <dd>{entry.size === undefined ? "—" : formatSize(entry.size)}</dd>
        <dt>修改时间</dt>
        <dd>{formatDate(entry.mtime)}</dd>
        <dt>内容类型</dt>
        <dd>{contentType || "—"}</dd>
      </dl>
    </aside>
  );
}

export const BucketWorkspace = observer(function BucketWorkspace() {
  const { namespace = "", name = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const auth = useAuthStore();
  const id = `${namespace}/${name}`;
  const base = `/api${detailPath(id)}`;
  const prefix = params.get("prefix") || "";
  const settings = params.get("view") === "settings";
  const [bucket, setBucket] = useState<Bucket | null>(null);
  const [pages, setPages] = useState<ObjectPage[]>([]);
  const [index, setIndex] = useState(0);
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [inspected, setInspected] = useState<Entry | null>(null);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const [task, setTask] = useState("");
  const [serial, refresh] = useState(0);
  const upload = useRef<AbortController | null>(null);
  const pageRequest = useRef<AbortController | null>(null);
  const [picking, setPicking] = useState(false);
  const selectAll = useRef<HTMLInputElement | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setBucket(null);
    setPages([]);
    setIndex(0);
    setSelected(new Set());
    setError("");
    Promise.all([
      api.get<Bucket>(base, { signal: controller.signal }),
      api.get<Entry[]>(treePath(base, prefix), { signal: controller.signal }),
    ])
      .then(([details, tree]) => {
        if (controller.signal.aborted) return;
        setBucket(details.data);
        setPages([{ entries: tree.data, next: nextLink(tree.headers.link) }]);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(errorText(failure));
      });
    return () => {
      controller.abort();
      pageRequest.current?.abort();
    };
  }, [base, prefix, serial, auth.isAuthenticated]);

  useEffect(() => {
    setFilter("");
    setInspected(null);
    setListening(false);
    setPicking(false);
  }, [base, prefix, auth.isAuthenticated]);
  useEffect(() => () => upload.current?.abort(), []);

  function go(path: string) {
    if (path === prefix) return;
    setParams(path ? { prefix: path } : {});
  }

  function showSettings(open: boolean) {
    const next = new URLSearchParams(params);
    if (open) {
      next.set("view", "settings");
      setInspected(null);
      setListening(false);
    } else next.delete("view");
    setParams(next, { replace: true });
  }

  function inspect(
    entry: Entry,
    play = false,
    trigger = document.activeElement,
  ) {
    if (trigger instanceof HTMLElement) returnFocus.current = trigger;
    if (settings) showSettings(false);
    setInspected(entry);
    setListening(play);
  }

  async function act(label: string, action: () => Promise<unknown>) {
    setError("");
    setTask(label);
    try {
      await action();
      refresh((value) => value + 1);
    } catch (failure) {
      if (
        (failure as Error).name !== "AbortError" &&
        (failure as Error).name !== "CanceledError"
      )
        setError(errorText(failure));
    } finally {
      setTask("");
    }
  }

  async function uploadFiles(files: FileList | null) {
    if (!files?.length) return;
    const list = Array.from(files);
    const controller = new AbortController();
    upload.current = controller;
    try {
      await act(`正在上传 ${list.length} 个文件…`, async () => {
        if (!window.isSecureContext) {
          for (const [index, file] of list.entries()) {
            const path = prefix ? `${prefix}/${file.name}` : file.name;
            try {
              await api.put(`${base}/upload/${encodePath(path)}`, file, {
                signal: controller.signal,
                timeout: 0,
                headers: {
                  "Content-Type": file.type || "application/octet-stream",
                },
              });
            } catch (failure) {
              if (index > 0) refresh((value) => value + 1);
              if (controller.signal.aborted) throw failure;
              const status = (failure as { response?: { status?: number } })
                ?.response?.status;
              const detail =
                status === 503
                  ? "存储服务暂时无法完成上传，请重试。"
                  : errorText(failure);
              throw new Error(`上传「${file.name}」失败。 ${detail}`);
            }
          }
          return;
        }
        const { uploadFiles: send } = await import("@huggingface/hub");
        await send({
          repo: { type: "bucket", name: id },
          hubUrl: location.origin,
          ...(auth.token ? { accessToken: auth.token } : {}),
          abortSignal: controller.signal,
          files: list.map((file) => ({
            path: prefix ? `${prefix}/${file.name}` : file.name,
            content: file,
          })),
        });
      });
    } finally {
      upload.current = null;
    }
  }

  async function remove(paths?: string[]) {
    const message = !paths
      ? `删除存储桶 ${id} 及其中的路径？`
      : paths.length === 1
        ? `删除 ${paths[0]}？`
        : `删除所选的 ${paths.length} 个文件？`;
    try {
      await dialogs.confirm(message, "确认删除");
    } catch {
      return;
    }

    await act("正在删除…", async () => {
      if (!paths) {
        await api.delete(base);
        navigate(`/buckets?namespace=${encodeURIComponent(namespace)}`);
        return;
      }
      await api.post(
        `${base}/batch`,
        paths
          .map((path) => JSON.stringify({ type: "deleteFile", path }))
          .join("\n") + "\n",
        {
          headers: { "Content-Type": "application/x-ndjson" },
        },
      );
      if (inspected && paths.includes(inspected.path)) {
        setInspected(null);
        setListening(false);
      }
    });
  }

  function selectPage(page: number) {
    setIndex(page);
    setSelected(new Set());
    setInspected(null);
    setListening(false);
  }

  async function forward() {
    if (index + 1 < pages.length) {
      selectPage(index + 1);
      return;
    }
    const next = pages[index]?.next;
    if (!next) return;
    const url = new URL(next, location.origin);
    const controller = new AbortController();
    pageRequest.current = controller;
    setTask("正在加载下一页…");
    setError("");
    try {
      const response = await api.get<Entry[]>(url.pathname + url.search, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setPages((current) => [
        ...current,
        { entries: response.data, next: nextLink(response.headers.link) },
      ]);
      selectPage(index + 1);
    } catch (failure) {
      if (!controller.signal.aborted) setError(errorText(failure));
    } finally {
      if (pageRequest.current === controller) {
        pageRequest.current = null;
        setTask("");
      }
    }
  }

  const current = pages[index];
  const query = filter.trim().toLowerCase();
  const entries = current?.entries.filter((entry) =>
    displayName(entry.path).toLowerCase().includes(query),
  );
  const files = entries?.filter((entry) => entry.type === "file") || [];
  const selectedVisible = files.filter((entry) =>
    selected.has(entry.path),
  ).length;
  const allVisible = files.length > 0 && selectedVisible === files.length;
  useEffect(() => {
    if (selectAll.current)
      selectAll.current.indeterminate = selectedVisible > 0 && !allVisible;
  }, [selectedVisible, allVisible]);

  function toggle(paths: string[], enabled: boolean) {
    setSelected((previous) => {
      const next = new Set(previous);
      for (const path of paths) enabled ? next.add(path) : next.delete(path);
      return next;
    });
  }

  const totalSize = files.reduce((sum, entry) => sum + (entry.size ?? 0), 0);
  const summary =
    entries &&
    `${current.next || index ? "当前页 " : ""}${entries.length} 个对象${files.length ? ` · ${formatSize(totalSize)}` : ""}`;
  const sideOpen = !!inspected || settings;
  return (
    <section
      className={`bucket-workspace bucket-objects${sideOpen ? " bucket-objects--detail" : ""}`}
      aria-label={`${id} 的对象工作台`}
    >
      <div className="bucket-controls">
        <BucketPath
          namespace={namespace}
          name={name}
          base={base}
          prefix={prefix}
          disabled={!!task}
          onNavigate={go}
        />
        <div className="bucket-object-tools">
          <ResourceDirectoryFilter
            label="筛选对象"
            scope="筛选当前页对象"
            value={filter}
            onChange={setFilter}
          />
          <div className="bucket-object-actions">
            <div className="bucket-actions-menu">
              <Dropdown
                label="更多操作"
                trigger={
                  <Button variant="ghost" aria-label="更多操作">
                    <span className="bucket-more-label">更多操作</span>
                    <span
                      className="i-carbon-overflow-menu-horizontal"
                      aria-hidden="true"
                    />
                  </Button>
                }
                items={[
                  ...(auth.isAuthenticated && bucket
                    ? [
                        {
                          id: "collect",
                          label: "添加到合集",
                          onSelect: () => setPicking(true),
                        },
                      ]
                    : []),
                  {
                    id: "settings",
                    label: "查看配置",
                    disabled: !bucket || !!task,
                    onSelect: () => showSettings(true),
                  },
                  {
                    id: "list",
                    label: "返回存储桶",
                    onSelect: () =>
                      navigate(
                        `/buckets?namespace=${encodeURIComponent(namespace)}`,
                      ),
                  },
                  ...(bucket?.canWrite && selected.size > 0
                    ? [
                        {
                          id: "delete",
                          label: "删除所选文件",
                          tone: "danger" as const,
                          separatorBefore: true,
                          disabled: !!task,
                          onSelect: () => void remove([...selected]),
                        },
                      ]
                    : []),
                ]}
              />
              {picking && (
                <CollectionPicker
                  id={id}
                  type="bucket"
                  close={() => setPicking(false)}
                />
              )}
            </div>
            {bucket?.canWrite && (
              <label className="bucket-button bucket-primary bucket-upload">
                上传
                <input
                  type="file"
                  aria-label="上传文件"
                  multiple
                  disabled={!!task}
                  onChange={(event) => {
                    void uploadFiles(event.target.files);
                    event.target.value = "";
                  }}
                />
              </label>
            )}
          </div>
        </div>
      </div>
      {error && (
        <p className="bucket-message" role="alert">
          {error}
        </p>
      )}
      {task && (
        <div className="bucket-task">
          <p role="status">{task}</p>
          {upload.current && (
            <Button
              variant="ghost"
              className="bucket-quiet"
              type="button"
              onClick={() => upload.current?.abort()}
            >
              取消上传
            </Button>
          )}
        </div>
      )}
      <div className="bucket-content">
        <div className="bucket-file-panel">
          {summary && (
            <p className="bucket-mobile-summary">
              {bucket?.private ? "私有" : "公开"} · {summary}
            </p>
          )}
          <ScrollArea label="存储桶对象" className="bucket-table-scroll">
            {entries === undefined && !error && (
              <p className={"bucket-empty"}>
                <Loading label="正在加载文件…" />
              </p>
            )}
            {entries?.length === 0 && (
              <p className="bucket-empty" role="status">
                {query ? "没有匹配的对象。" : "这个目录还没有文件。"}
              </p>
            )}
            {!!entries?.length && (
              <table className="bucket-table" aria-label="当前目录对象">
                <colgroup>
                  <col className="bucket-col-check" />
                  <col />
                  <col className="bucket-col-time" />
                  <col className="bucket-col-size" />
                  <col className="bucket-col-actions" />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col">
                      <Checkbox
                        ref={selectAll}
                        aria-label="选择当前页可见文件"
                        checked={allVisible}
                        disabled={!files.length || !!task}
                        onChange={(event) =>
                          toggle(
                            files.map((entry) => entry.path),
                            event.target.checked,
                          )
                        }
                      />
                    </th>
                    <th scope="col" aria-sort="ascending">
                      名称{" "}
                      <span className="i-carbon-arrow-up" aria-hidden="true" />
                    </th>
                    <th scope="col">修改时间</th>
                    <th scope="col">大小</th>
                    <th scope="col">
                      <span className="sr-only">操作</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => {
                    const folder = entry.type === "directory";
                    const label = displayName(entry.path);
                    const active = inspected?.path === entry.path;
                    const checked = selected.has(entry.path);
                    const open = () =>
                      folder ? go(entry.path) : inspect(entry);
                    return (
                      <tr
                        key={`${entry.type}:${entry.path}`}
                        className={folder ? undefined : "bucket-file-row"}
                        data-active={active || checked}
                        onClick={
                          folder
                            ? undefined
                            : (event) => {
                                if (
                                  event.target instanceof Element &&
                                  event.target.closest("button, input, a")
                                )
                                  return;
                                inspect(
                                  entry,
                                  false,
                                  event.currentTarget.querySelector(
                                    ".bucket-object-name",
                                  ),
                                );
                              }
                        }
                      >
                        <td className="bucket-check-cell">
                          {!folder && (
                            <Checkbox
                              aria-label={`选择 ${label}`}
                              checked={checked}
                              disabled={!!task}
                              onChange={(event) =>
                                toggle([entry.path], event.target.checked)
                              }
                            />
                          )}
                        </td>
                        <td className="bucket-name-cell">
                          <Button
                            variant="ghost"
                            className="bucket-object-name"
                            type="button"
                            onClick={open}
                            disabled={folder && !!task}
                            title={entry.path}
                          >
                            <span
                              className={
                                folder
                                  ? "i-carbon-folder"
                                  : isAudio(entry.path)
                                    ? "i-carbon-music"
                                    : "i-carbon-document"
                              }
                              aria-hidden="true"
                            />
                            <span className="bucket-name-text">
                              <span>
                                {label}
                                {folder ? "/" : ""}
                              </span>
                              <small>
                                {folder
                                  ? "文件夹"
                                  : `${formatDate(entry.mtime)} · ${entry.size === undefined ? "—" : formatSize(entry.size)}`}
                              </small>
                            </span>
                            <span
                              className="i-carbon-chevron-right bucket-mobile-chevron"
                              aria-hidden="true"
                            />
                          </Button>
                        </td>
                        <td className="bucket-time-cell">
                          {formatDate(entry.mtime)}
                        </td>
                        <td className="bucket-size-cell">
                          {entry.size === undefined
                            ? "—"
                            : formatSize(entry.size)}
                        </td>
                        <td className="bucket-row-actions">
                          {!folder && (
                            <div>
                              {isAudio(entry.path) && (
                                <Button
                                  variant="ghost"
                                  type="button"
                                  className="bucket-quiet"
                                  onClick={() => inspect(entry, true)}
                                >
                                  试听
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                type="button"
                                className="bucket-quiet"
                                onClick={open}
                              >
                                详情
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </ScrollArea>
          {current && (
            <div className="bucket-pagination">
              <div className="bucket-page-count">
                <span>{summary}</span>
                {selected.size > 0 && <span>已选 {selected.size} 项</span>}
                {selected.size > 0 && bucket?.canWrite && (
                  <Button
                    variant="ghost"
                    className="bucket-quiet"
                    type="button"
                    disabled={!!task}
                    onClick={() => void remove([...selected])}
                  >
                    删除所选文件
                  </Button>
                )}
              </div>
              <nav aria-label="对象分页">
                <Button
                  variant="ghost"
                  className="bucket-button"
                  type="button"
                  disabled={index === 0 || !!task}
                  onClick={() => selectPage(index - 1)}
                >
                  上一页
                </Button>
                {(index > 0 || current.next) && <span>第 {index + 1} 页</span>}
                <Button
                  variant="ghost"
                  className="bucket-button"
                  type="button"
                  disabled={
                    (!current.next && index + 1 >= pages.length) || !!task
                  }
                  onClick={() => void forward()}
                >
                  下一页
                </Button>
              </nav>
            </div>
          )}
        </div>
        {settings && (
          <aside className="bucket-side" aria-labelledby="bucket-settings">
            <div className="bucket-side-title">
              <h2 id="bucket-settings">存储桶配置</h2>
              <Button
                variant="ghost"
                className="bucket-quiet"
                type="button"
                onClick={() => showSettings(false)}
              >
                关闭
              </Button>
            </div>
            <p className="bucket-object-title">{id}</p>
            {bucket && (
              <>
                <dl className="bucket-facts">
                  <dt>可见性</dt>
                  <dd>{bucket.private ? "私有" : "公开"}</dd>
                  <dt>文件数</dt>
                  <dd>{bucket.totalFiles}</dd>
                  <dt>大小</dt>
                  <dd>{formatSize(bucket.size)}</dd>
                </dl>
                {bucket.canManage && (
                  <div className="bucket-side-actions">
                    <Button
                      variant="ghost"
                      className="bucket-button"
                      type="button"
                      disabled={!!task}
                      onClick={() =>
                        void act("正在保存…", () =>
                          api.put(`${base}/settings`, {
                            private: !bucket.private,
                          }),
                        )
                      }
                    >
                      {bucket.private ? "改为公开" : "改为私有"}
                    </Button>
                    <Button
                      variant="ghost"
                      className="bucket-quiet"
                      type="button"
                      disabled={!!task}
                      onClick={() => void remove()}
                    >
                      删除存储桶
                    </Button>
                  </div>
                )}
              </>
            )}
          </aside>
        )}
        {!settings && inspected && (
          <ObjectDetails
            key={inspected.path}
            entry={inspected}
            url={`${detailPath(id)}/resolve/${encodePath(inspected.path)}`}
            listening={listening}
            canWrite={!!bucket?.canWrite}
            disabled={!!task}
            onListen={() => setListening((value) => !value)}
            onRemove={() => void remove([inspected.path])}
            onClose={() => {
              setInspected(null);
              setListening(false);
              requestAnimationFrame(() => returnFocus.current?.focus());
            }}
          />
        )}
      </div>
    </section>
  );
});

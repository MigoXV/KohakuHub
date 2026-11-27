import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { observer } from "mobx-react-lite";
import { ElMessageBox } from "@shared/ui";
import api from "@/utils/api";
import { useAuthStore } from "@/stores/auth";
import "@/components/pages/ResourceDirectory.css";
import "./buckets.css";

type Bucket = {
  id: string;
  private: boolean;
  size: number;
  totalFiles: number;
  canWrite?: boolean;
  canManage?: boolean;
};
type Entry = {
  type: "file" | "directory";
  path: string;
  size?: number;
  mtime?: string;
};

const encodePath = (path: string) =>
  path.split("/").map(encodeURIComponent).join("/");
const detailPath = (id: string) => `/buckets/${encodePath(id)}`;
const errorText = (error: unknown) => {
  const value = error as {
    response?: { data?: { error?: string; detail?: string } };
    message?: string;
  };
  return (
    value.response?.data?.error ||
    value.response?.data?.detail ||
    value.message ||
    "操作失败，请重试。"
  );
};

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KiB", "MiB", "GiB", "TiB"];
  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)) - 1,
    units.length - 1,
  );
  return `${(bytes / 1024 ** (index + 1)).toLocaleString("zh-CN", { maximumFractionDigits: 1 })} ${units[index]}`;
}

export const BucketsDirectory = observer(function BucketsDirectory() {
  const auth = useAuthStore();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const namespace = params.get("namespace") || "";
  const [buckets, setBuckets] = useState<Bucket[] | null>(null);
  const [name, setName] = useState("");
  const [privateBucket, setPrivateBucket] = useState(true);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setBuckets(null);
    setError("");
    api
      .get(
        namespace
          ? `/api/buckets/${encodeURIComponent(namespace)}`
          : "/api/buckets",
        { signal: controller.signal },
      )
      .then(({ data }) => setBuckets(data))
      .catch((failure) => {
        if (!controller.signal.aborted) setError(errorText(failure));
      });
    return () => controller.abort();
  }, [namespace, auth.isAuthenticated]);

  async function create(event: FormEvent) {
    event.preventDefault();
    const owner = namespace || auth.username;
    setBusy(true);
    setError("");
    try {
      await api.post(`/api${detailPath(`${owner}/${name.trim()}`)}`, {
        private: privateBucket,
      });
      navigate(detailPath(`${owner}/${name.trim()}`));
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="container-main resource-directory bucket-workspace"
      aria-labelledby="bucket-directory"
    >
      <div className="resource-directory-toolbar">
        <h1 id="bucket-directory">
          {namespace ? `${namespace} 的存储桶` : "存储桶"}
        </h1>
        {auth.isAuthenticated && !creating && (
          <div className="resource-directory-actions">
            <button
              type="button"
              className="resource-directory-create"
              onClick={() => setCreating(true)}
            >
              新建存储桶
            </button>
          </div>
        )}
      </div>
      {creating && (
        <form className="bucket-toolbar bucket-create" onSubmit={create}>
          <label>
            桶名称{" "}
            <input
              required
              maxLength={96}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={privateBucket}
              onChange={(event) => setPrivateBucket(event.target.checked)}
            />{" "}
            私有
          </label>
          <button type="submit" className="bucket-primary" disabled={busy}>
            创建
          </button>
          <button
            type="button"
            onClick={() => setCreating(false)}
            disabled={busy}
          >
            取消
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {buckets === null && !error && (
        <div className="resource-directory-state" role="status">
          正在加载存储桶…
        </div>
      )}
      {buckets?.length === 0 && (
        <div className="resource-directory-state" role="status">
          这里还没有存储桶。
        </div>
      )}
      {!!buckets?.length && (
        <div className="bucket-table">
          <table>
            <thead>
              <tr>
                <th scope="col">名称</th>
                <th scope="col">可见性</th>
                <th scope="col">文件数</th>
                <th scope="col">大小</th>
              </tr>
            </thead>
            <tbody>
              {buckets.map((bucket) => (
                <tr key={bucket.id}>
                  <td>
                    <Link to={detailPath(bucket.id)}>{bucket.id}</Link>
                  </td>
                  <td>{bucket.private ? "私有" : "公开"}</td>
                  <td>{bucket.totalFiles}</td>
                  <td>{formatSize(bucket.size)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
});

export const BucketWorkspace = observer(function BucketWorkspace() {
  const { namespace = "", name = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const auth = useAuthStore();
  const id = `${namespace}/${name}`;
  const base = `/api${detailPath(id)}`;
  const prefix = params.get("prefix") || "";
  const [bucket, setBucket] = useState<Bucket | null>(null);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [next, setNext] = useState("");
  const [error, setError] = useState("");
  const [task, setTask] = useState("");
  const [serial, refresh] = useState(0);
  const upload = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setBucket(null);
    setEntries(null);
    setError("");
    Promise.all([
      api.get(base, { signal: controller.signal }),
      api.get(`${base}/tree${prefix ? `/${encodePath(prefix)}` : ""}`, {
        signal: controller.signal,
      }),
    ])
      .then(([details, tree]) => {
        setBucket(details.data);
        setEntries(tree.data);
        setNext(tree.headers.link?.match(/<([^>]+)>;\s*rel="next"/)?.[1] || "");
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(errorText(failure));
      });
    return () => controller.abort();
  }, [base, prefix, serial, auth.isAuthenticated]);
  useEffect(() => () => upload.current?.abort(), []);

  async function act(label: string, action: () => Promise<unknown>) {
    setError("");
    setTask(label);
    try {
      await action();
      refresh((value) => value + 1);
    } catch (failure) {
      if ((failure as Error).name !== "AbortError")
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
          for (const file of list) {
            const path = prefix ? `${prefix}/${file.name}` : file.name;
            await api.put(`${base}/upload/${encodePath(path)}`, file, {
              signal: controller.signal,
              timeout: 0,
              headers: {
                "Content-Type": file.type || "application/octet-stream",
              },
            });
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

  async function remove(path?: string) {
    try {
      await ElMessageBox.confirm(
        path ? `删除 ${path}？` : `删除存储桶 ${id} 及其中的路径？`,
        "确认删除",
      );
    } catch {
      return;
    }
    await act("正在删除…", async () => {
      if (path) {
        await api.post(
          `${base}/batch`,
          `${JSON.stringify({ type: "deleteFile", path })}\n`,
          { headers: { "Content-Type": "application/x-ndjson" } },
        );
      } else {
        await api.delete(base);
        navigate(`/buckets?namespace=${encodeURIComponent(namespace)}`);
      }
    });
  }

  async function more() {
    const url = new URL(next, location.origin);
    setTask("正在加载更多文件…");
    try {
      const response = await api.get(url.pathname + url.search);
      setEntries((items) => [...(items || []), ...response.data]);
      setNext(
        response.headers.link?.match(/<([^>]+)>;\s*rel="next"/)?.[1] || "",
      );
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setTask("");
    }
  }

  return (
    <section className="bucket-workspace" aria-labelledby="bucket-name">
      <nav aria-label="存储桶路径">
        <Link to={`/buckets?namespace=${encodeURIComponent(namespace)}`}>
          {namespace} 的存储桶
        </Link>
      </nav>
      <div className="bucket-toolbar">
        <h1 id="bucket-name">{name}</h1>
        {bucket && (
          <span>
            {bucket.private ? "私有" : "公开"} · {bucket.totalFiles} 个文件 ·{" "}
            {formatSize(bucket.size)}
          </span>
        )}
      </div>
      {bucket && (
        <div className="bucket-toolbar">
          <button onClick={() => setParams({})} disabled={!prefix || !!task}>
            根目录
          </button>
          {prefix && (
            <>
              <button
                disabled={!!task}
                onClick={() =>
                  setParams({
                    prefix: prefix.split("/").slice(0, -1).join("/"),
                  })
                }
              >
                上一级
              </button>
              <span className="bucket-path">{prefix}</span>
            </>
          )}
          {bucket.canWrite && (
            <label className="bucket-upload">
              上传文件{" "}
              <input
                type="file"
                multiple
                disabled={!!task}
                onChange={(event) => {
                  void uploadFiles(event.target.files);
                  event.target.value = "";
                }}
              />
            </label>
          )}
          {upload.current && (
            <button onClick={() => upload.current?.abort()}>取消上传</button>
          )}
          {bucket.canManage && (
            <>
              <button
                disabled={!!task}
                onClick={() =>
                  act("正在保存…", () =>
                    api.put(`${base}/settings`, { private: !bucket.private }),
                  )
                }
              >
                {bucket.private ? "改为公开" : "改为私有"}
              </button>
              <button disabled={!!task} onClick={() => remove()}>
                删除存储桶
              </button>
            </>
          )}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {task && <p role="status">{task}</p>}
      {entries === null && !error && <p role="status">正在加载文件…</p>}
      {entries?.length === 0 && <p role="status">这个目录还没有文件。</p>}
      {!!entries?.length && (
        <div className="bucket-table">
          <table>
            <thead>
              <tr>
                <th scope="col">名称</th>
                <th scope="col">大小</th>
                <th scope="col">操作</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={`${entry.type}:${entry.path}`}>
                  <td>
                    {entry.type === "directory" ? (
                      <button
                        className="bucket-folder"
                        onClick={() => setParams({ prefix: entry.path })}
                      >
                        {entry.path.split("/").at(-1)}/
                      </button>
                    ) : (
                      entry.path.split("/").at(-1)
                    )}
                  </td>
                  <td>
                    {entry.size === undefined ? "—" : formatSize(entry.size)}
                  </td>
                  <td>
                    {entry.type === "file" && (
                      <div className="bucket-toolbar">
                        <a
                          href={`${detailPath(id)}/resolve/${encodePath(entry.path)}`}
                          download
                        >
                          下载
                        </a>
                        {bucket?.canWrite && (
                          <button
                            disabled={!!task}
                            onClick={() => remove(entry.path)}
                          >
                            删除
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {next && (
        <button disabled={!!task} onClick={more}>
          加载更多
        </button>
      )}
    </section>
  );
});

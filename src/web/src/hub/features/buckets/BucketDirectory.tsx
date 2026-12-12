import ResourceDirectoryFilter from "@/components/pages/ResourceDirectoryFilter";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { observer } from "mobx-react-lite";
import api from "@/utils/api";
import { useAuthStore } from "@/stores/auth";
import { detailPath, errorText, formatSize } from "./model";
import type { Bucket } from "./model";

export const BucketsDirectory = observer(function BucketsDirectory() {
  const auth = useAuthStore();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const namespace = params.get("namespace") || "";
  const [buckets, setBuckets] = useState<Bucket[] | null>(null);
  const [filter, setFilter] = useState("");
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
      .get<Bucket[]>(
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
    const id = `${namespace || auth.username}/${name.trim()}`;
    setBusy(true);
    setError("");
    try {
      await api.post(`/api${detailPath(id)}`, { private: privateBucket });
      navigate(detailPath(id));
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  const listed = buckets?.filter((bucket) =>
    bucket.id.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  return (
    <section
      className="container-main resource-directory bucket-workspace bucket-directory"
      aria-labelledby="bucket-directory"
      aria-busy={buckets === null && !error}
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
              <span className="i-carbon-add" aria-hidden="true" /> 新建存储桶
            </button>
          </div>
        )}
      </div>
      {creating && (
        <form className="bucket-create" onSubmit={create}>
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
          <button
            type="submit"
            className="bucket-button bucket-primary"
            disabled={busy || !name.trim()}
          >
            创建
          </button>
          <button
            type="button"
            className="bucket-button"
            onClick={() => setCreating(false)}
            disabled={busy}
          >
            取消
          </button>
        </form>
      )}
      <ResourceDirectoryFilter label="筛选存储桶" value={filter} onChange={setFilter} />
      {error && (
        <p className="bucket-message" role="alert">
          {error}
        </p>
      )}
      {listed?.length === 0 && (
        <div className="resource-directory-state" role="status">
          {buckets?.length ? "没有匹配的存储桶。" : "这里还没有存储桶。"}
        </div>
      )}
      {!!listed?.length && (
        <>
          <ul className="bucket-cards resource-directory-grid">
            {listed.map((bucket) => (
              <li className="bucket-card resource-directory-card" key={bucket.id}>
                <div className="bucket-card-row">
                  <Link className="bucket-card-name" to={detailPath(bucket.id)}>
                    {bucket.id}
                  </Link>
                  <Link
                    className="bucket-quiet"
                    to={`${detailPath(bucket.id)}?view=settings`}
                  >
                    查看配置
                  </Link>
                </div>
                <p>
                  {bucket.totalFiles} 个文件 · {formatSize(bucket.size)}
                </p>
                <div className="bucket-card-row bucket-card-meta">
                  <span>{bucket.private ? "私有" : "公开"}</span>
                  <Link className="bucket-quiet" to={detailPath(bucket.id)}>
                    浏览对象
                  </Link>
                </div>
              </li>
            ))}
          </ul>
          <p className="bucket-directory-count">{listed.length} 个存储桶</p>
        </>
      )}
    </section>
  );
});

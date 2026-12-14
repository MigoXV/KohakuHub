import {
  Button,
  CardAction,
  CardActions,
  CardGrid,
  Checkbox,
  Input,
  ResourceCard,
} from "@eacsu/mina-ui";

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
            <Button
              variant="primary"
              type="button"
              className="resource-directory-create"
              onClick={() => setCreating(true)}
            >
              <span className="i-carbon-add" aria-hidden="true" /> 新建存储桶
            </Button>
          </div>
        )}
      </div>
      {creating && (
        <form className="bucket-create" onSubmit={create}>
          <label>
            桶名称{" "}
            <Input
              required
              maxLength={96}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label>
            <Checkbox
              checked={privateBucket}
              onChange={(event) => setPrivateBucket(event.target.checked)}
            />{" "}
            私有
          </label>
          <Button
            variant="primary"
            type="submit"
            className="bucket-button bucket-primary"
            disabled={busy || !name.trim()}
          >
            创建
          </Button>
          <Button
            variant="ghost"
            type="button"
            className="bucket-button"
            onClick={() => setCreating(false)}
            disabled={busy}
          >
            取消
          </Button>
        </form>
      )}
      <ResourceDirectoryFilter
        label="筛选存储桶"
        value={filter}
        onChange={setFilter}
      />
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
          <CardGrid className="bucket-cards" role="list">
            {listed.map((bucket) => (
              <ResourceCard
                key={bucket.id}
                role="listitem"
                title={bucket.id}
                renderAction={(title) => (
                  <CardAction asChild>
                    <Link to={detailPath(bucket.id)}>{title}</Link>
                  </CardAction>
                )}
                meta={[bucket.totalFiles + " 个文件", formatSize(bucket.size)]}
                actions={
                  <Link
                    className="bucket-quiet"
                    to={detailPath(bucket.id) + "?view=settings"}
                  >
                    查看配置
                  </Link>
                }
                footer={
                  <>
                    <span>{bucket.private ? "私有" : "公开"}</span>
                    <CardActions>
                      <Link className="bucket-quiet" to={detailPath(bucket.id)}>
                        浏览对象
                      </Link>
                    </CardActions>
                  </>
                }
              />
            ))}
          </CardGrid>
          <p className="bucket-directory-count">{listed.length} 个存储桶</p>
        </>
      )}
    </section>
  );
});

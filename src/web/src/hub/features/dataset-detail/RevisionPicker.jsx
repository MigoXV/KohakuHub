import { useEffect, useState } from "react";
import api from "@/utils/api";

export default function RevisionPicker({
  repoType = "dataset",
  namespace,
  name,
  revision,
  onChange,
  onRefresh,
}) {
  const [refs, setRefs] = useState([]);
  useEffect(() => {
    const controller = new AbortController();
    const root = [namespace, name].map(encodeURIComponent).join("/");
    api
      .get(`/api/${repoType}s/${root}/refs`, { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) {
          setRefs(
            [...(data.branches ?? []), ...(data.tags ?? [])].map(
              (ref) => ref.name,
            ),
          );
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [repoType, namespace, name]);

  return (
    <div className="dataset-revision-controls">
      <select
        aria-label="版本"
        value={revision}
        onChange={(event) => onChange(event.target.value)}
      >
        {[...new Set([revision, "main", ...refs])].map((ref) => (
          <option key={ref}>{ref}</option>
        ))}
      </select>
      {onRefresh && (
        <button
          type="button"
          className="dataset-quiet-button"
          onClick={onRefresh}
        >
          刷新版本
        </button>
      )}
    </div>
  );
}

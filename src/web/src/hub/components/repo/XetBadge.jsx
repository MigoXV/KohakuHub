import { useEffect, useState } from "react";
import { repoAPI } from "@/utils/api";
import "./XetBadge.css";

function XetBadge({ title }) {
  return (
    <span className="repo-xet-badge" title={title}>
      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <path d="M3 3l10 10M13 3l-3.5 3.5M6.5 9.5L3 13" />
      </svg>
      Xet
    </span>
  );
}

export function FileXetBadge({ file }) {
  return file.type === "file" && file.xetHash ? (
    <XetBadge title="支持 Xet 下载" />
  ) : null;
}

function RevisionBadge({ type, namespace, name, revision }) {
  const [hasXetFiles, setHasXetFiles] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    repoAPI
      .getRevisionInfo(type, namespace, name, revision, controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted)
          setHasXetFiles(data.xetEnabled === true && data.hasXetFiles === true);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [type, namespace, name, revision]);

  return hasXetFiles ? <XetBadge title="当前版本包含 Xet 文件" /> : null;
}

export function RepositoryXetBadge({ repo, type, namespace, name, revision }) {
  if (repo?.xetEnabled !== true || (repo._source && repo._source !== "local"))
    return null;
  if (revision === "main")
    return repo.hasXetFiles === true ? (
      <XetBadge title="当前版本包含 Xet 文件" />
    ) : null;
  return (
    <RevisionBadge
      key={JSON.stringify([type, namespace, name, revision])}
      type={type}
      namespace={namespace}
      name={name}
      revision={revision}
    />
  );
}

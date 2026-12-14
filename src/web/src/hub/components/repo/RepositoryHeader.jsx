import { Button } from "@eacsu/mina-ui";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { observer } from "mobx-react-lite";
import { showMessage } from "@shared/ui";
import { useAuthStore } from "@/stores/auth";
import { likesAPI, repoAPI } from "@/utils/api";
import { copyToClipboard } from "@/utils/clipboard";
import { AddToCollection } from "@/features/collections/Collections.jsx";
import RepositoryName from "./RepositoryName";
import RepositoryAccess from "./RepositoryAccess";
import RepositoryTabs from "./RepositoryTabs";
import { RepositoryXetBadge } from "./XetBadge";
import "./RepoViewer.css";
import "@/features/dataset-detail/detail.css";

function LikeButton({ type, namespace, name, initial, authenticated }) {
  const [liked, setLiked] = useState(false);
  const [count, setCount] = useState(initial ?? 0);
  const [pending, setPending] = useState(authenticated);
  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    likesAPI
      .checkLiked(type, namespace, name)
      .then(({ data }) => {
        if (active) setLiked(Boolean(data.liked));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setPending(false);
      });
    return () => {
      active = false;
    };
  }, [type, namespace, name, authenticated]);

  async function toggle() {
    if (!authenticated) return showMessage.warning("请先登录");
    setPending(true);
    try {
      const action = liked ? likesAPI.unlike : likesAPI.like;
      const { data } = await action(type, namespace, name);
      setLiked(!liked);
      setCount(data.likes_count);
      showMessage.success(liked ? "已取消喜欢" : "已喜欢仓库");
    } catch (error) {
      showMessage.error(
        error.response?.data?.detail?.error || "更新喜欢状态失败",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <Button
      variant="ghost"
      type="button"
      disabled={pending || (type !== "dataset" && !authenticated)}
      onClick={toggle}
      className="repo-like"
      aria-label={liked ? "取消喜欢" : "喜欢仓库"}
      aria-pressed={liked}
    >
      <span
        className={liked ? "i-carbon-favorite-filled" : "i-carbon-favorite"}
      />
      {count}
    </Button>
  );
}

export const RepositoryHeader = observer(function RepositoryHeader({
  type,
  namespace,
  name,
  info,
  revision,
  namespaceLink,
  repositoryLink,
}) {
  const auth = useAuthStore();
  const id = namespace + "/" + name;
  const external = info?._source && info._source !== "local";
  async function copyId() {
    if (await copyToClipboard(id)) showMessage.success("仓库 ID 已复制");
    else showMessage.error("复制失败");
  }
  function openExternal() {
    const hf =
      info._source.toLowerCase().includes("huggingface") ||
      info._source_url.includes("huggingface.co");
    const prefix = hf && type === "model" ? "" : type + "s/";
    window.open(
      info._source_url + "/" + prefix + id,
      "_blank",
      "noopener,noreferrer",
    );
  }
  return (
    <div className="repo-identity">
      <div className="repo-name-line">
        <RepositoryName
          namespace={namespace}
          name={name}
          namespaceLink={namespaceLink}
          repositoryLink={repositoryLink}
        />
        <Button
          variant="ghost"
          type="button"
          onClick={copyId}
          aria-label="复制仓库 ID"
          className="repo-copy-id"
        >
          <span className="i-carbon-copy" aria-hidden="true" />
        </Button>
      </div>
      {info && (
        <>
          <span className="repo-visibility-label">
            {info.private ? "私有" : "公开"}
            {external && " · " + info._source}
          </span>
          <LikeButton
            key={JSON.stringify([type, id, auth.username])}
            type={type}
            namespace={namespace}
            name={name}
            initial={info.likes}
            authenticated={auth.isAuthenticated}
          />
          {!external && <AddToCollection type={type} id={id} />}
          {external ? (
            info._source_url && <Button onClick={openExternal}>查看来源</Button>
          ) : (
            <RepositoryAccess
              type={type}
              namespace={namespace}
              name={name}
              revision={revision}
              info={info}
              canCopy={type === "dataset" && !!auth.username}
            />
          )}
        </>
      )}
    </div>
  );
});

export const RepositorySubpageHeader = observer(
  function RepositorySubpageHeader({
    type,
    namespace,
    name,
    info,
    tab,
    revision = "main",
    historyRevision = "main",
  }) {
    const auth = useAuthStore();
    const navigate = useNavigate();
    const [result, setResult] = useState(null);
    const base =
      "/" + type + "s/" + [namespace, name].map(encodeURIComponent).join("/");
    const repo = info ?? (result?.base === base ? result.info : null);
    useEffect(() => {
      if (tab === "settings") return;
      let active = true;
      repoAPI
        .getInfo(type, namespace, name)
        .then(({ data }) => {
          if (active) setResult({ base, info: data });
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, [base, type, namespace, name, tab]);
    function select(id) {
      if (id === "commits")
        return navigate(
          base + "/commits/" + encodeURIComponent(historyRevision),
        );
      if (id === "files")
        return navigate(base + "/tree/" + encodeURIComponent(revision));
      const params = new URLSearchParams();
      if (id !== "card") params.set("tab", id);
      if (revision !== "main") params.set("revision", revision);
      navigate(base + (params.size ? "?" + params : ""));
    }
    return (
      <>
        <RepositoryHeader
          type={type}
          namespace={namespace}
          name={name}
          info={repo}
          revision={revision}
          repositoryLink={base}
        />
        <RepositoryTabs
          type={type}
          tab={tab}
          onTab={select}
          external={repo?._source && repo._source !== "local"}
          onSettings={
            auth.canWriteToNamespace(namespace)
              ? () => navigate(base + "/settings")
              : undefined
          }
          filesBadge={
            <RepositoryXetBadge
              type={type}
              namespace={namespace}
              name={name}
              repo={repo}
              revision={revision}
            />
          }
        />
      </>
    );
  },
);

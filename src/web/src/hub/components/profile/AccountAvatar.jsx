import { useState } from "react";
import { observer } from "mobx-react-lite";
import { useAuthStore } from "@/stores/auth";
import "./AccountAvatar.css";

function AvatarImage({ namespace, sources, loading, className }) {
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);
  const source = sources[index];

  return (
    <span className={`account-avatar ${className}`} aria-hidden="true">
      {!ready && (Array.from(namespace)[0]?.toUpperCase() || "?")}
      {source && (
        <img
          key={source}
          src={source}
          alt=""
          loading={loading}
          data-ready={ready}
          onLoad={() => setReady(true)}
          onError={() => setIndex(index + 1)}
        />
      )}
    </span>
  );
}

export default observer(function AccountAvatar({
  namespace,
  namespaceLink,
  loading,
  className = "repo-avatar",
  src,
}) {
  const auth = useAuthStore();
  const self = auth.username === namespace;
  const kind = namespaceLink?.startsWith("/organizations/")
    ? "organizations"
    : "users";
  const collections =
    namespaceLink || self ? [kind] : ["users", "organizations"];
  const query = self ? `?fallback=false&v=${auth.avatarVersion}` : "";
  const sources = collections.map(
    (collection) =>
      `/api/${collection}/${encodeURIComponent(namespace)}/avatar${query}`,
  );
  if (src) sources.unshift(src);

  return (
    <AvatarImage
      key={JSON.stringify(sources)}
      namespace={namespace}
      sources={sources}
      loading={loading}
      className={className}
    />
  );
});

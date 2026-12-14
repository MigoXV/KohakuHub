import { useState } from "react";
import { observer } from "mobx-react-lite";
import { useAuthStore } from "@/stores/auth";
import { Avatar } from "@eacsu/mina-ui";

// A namespace may belong to either a person or an organization.
function AvatarImage({ namespace, sources, loading, className, size }) {
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(
    loading !== "lazy" || typeof IntersectionObserver === "undefined",
  );
  return (
    <Avatar
      className={`account-avatar ${className}`}
      name={namespace}
      alt=""
      size={size}
      src={visible ? sources[index] : undefined}
      ref={(node) => {
        if (!node || visible) return;
        const observer = new IntersectionObserver(
          ([entry]) => {
            if (entry.isIntersecting) setVisible(true);
          },
          { rootMargin: "200px" },
        );
        observer.observe(node);
        return () => observer.disconnect();
      }}
      onErrorCapture={() => setIndex(index + 1)}
    />
  );
}

export default observer(function AccountAvatar({
  namespace,
  namespaceLink,
  loading,
  className = "repo-avatar",
  src,
  size = className === "profile-avatar"
    ? 64
    : className === "paper-account-avatar"
      ? 28
      : 24,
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
      size={size}
      loading={loading}
      className={className}
    />
  );
});

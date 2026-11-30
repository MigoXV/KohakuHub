import { useEffect, useState } from "react";
import { RouterLink } from "@shared/router";
import AccountAvatar from "@/components/profile/AccountAvatar";
import { repoAPI } from "@/utils/api";
import "./RepositoryName.css";

export default function RepositoryName({
  namespace,
  name,
  namespaceLink,
  repositoryLink,
}) {
  const [organization, setOrganization] = useState(null);
  const owner = encodeURIComponent(namespace);
  const ownerPath =
    namespaceLink ||
    (organization === namespace ? `/organizations/${owner}` : `/${owner}`);

  useEffect(() => {
    if (namespaceLink) return;
    const controller = new AbortController();
    repoAPI
      .getNamespaceType(namespace, controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted) {
          setOrganization(data.type === "org" ? namespace : null);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [namespace, namespaceLink]);

  const Element = repositoryLink ? "div" : "h1";
  return (
    <Element className="repo-qualified-name">
      <RouterLink to={ownerPath} className="repo-heading-owner">
        <AccountAvatar namespace={namespace} namespaceLink={ownerPath} />
        {namespace}
      </RouterLink>
      <span className="repo-heading-separator"> / </span>
      {repositoryLink ? (
        <RouterLink to={repositoryLink} className="repo-heading-repository">
          {name}
        </RouterLink>
      ) : (
        name
      )}
    </Element>
  );
}

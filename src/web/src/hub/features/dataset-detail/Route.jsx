import { useMemo } from "react";
import { useMatch, useParams, useSearchParams } from "react-router-dom";
import { HubLayout } from "@/layout";
import RepoViewer from "@/components/repo/RepoViewer.jsx";
import { NavigationProvider } from "@shared/router";

export default function DatasetDetailRoute() {
  const { namespace, name } = useParams();
  const [query] = useSearchParams();
  const tree = useMatch("/datasets/:namespace/:name/tree/:branch/*");
  const history = useMatch("/datasets/:namespace/:name/commits/:branch");
  const requestedTab = query.get("tab");
  const tab = tree
    ? "files"
    : history
      ? "commits"
      : ["viewer", "metadata"].includes(requestedTab)
        ? requestedTab
        : "card";
  const branch =
    tree?.params.branch ||
    history?.params.branch ||
    query.get("revision") ||
    "main";
  const session = useMemo(() => new Map(), [namespace, name]);
  if (!session.has(branch)) {
    session.set(branch, { overview: {}, viewer: {}, folders: new Map() });
    if (session.size > 12) session.delete(session.keys().next().value);
  }
  return (
    <NavigationProvider repoType="dataset" catchall="path">
      <HubLayout
        datasetDetail
        datasetReading={tab === "card" || tab === "metadata"}
      >
        <RepoViewer
          key={JSON.stringify([namespace, name])}
          repoType="dataset"
          namespace={namespace}
          name={name}
          branch={branch}
          currentPath={tree?.params["*"] || ""}
          tab={tab}
          datasetState={session.get(branch)}
          datasetSession={session}
        />
      </HubLayout>
    </NavigationProvider>
  );
}

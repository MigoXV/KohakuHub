import { useState } from "react";
import RepositoryViewer from "@/components/DatasetViewer/RepositoryViewer.jsx";

export default function DatasetViewerTab(props) {
  const [sqlOpen, setSqlOpen] = useState(false);
  const { namespace, name, branch } = props;
  return (
    <RepositoryViewer
      key={JSON.stringify([namespace, name, branch])}
      sqlOpen={sqlOpen}
      setSqlOpen={setSqlOpen}
      {...props}
    />
  );
}

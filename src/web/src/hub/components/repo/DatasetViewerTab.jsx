import RepositoryViewer from "@/components/DatasetViewer/RepositoryViewer.jsx";

export default function DatasetViewerTab(props) {
  const { namespace, name, branch } = props;
  return (
    <RepositoryViewer
      key={JSON.stringify([namespace, name, branch])}
      {...props}
    />
  );
}

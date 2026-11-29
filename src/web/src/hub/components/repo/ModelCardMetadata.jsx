import DetailedMetadataPanel from "./metadata/DetailedMetadataPanel";

const visibleFields = new Set([
  "base_model",
  "datasets",
  "language",
  "library_name",
  "license",
  "pipeline_tag",
  "tags",
  "task_categories",
]);

export default function ModelCardMetadata({ metadata }) {
  const details = Object.fromEntries(
    Object.entries(metadata).filter(([field]) => !visibleFields.has(field)),
  );
  if (metadata.license && (details.license_name || details.license_link)) {
    details.license = metadata.license;
  }
  if (Object.keys(details).length === 0) return null;

  return (
    <details className="repo-card-metadata">
      <summary>详细元数据</summary>
      <DetailedMetadataPanel metadata={details} repoType="model" />
    </details>
  );
}

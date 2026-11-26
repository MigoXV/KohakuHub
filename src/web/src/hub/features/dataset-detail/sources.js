const formats = new Set(["parquet", "csv", "tsv", "json", "jsonl", "ndjson"]);

export function datasetSources(data) {
  const available = [...(data.preview_files ?? [])];
  if (
    data.suggested_file &&
    !available.some((file) => file.path === data.suggested_file.path)
  ) {
    available.push(data.suggested_file);
  }
  const files = new Map(
    available
      .filter((file) => !file.directory && formats.has(file.format))
      .map((file) => [file.path, file]),
  );
  const subsets = (data.preview_subsets ?? [])
    .map((subset) => ({
      ...subset,
      splits: subset.splits
        .map((split) => ({
          ...split,
          files: split.files.filter((path) => files.has(path)),
        }))
        .filter((split) => split.files.length),
    }))
    .filter((subset) => subset.splits.length);
  const fallback =
    files.get(data.suggested_file?.path) ?? files.values().next().value;
  return { files, subsets, fallback };
}

export function selectDatasetSource(sources, preferred) {
  const subset =
    sources.subsets.find(({ name }) => name === preferred?.subset) ??
    sources.subsets[0];
  if (!subset) return { selection: null, file: sources.fallback };
  const split =
    subset.splits.find(({ name }) => name === preferred?.split) ??
    subset.splits[0];
  return {
    selection: { subset, split },
    file: sources.files.get(split.files[0]),
  };
}

export function exactPreviewCount(result, splitFiles, file, offset) {
  if (!result) return null;
  if (splitFiles.length <= 1) return result.total_rows;
  return !result.has_more && splitFiles.at(-1) === file?.path
    ? offset + result.rows.length
    : null;
}

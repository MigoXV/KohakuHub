import { getLicenseName } from "@/utils/metadata-helpers";
import { parseTags } from "@/utils/tag-parser";

const taskLabels = new Map([
  ["text-generation", "文本生成"],
  ["feature-extraction", "特征提取"],
  ["image-classification", "图像分类"],
]);

const tagIcons = {
  task: "i-carbon-task",
  library: "i-carbon-machine-learning",
  format: "i-carbon-layers",
  license: "i-carbon-license",
};

function strings(value) {
  return [value]
    .flat()
    .filter((item) => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
}

export default function RepositoryTags({ metadata, info, hasSafetensors }) {
  const allTags = [...strings(info?.tags), ...strings(metadata.tags)];
  const valuesFor = (kind) =>
    allTags
      .filter((tag) => tag.startsWith(kind + ":"))
      .map((tag) => tag.slice(kind.length + 1));

  const tags = new Map();
  const add = (value, label, kind) => {
    const id = value.toLowerCase();
    if (id && !tags.has(id)) {
      tags.set(id, { label: typeof label === "string" ? label : value, kind });
    }
  };
  const tasks = [
    ...strings(metadata.pipeline_tag ?? info?.pipeline_tag),
    ...strings(metadata.task_categories),
    ...valuesFor("pipeline"),
    ...valuesFor("task_categories"),
  ];
  tasks.forEach((task) => add(task, taskLabels.get(task), "task"));
  const libraries = [
    ...strings(metadata.library_name ?? info?.library_name),
    ...valuesFor("library"),
  ];
  libraries.forEach((library) =>
    add(
      library,
      library === "transformers" ? "Transformers" : undefined,
      "library",
    ),
  );
  if (hasSafetensors) add("safetensors", "Safetensors", "format");
  valuesFor("format").forEach((format) =>
    add(
      format,
      format.toLowerCase() === "safetensors" ? "Safetensors" : undefined,
      "format",
    ),
  );
  const licenses = strings(metadata.license);
  (licenses.length ? licenses : valuesFor("license")).forEach((license) =>
    add(license, getLicenseName(license), "license"),
  );
  parseTags(allTags).cleanTags.forEach((tag) => {
    if (tag.toLowerCase() === "safetensors") add(tag, "Safetensors", "format");
    else add(tag);
  });

  return (
    tags.size > 0 && (
      <ul className="repo-tags" role="list" aria-label="仓库标签">
        {Array.from(tags, ([id, { label, kind }]) => (
          <li key={id} data-kind={kind}>
            {kind && (
              <span
                className={`repo-tag-icon ${tagIcons[kind]}`}
                aria-hidden="true"
              />
            )}
            <span>{label}</span>
          </li>
        ))}
      </ul>
    )
  );
}

import { labelFor } from "@/utils/repository-labels";
import { parseTags } from "@/utils/tag-parser";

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

export function repositoryTags({ metadata, info, hasSafetensors }) {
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
  tasks.forEach((task) => add(task, labelFor("task", task), "task"));
  const libraries = [
    ...strings(metadata.library_name ?? info?.library_name),
    ...valuesFor("library"),
  ];
  libraries.forEach((library) =>
    add(library, labelFor("library", library), "library"),
  );
  if (hasSafetensors) add("safetensors", "Safetensors", "format");
  valuesFor("format").forEach((format) =>
    add(format, labelFor("format", format), "format"),
  );
  const licenses = strings(metadata.license);
  (licenses.length ? licenses : valuesFor("license")).forEach((license) =>
    add(license, labelFor("license", license), "license"),
  );
  parseTags(allTags).cleanTags.forEach((tag) => {
    if (tag.toLowerCase() === "safetensors") add(tag, "Safetensors", "format");
    else add(tag);
  });

  return tags;
}

export default function RepositoryTags(props) {
  const tags = repositoryTags(props);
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

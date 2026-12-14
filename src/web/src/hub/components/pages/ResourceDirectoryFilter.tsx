import { SearchInput } from "@eacsu/mina-ui";
export default function ResourceDirectoryFilter({
  value,
  onChange,
  label,
  scope,
}: {
  value: string;
  onChange: (_value: string) => void;
  label: string;
  scope?: string;
}) {
  return (
    <SearchInput className="resource-directory-filter"
        aria-label={scope || label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />

  );
}

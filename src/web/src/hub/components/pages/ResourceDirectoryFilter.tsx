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
    <label className="resource-directory-filter">
      <span className="i-carbon-search" aria-hidden="true" />
      <input
        type="search"
        aria-label={scope || label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

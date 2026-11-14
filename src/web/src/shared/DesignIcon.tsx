const assets = {
  search: ["68dfe", "4c46a"],
  theme: ["b2312", "8da0c"],
  download: ["ad0c8", "f1a73"],
  like: ["6cdae", "7052a"],
} as const;

/** Original Figma vectors keep their exported intrinsic dimensions. */
export function DesignIcon({ name }: { name: keyof typeof assets }) {
  const [light, dark] = assets[name];
  return (
    <span className={`design-icon design-icon-${name}`} aria-hidden="true">
      <img
        className="design-icon-light"
        src={`/images/figma/${light}.svg`}
        alt=""
      />
      <img
        className="design-icon-dark"
        src={`/images/figma/${dark}.svg`}
        alt=""
      />
    </span>
  );
}

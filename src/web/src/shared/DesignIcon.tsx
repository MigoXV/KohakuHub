import "./styles/design-icon.css";

const assets = {
  brand: ["logo-square", "logo-square-dark"],
  search: ["figma/68dfe", "figma/4c46a"],
  theme: ["figma/b2312", "figma/8da0c"],
  download: ["figma/ad0c8", "figma/f1a73"],
  like: ["figma/6cdae", "figma/7052a"],
  text: ["figma/b74a8", "figma/66597"],
  embedding: ["figma/fe795", "figma/24eb3"],
  image: ["figma/97fe0", "figma/6d7c0"],
  resultDownload: ["figma/62744", "figma/74b36"],
  resultLike: ["figma/4732a", "figma/a20ad"],
  arrow: ["figma/f2e1e", "figma/6540c"],
  model: ["figma/bc076", "figma/50cef"],
  mobileDownload: ["figma/f5e7f", "figma/69625"],
  mobileLike: ["figma/749b7", "figma/62ffe"],
  clone: ["figma/6bb95", "figma/0b6d3"],
} as const;

/** Original Figma vectors keep their exported intrinsic dimensions. */
export function DesignIcon({ name }: { name: keyof typeof assets }) {
  const [light, dark] = assets[name];
  const version = name === "brand" ? "?v=4" : "";
  return (
    <span className={`design-icon design-icon-${name}`} aria-hidden="true">
      <img
        className="design-icon-light"
        src={`/images/${light}.svg${version}`}
        alt=""
      />
      <img
        className="design-icon-dark"
        src={`/images/${dark}.svg${version}`}
        alt=""
      />
    </span>
  );
}

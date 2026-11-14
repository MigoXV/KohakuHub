const assets = {
  search: ["68dfe", "4c46a"],
  theme: ["b2312", "8da0c"],
  download: ["ad0c8", "f1a73"],
  like: ["6cdae", "7052a"],
  text: ["b74a8", "66597"],
  embedding: ["fe795", "24eb3"],
  image: ["97fe0", "6d7c0"],
  resultDownload: ["62744", "74b36"],
  resultLike: ["4732a", "a20ad"],
  arrow: ["f2e1e", "6540c"],
  model: ["bc076", "50cef"],
  mobileDownload: ["f5e7f", "69625"],
  mobileLike: ["749b7", "62ffe"],
  clone: ["6bb95", "0b6d3"],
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

import { useLayoutEffect, useRef } from "react";

export default function DatasetReadingSurface({
  overview = false,
  memory,
  loading,
  children,
}) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    if (!memory || loading) return;
    const main = ref.current?.closest(".hub-main--dataset-reading");
    if (!main) return;

    const desktop = matchMedia("(min-width: 900px)");
    const restore = () => {
      const top = memory.readingScroll ?? 0;
      if (desktop.matches) main.scrollTop = top;
      else window.scrollTo(0, top);
    };
    const remember = (event) => {
      if (event.currentTarget === (desktop.matches ? main : window))
        memory.readingScroll = desktop.matches
          ? main.scrollTop
          : window.scrollY;
    };
    restore();
    main.addEventListener("scroll", remember, { passive: true });
    window.addEventListener("scroll", remember, { passive: true });
    desktop.addEventListener("change", restore);
    return () => {
      main.removeEventListener("scroll", remember);
      window.removeEventListener("scroll", remember);
      desktop.removeEventListener("change", restore);
    };
  }, [memory, loading]);

  return (
    <div
      className={
        overview
          ? "repo-reading-surface dataset-overview-reading"
          : "repo-reading-surface"
      }
      role={overview ? "region" : undefined}
      aria-label={overview ? "数据集概览内容" : undefined}
      ref={ref}
    >
      {children}
    </div>
  );
}

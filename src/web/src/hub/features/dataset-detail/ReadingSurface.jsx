import { useLayoutEffect, useRef } from "react";

export default function DatasetReadingSurface({
  overview = false,
  memory,
  loading,
  children,
}) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    if (memory && !loading && ref.current)
      ref.current.scrollTop = memory.readingScroll ?? 0;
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
      tabIndex={overview ? 0 : undefined}
      ref={ref}
      onScroll={
        memory
          ? (event) => {
              if (!loading)
                memory.readingScroll = event.currentTarget.scrollTop;
            }
          : undefined
      }
    >
      {children}
    </div>
  );
}

import { useRef } from "react";

const MAX_WIDTH = 1600;
const KEY_STEP = 16;

export default function DatasetColumnResize({
  column,
  index,
  minWidth,
  width,
  onResize,
}) {
  const drag = useRef(null);
  const readWidths = (handle) =>
    Array.from(
      handle.closest("tr").cells,
      (cell) => cell.getBoundingClientRect().width,
    );

  function resize(widths, delta) {
    const initial = widths[index];
    const next = Math.max(minWidth, Math.min(MAX_WIDTH, initial + delta));
    const updated = widths.slice();
    updated[index] = next;
    onResize(updated);
  }

  return (
    <span
      className="dataset-column-resize"
      role="separator"
      aria-orientation="vertical"
      aria-label={`调整 ${column} 列宽`}
      aria-valuemin={minWidth}
      aria-valuemax={MAX_WIDTH}
      aria-valuenow={width == null ? undefined : Math.round(width)}
      title="拖动或按左右方向键调整列宽"
      tabIndex={0}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        event.preventDefault();
        drag.current = {
          start: event.clientX,
          widths: readWidths(event.currentTarget),
        };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (
          !drag.current ||
          !event.currentTarget.hasPointerCapture(event.pointerId)
        )
          return;
        const { start, widths } = drag.current;
        resize(widths, event.clientX - start);
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        resize(
          readWidths(event.currentTarget),
          event.key === "ArrowLeft" ? -KEY_STEP : KEY_STEP,
        );
      }}
    />
  );
}

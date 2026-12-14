import {
  autoUpdate,
  computePosition,
  flip,
  offset,
  shift,
  size,
} from "@floating-ui/dom";
import {
  useLayoutEffect,
  useRef,
  type RefObject,
  type HTMLAttributes,
} from "react";
import "./styles/overlays.css";

// Keep the panel in its trigger's focus and theme subtree. Fixed positioning
// lets it escape scroll containers without creating a second dialog focus trap.
export function AnchoredPanel({
  align = "end",
  panelRef,
  matchWidth,
  className = "",
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  panelRef?: RefObject<HTMLDivElement | null>;
  align?: "start" | "end";
  matchWidth?: boolean;
}) {
  const fallbackRef = useRef<HTMLDivElement>(null);
  const ref = panelRef ?? fallbackRef;
  useLayoutEffect(() => {
    if (props.hidden) return;
    const panel = ref.current!;
    const anchor = panel.parentElement!;
    let version = 0;
    const stop = autoUpdate(anchor, panel, async () => {
      const current = ++version;
      const point = await computePosition(anchor, panel, {
        strategy: "fixed",
        placement: `bottom-${align}`,
        middleware: [
          offset(6),
          flip({ padding: 12 }),
          shift({ padding: 12 }),
          size({
            padding: 12,
            apply({ availableHeight, availableWidth, rects }) {
              panel.style.maxHeight = Math.max(0, availableHeight) + "px";
              panel.style.maxWidth = Math.max(0, availableWidth) + "px";
              if (matchWidth)
                panel.style.minWidth =
                  Math.min(rects.reference.width, availableWidth) + "px";
            },
          }),
        ],
      });
      if (current === version)
        Object.assign(panel.style, {
          left: point.x + "px",
          top: point.y + "px",
          visibility: "visible",
        });
    });
    return () => {
      version++;
      stop();
    };
  }, [align, matchWidth, props.hidden, ref]);
  return <div ref={ref} className={`hub-floating ${className}`} {...props} />;
}

// Keep the content mounted so a command can own a portalled dialog after the
// action list closes. Only the visible list observes its anchor.
export function ActionPanel({
  open,
  onDismiss,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  open: boolean;
  onDismiss: () => void;
  align?: "start" | "end";
}) {
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const host = panel.current!;
    const trigger = host.previousElementSibling as HTMLButtonElement;
    const actions = () => [
      ...host.querySelectorAll<HTMLElement>("button:enabled,a[href]"),
    ];
    actions()[0]?.focus({ preventScroll: true });
    function outside(event: Event) {
      if (
        !host.contains(event.target as Node) &&
        !trigger.contains(event.target as Node)
      )
        dismiss.current();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);
  function close() {
    (panel.current?.previousElementSibling as HTMLElement)?.focus({
      preventScroll: true,
    });
    dismiss.current();
  }
  return (
    <AnchoredPanel
      {...props}
      panelRef={panel}
      hidden={!open}
      onClick={(event) => {
        if (
          event.currentTarget.contains(event.target as Node) &&
          (event.target as Element).closest("button:enabled,a[href]")
        )
          close();
      }}
      onKeyDown={(event) => {
        if (!open || !event.currentTarget.contains(event.target as Node))
          return;
        if (event.key === "Escape") {
          event.stopPropagation();
          event.preventDefault();
          close();
        }
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          const actions = [
            ...event.currentTarget.querySelectorAll<HTMLElement>(
              "button:enabled,a[href]",
            ),
          ];
          const index = actions.indexOf(document.activeElement as HTMLElement);
          actions[
            (index + (event.key === "ArrowDown" ? 1 : -1) + actions.length) %
              actions.length
          ]?.focus();
        }
      }}
    />
  );
}

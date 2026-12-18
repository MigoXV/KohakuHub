import { useHref, useNavigate } from "react-router-dom";
import type { MouseEvent, ReactNode } from "react";

// Mina's grouped navigation and content rows expose href, without a Link slot.
// React bubbles clicks from the mobile portal through this boundary as well.
export function RouterLinks({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const base = useHref("/").replace(/\/$/, "");

  function follow(event: MouseEvent<HTMLDivElement>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const link =
      event.target instanceof Element
        ? event.target.closest<HTMLAnchorElement>("a[href]")
        : null;
    if (
      !link ||
      link.hasAttribute("download") ||
      (link.target && link.target !== "_self") ||
      link.origin !== window.location.origin ||
      !link.pathname.startsWith(base + "/")
    )
      return;
    event.preventDefault();
    navigate(link.pathname.slice(base.length) + link.search + link.hash);
  }

  return <div onClick={follow}>{children}</div>;
}

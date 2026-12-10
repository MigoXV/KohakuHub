import { useEffect, useId, useState } from "react";
import type { ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { observer } from "mobx-react-lite";
import { DesignIcon } from "./DesignIcon";
import { useThemeStore } from "./theme";
import { ElDialog } from "./ui";
import "./styles/top-bar.css";

type NavigationItem = {
  label: string;
  to: string;
  external?: boolean;
  icon?: string;
};

type Props = {
  brand: ReactNode;
  label: string;
  mobileLabel?: string;
  items: NavigationItem[];
  search: {
    label: string;
    run: () => void;
    showLabel?: boolean;
    submit?: (_query: string) => void;
  };
  desktopActions?: ReactNode;
  mobileActions?: (_closeMenu: () => void) => ReactNode;
  mobileFooter?: (_closeMenu: () => void) => ReactNode;
};

export const PaperTopBar = observer(function PaperTopBar({
  brand,
  label,
  mobileLabel = label,
  items,
  search,
  desktopActions,
  mobileActions,
  mobileFooter,
}: Props) {
  const theme = useThemeStore();
  const { key } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const closeMenu = () => setMenuOpen(false);

  useEffect(() => setMenuOpen(false), [key]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1100px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setMenuOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  function navLinks(mobile = false) {
    return items.map((item) => {
      const content = (
        <>
          {item.icon && (
            <span
              className={`paper-nav-icon ${item.icon}`}
              aria-hidden="true"
            />
          )}
          {item.label}
        </>
      );
      return item.external ? (
        <a
          key={item.to}
          className={mobile ? undefined : "paper-nav-link"}
          href={item.to}
          target="_blank"
          rel="noreferrer"
          onClick={mobile ? closeMenu : undefined}
        >
          {content}
        </a>
      ) : (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === "/"}
          className={mobile ? undefined : "paper-nav-link"}
          onClick={mobile ? closeMenu : undefined}
        >
          {content}
        </NavLink>
      );
    });
  }

  const themeLabel = theme.isDark ? "切换白垣浅色主题" : "切换苍渊深色主题";
  const submitSearch = search.submit;

  return (
    <>
      <header
        className={`paper-header${submitSearch ? " paper-header--inline-search" : ""}`}
      >
        {brand}
        {submitSearch && (
          <form
            role="search"
            className="paper-inline-search"
            onSubmit={(event) => {
              event.preventDefault();
              const query = new FormData(event.currentTarget).get("search");
              if (typeof query === "string" && query.trim())
                submitSearch(query.trim());
            }}
          >
            <DesignIcon name="search" />
            <input
              type="search"
              name="search"
              aria-label={search.label}
              placeholder={search.label}
              enterKeyHint="search"
            />
          </form>
        )}
        <nav className="paper-nav" aria-label={label}>
          {navLinks()}
        </nav>
        <div className="paper-header-actions">
          {!submitSearch && (
            <button
              type="button"
              className="paper-action desktop-action"
              aria-label={search.label}
              onClick={search.run}
            >
              <DesignIcon name="search" />
              {search.showLabel && <span>{search.label}</span>}
            </button>
          )}
          <button
            type="button"
            className="paper-action"
            onClick={() => theme.toggle()}
            aria-label={themeLabel}
            title={themeLabel}
          >
            <DesignIcon name="theme" />
          </button>
          {desktopActions && (
            <div className="desktop-action">{desktopActions}</div>
          )}
          <button
            type="button"
            className="paper-action mobile-menu-trigger"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            aria-controls={menuOpen ? menuId : undefined}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            菜单
          </button>
        </div>
      </header>
      <ElDialog
        title="菜单"
        className="paper-mobile-menu"
        presentation="mobile-navigation"
        modelValue={menuOpen}
        onUpdateModelValue={closeMenu}
        slots={
          mobileFooter ? { footer: () => mobileFooter(closeMenu) } : undefined
        }
      >
        <nav
          id={menuId}
          aria-label={mobileLabel}
          className="paper-mobile-links"
        >
          {!submitSearch && (
            <button
              type="button"
              className="paper-mobile-search"
              onClick={() => {
                closeMenu();
                search.run();
              }}
            >
              <DesignIcon name="search" />
              {search.label}
            </button>
          )}
          {navLinks(true)}
          {mobileActions?.(closeMenu)}
        </nav>
      </ElDialog>
    </>
  );
});

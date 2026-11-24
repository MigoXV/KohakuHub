import { RouterLink } from "./router";
import "./styles/paper-breadcrumb.css";

export function PaperBreadcrumb({ label, items }) {
  return (
    <nav className="paper-breadcrumb" aria-label={label}>
      <ol role="list">
        {items.map(({ label: name, to, onClick }, index) => {
          const current = index === items.length - 1;
          return (
            <li key={index}>
              {current ? (
                <span aria-current="page" title={name}>
                  {name}
                </span>
              ) : to ? (
                <RouterLink to={to} title={name}>
                  {name}
                </RouterLink>
              ) : (
                <button type="button" onClick={onClick} title={name}>
                  {name}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

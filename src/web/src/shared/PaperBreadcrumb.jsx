import { Button } from "@eacsu/mina-ui";
import { RouterLink } from "./router";
import "./styles/breadcrumb-steps.css";
import "./styles/paper-breadcrumb.css";

export function PaperBreadcrumb({ label, items }) {
  return (
    <nav className="paper-breadcrumb" aria-label={label}>
      <ol className="breadcrumb-steps" role="list">
        {items.map(({ label: name, to, onClick, icon }, index) => {
          const current = index === items.length - 1;
          return (
            <li className="breadcrumb-step" key={index}>
              {current ? (
                <span aria-current="page" title={name}>
                  {name}
                </span>
              ) : to ? (
                <RouterLink to={to} title={name}>
                  {icon ? (
                    <>
                      {icon}
                      <span>{name}</span>
                    </>
                  ) : (
                    name
                  )}
                </RouterLink>
              ) : (
                <Button
                  variant="ghost"
                  type="button"
                  onClick={onClick}
                  title={name}
                >
                  {name}
                </Button>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

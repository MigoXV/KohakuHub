import { Breadcrumb } from "@eacsu/mina-ui";
import { RouterLinks } from "./RouterLinks";
export function PaperBreadcrumb({ label, items }) {
  return (
    <RouterLinks>
      <Breadcrumb
        aria-label={label}
        items={items.map(({ label, to, onClick }) =>
          to ? { label, href: to } : { label, onSelect: onClick },
        )}
      />
    </RouterLinks>
  );
}

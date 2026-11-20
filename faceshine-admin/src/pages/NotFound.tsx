import { Link } from "react-router-dom";
import { Icon } from "../ui/Icon";
import { buttonClass } from "../ui/buttonStyles";
import { Card, EmptyState } from "../ui/primitives";

export default function NotFound() {
  return (
    <Card lit hero className="mx-auto mt-6 max-w-xl">
      <div className="label-caps pt-6 text-center text-fg-subtle" aria-hidden>
        Error 404
      </div>
      <EmptyState
        icon="search"
        title="Page not found"
        description="This address doesn’t match any admin page. Use the menu, or press Ctrl K to jump to one."
        action={
          <Link to="/" className={buttonClass("secondary")}>
            <Icon name="chevronLeft" size={15} /> Back to dashboard
          </Link>
        }
      />
    </Card>
  );
}

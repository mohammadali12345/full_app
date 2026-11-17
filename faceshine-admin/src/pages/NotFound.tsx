import { Link } from "react-router-dom";
import { Card, EmptyState } from "../ui/primitives";

export default function NotFound() {
  return (
    <Card>
      <EmptyState
        icon="search"
        title="Page not found"
        description="This address doesn’t match any admin page."
        action={
          <Link to="/" className="text-[13.5px] font-medium text-ink-900 underline underline-offset-4">
            Back to dashboard
          </Link>
        }
      />
    </Card>
  );
}

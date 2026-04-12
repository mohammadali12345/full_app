/**
 * UI-only role hints from localStorage. This does NOT grant access to data:
 * every `/admin/*` API call is still protected by JWT + server-side `adminOnly`
 * (role === ADMIN) on the backend.
 */
import type { ReactNode } from "react";

type Role = "owner" | "manager" | "support";

const getRole = (): Role | null => {
    try {
        const raw = localStorage.getItem("role");
        return (raw as Role) ?? null;
    } catch {
        return null;
    }
};

export default function RoleGate({ allow, children }: { allow: Role[]; children: ReactNode }) {
    const role = getRole();
    if (!role) return null;
    return allow.includes(role) ? <>{children}</> : null;
}

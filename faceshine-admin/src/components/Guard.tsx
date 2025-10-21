    // src/components/Guard.tsx
    import { Navigate } from "react-router-dom";
    import type { ReactElement } from "react";
    import { TOKEN_KEY } from "../api/client";

    export default function Guard({ children }: { children: ReactElement }): ReactElement {
    const t = localStorage.getItem(TOKEN_KEY);
    return t ? children : <Navigate to="/login" replace />;
    }

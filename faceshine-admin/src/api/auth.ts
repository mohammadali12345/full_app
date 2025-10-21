    // src/api/auth.ts
    import api from "./client";

    export type LoginResponse = {
    token: string;
    };

    export async function login(email: string, password: string): Promise<LoginResponse> {
    return api.post<LoginResponse>("/auth/login", { email, password }).then((r) => r.data);
    }

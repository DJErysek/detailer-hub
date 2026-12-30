// Keeps track of who is logged in and shares it with every page.
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, NetworkError, setSessionLostHandler, type SessionUser, type User } from "./api";

type AuthState = {
  user: SessionUser | null;
  loading: boolean;
  setUser: (user: SessionUser | null) => void;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setSessionLostHandler(() => setUser(null));
    // Who is logged in? Without a connection we don't know yet – then we keep
    // asking (the app is blocked meanwhile) instead of showing the login screen.
    let timer: ReturnType<typeof setTimeout>;
    const check = () =>
      api<SessionUser>("/auth/me")
        .then((me) => {
          setUser(me);
          setLoading(false);
        })
        .catch((error) => {
          if (error instanceof NetworkError) {
            timer = setTimeout(check, 3000);
            return;
          }
          setUser(null);
          setLoading(false);
        });
    check();
    return () => clearTimeout(timer);
  }, []);

  async function logout() {
    await api("/auth/logout", { method: "POST" });
    setUser(null);
  }

  return <AuthContext.Provider value={{ user, loading, setUser, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

// Can the logged-in person do this? Used to hide buttons they cannot use.
// (The server checks again – hiding a button is only for convenience.)
export function useCan() {
  const { user } = useAuth();
  return (permission: string) => Boolean(user?.permissions.includes(permission));
}

export function fullName(user: Pick<User, "firstName" | "lastName">) {
  return `${user.firstName} ${user.lastName}`.trim();
}

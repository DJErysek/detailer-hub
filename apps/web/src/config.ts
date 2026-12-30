// Settings from the server that the app needs before anyone logs in
// (GET /api/config). Asked once and shared by every screen.
import { useEffect, useState } from "react";

export type AppConfig = { demo: boolean; demoShareToken: string | null };

let request: Promise<AppConfig> | null = null;
function loadConfig() {
  request ??= fetch("/api/config")
    .then((res) => (res.ok ? (res.json() as Promise<AppConfig>) : Promise.reject()))
    .catch(() => {
      request = null; // try again next time
      return { demo: false, demoShareToken: null };
    });
  return request;
}

export function useAppConfig() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  useEffect(() => {
    let active = true;
    loadConfig().then((c) => active && setConfig(c));
    return () => {
      active = false;
    };
  }, []);
  return config;
}

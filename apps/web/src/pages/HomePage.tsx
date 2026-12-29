import { useTranslation } from "react-i18next";
import { useAuth } from "../auth";

export function HomePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  if (!user) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{t("home.hello", { name: user.firstName })}</h1>
        <p className="mt-2 text-muted">{t("home.soon")}</p>
      </div>

      {/* What this person may do – comes from their role. */}
      <section className="card max-w-xl">
        <p className="text-sm text-muted">{t("home.yourRole")}</p>
        <p className="mb-4 font-semibold">{user.isOwner ? t("roles.owner") : user.roleName}</p>
        <p className="mb-2 text-sm text-muted">{t("home.youCan")}</p>
        {user.permissions.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {user.permissions.map((p) => (
              <li key={p} className="rounded-full border border-border px-3 py-1 text-xs">
                {t(`permissions.${p}`)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm">{t("home.noPermissions")}</p>
        )}
      </section>
    </div>
  );
}

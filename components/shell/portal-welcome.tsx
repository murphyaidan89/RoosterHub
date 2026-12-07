import { getSessionUser } from "@/lib/auth/session";
import { formatLongDate, greeting } from "@/lib/dates";

/** Greeting at the top of each portal's first page. */
export async function PortalWelcome() {
  const user = await getSessionUser();
  if (!user) return null;
  const now = new Date();
  return (
    <div className="mb-10 flex flex-col gap-1 border-b pb-8">
      <span className="text-sm text-muted-foreground">{formatLongDate(now)}</span>
      <p className="text-xl font-semibold tracking-tight" data-testid="greeting">
        {greeting(now)}, {user.fullName.split(" ")[0]}.
      </p>
      {user.company && <p className="text-sm text-muted-foreground">{user.company}</p>}
    </div>
  );
}

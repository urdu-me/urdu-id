import { AppShell } from "@/components/app-shell";
import { requireMember } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireMember();
  return (
    <AppShell
      user={{ name: ctx.userName, email: ctx.userEmail }}
      role={ctx.membership.role}
      orgName={ctx.organization.name}
    >
      {children}
    </AppShell>
  );
}

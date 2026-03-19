import { DashboardShell } from "@/components/dashboard-shell";
import { requireUser } from "@/lib/auth";
import { getWorkspaceContext } from "@/lib/workspaces";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await requireUser();
  const workspaceContext = await getWorkspaceContext(user);

  return (
    <DashboardShell user={user} workspaceContext={workspaceContext}>
      {children}
    </DashboardShell>
  );
}

import { requireUser } from "@/lib/auth";
import { jsonOk } from "@/lib/http";
import { getWorkspaceContext } from "@/lib/workspaces";

export async function GET() {
  const user = await requireUser();
  const workspaceContext = await getWorkspaceContext(user);

  return jsonOk({
    workspaces: workspaceContext.accessibleWorkspaces,
    activeWorkspaceId: workspaceContext.activeWorkspaceId,
    activeWorkspaceValue: workspaceContext.activeWorkspaceValue,
    mode: workspaceContext.mode,
    canManageMembers: workspaceContext.canManageMembers,
    canManageWorkspaces: workspaceContext.canManageWorkspaces,
  });
}

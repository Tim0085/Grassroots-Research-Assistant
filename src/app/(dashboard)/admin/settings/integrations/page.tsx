import { IntegrationSettingsForm } from "@/components/integration-settings-form";
import { requireAdmin } from "@/lib/auth";
import { listIntegrationSettings } from "@/lib/integrations";

export default async function AdminIntegrationsPage() {
  await requireAdmin();
  const integrations = await listIntegrationSettings();

  return <IntegrationSettingsForm initialIntegrations={integrations} />;
}
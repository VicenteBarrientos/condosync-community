import { PageHeader } from "@/components/ui/page-header";
import { FirmaAdminForm } from "@/components/cuenta/firma-admin-form";
import { prefsFirmaAdmin } from "@/lib/firma-admin";
import { requireUser } from "@/lib/session";

export default async function CuentaPage() {
  const user = await requireUser();
  const prefs = await prefsFirmaAdmin(user.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mi cuenta"
        subtitle="Firma del administrador y preferencias de colillas."
        backHref="/edificios"
        backLabel="Volver al dashboard"
      />
      <FirmaAdminForm
        firmaUrl={prefs.firmaUrl ? `/api/firmas/${user.id}` : null}
        firmaAutoColilla={prefs.firmaAutoColilla}
        esDemo={user.esDemo}
      />
    </div>
  );
}

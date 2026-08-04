import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { getCondominioParaComunicado, getComunicadosCondominio } from "@/lib/data";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { formatFecha } from "@/lib/utils";

export const metadata: Metadata = { title: "Comunicados — CondoSync" };

export default async function ComunicadosPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const condominio = await getCondominioParaComunicado(id, user.id);
  if (!condominio) notFound();

  const comunicados = await getComunicadosCondominio(id, user.id);

  return (
    <>
      <PageHeader
        title="Comunicados"
        subtitle={condominio.nombre}
        backHref={`/edificios/${id}`}
        backLabel={condominio.nombre}
        action={
          <Link href={`/edificios/${id}/comunicados/nuevo`} className={buttonVariants({ size: "sm" })}>
            + Nuevo comunicado
          </Link>
        }
      />

      {comunicados.length === 0 ? (
        <EmptyState
          icon="📢"
          title="Sin comunicados todavía"
          description="Avisa a uno, varios o todos los vecinos sobre novedades del edificio."
          action={
            <Link href={`/edificios/${id}/comunicados/nuevo`} className={buttonVariants({ size: "sm" })}>
              + Crear el primero
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {comunicados.map((c) => (
            <Link key={c.id} href={`/edificios/${id}/comunicados/${c.id}`} prefetch={false}>
              <Card className="transition hover:border-blue-300 hover:shadow-sm">
                <CardBody className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-900">{c.titulo}</p>
                      <p className="mt-1 line-clamp-2 text-sm text-gray-500">{c.mensaje}</p>
                    </div>
                    <span className="shrink-0 text-xs text-gray-400">{formatFecha(c.createdAt)}</span>
                  </div>
                  <p className="mt-2 text-xs text-gray-400">
                    {c.paraTodos ? "Para todos los vecinos" : `Para ${c._count.unidades} unidad(es)`}
                  </p>
                </CardBody>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

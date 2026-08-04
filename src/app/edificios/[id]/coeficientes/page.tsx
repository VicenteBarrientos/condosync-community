import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { getCondominioCoeficientes } from "@/lib/data";
import { asegurarEsquemaDefault } from "@/lib/calculo-cobros";
import { valorAPorcentaje } from "@/lib/calculo";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { EsquemaEditor, type UnidadCoef } from "@/components/coeficientes/esquema-editor";
import { NuevoEsquemaForm } from "@/components/coeficientes/nuevo-esquema-form";
import { FondoReservaForm } from "@/components/coeficientes/fondo-reserva-form";

export const metadata: Metadata = { title: "Coeficientes — CondoSync" };

export default async function CoeficientesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  await asegurarEsquemaDefault(id);
  const condominio = await getCondominioCoeficientes(id, user.id);
  if (!condominio) notFound();

  const unidades: UnidadCoef[] = condominio.unidades.map((u) => ({
    id: u.id,
    numero: u.numero,
    piso: u.piso,
    residente: u.residente?.nombre ?? null,
  }));

  const esquemasMontoFijo = condominio.esquemasCoeficiente
    .filter((e) => e.modo === "MONTO_FIJO")
    .map((e) => ({ id: e.id, nombre: e.nombre }));

  return (
    <>
      <PageHeader
        title="Coeficientes de reparto"
        subtitle={`${condominio.nombre} · cómo se divide el gasto del mes entre las unidades`}
        backHref={`/edificios/${id}`}
        backLabel={condominio.nombre}
      />

      {unidades.length === 0 ? (
        <EmptyState
          icon="🚪"
          title="Este edificio no tiene unidades"
          description="Agrega unidades primero; después podrás asignarles su coeficiente."
        />
      ) : (
        <div className="space-y-6">
          {condominio.esquemasCoeficiente.map((esquema) => {
            const valores: Record<string, string> = {};
            for (const c of esquema.coeficientes) {
              valores[c.unidadId] =
                c.valor === 0 ? "" : esquema.modo === "PORCENTAJE" ? String(valorAPorcentaje(c.valor)) : String(c.valor);
            }
            return (
              <EsquemaEditor
                key={esquema.id}
                esquema={esquema}
                unidades={unidades}
                valores={valores}
                esFondoReserva={condominio.fondoReservaEsquemaId === esquema.id}
              />
            );
          })}

          <NuevoEsquemaForm condominioId={id} />

          <FondoReservaForm
            condominioId={id}
            modoInicial={condominio.fondoReservaModo ?? "SIN"}
            porcentajeInicial={
              condominio.fondoReservaModo === "PORCENTAJE" && condominio.fondoReservaValor != null
                ? String(condominio.fondoReservaValor / 100)
                : ""
            }
            esquemaInicial={condominio.fondoReservaEsquemaId ?? ""}
            tasaMoraInicial={String(condominio.tasaMoraBasisPoints / 100)}
            esquemasMontoFijo={esquemasMontoFijo}
          />
        </div>
      )}
    </>
  );
}

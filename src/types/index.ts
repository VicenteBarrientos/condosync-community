import type { Condominio, Unidad, Residente, GastoComun, Cobro, Aviso } from "@prisma/client";

export type CondominioConUnidades = Condominio & {
  unidades: (Unidad & { residente: Residente | null })[];
};

export type GastoComunConCobros = GastoComun & {
  cobros: (Cobro & {
    unidad: Unidad & { residente: Residente | null };
    avisos: Aviso[];
  })[];
};

export type CobroConDetalle = Cobro & {
  unidad: Unidad & { residente: Residente | null };
  gastoComun: GastoComun & { condominio: Condominio };
  avisos: Aviso[];
};

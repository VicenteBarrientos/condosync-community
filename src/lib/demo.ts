import type { CategoriaPartida, Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { ESCALA_COEFICIENTE } from "./calculo";
import { calcularCobrosCondominio, type PartidaNueva } from "./calculo-cobros";

/**
 * Modo demo: una cuenta compartida y separada de las reales. Cualquiera puede entrar a "Probar demo"
 * y explorar/editar datos de ejemplo.
 *
 * La demo es UN edificio con historia: "Edificio Los Alerces", 20 unidades (8 locales + 12
 * departamentos), con 14 meses de gastos comunes ya emitidos (hasta el mes pasado, que es lo que
 * se puede facturar de verdad), morosidad que arrastra e interés, reservas de espacios comunes,
 * votaciones de asamblea, comunicados, solicitudes y multas.
 * La idea es que se vea como una comunidad que lleva más de un año usando CondoSync, no como
 * un edificio inventado para la foto: los montos varían mes a mes (invierno/verano, aguinaldos,
 * reparaciones extraordinarias) y la deuda de los morosos la calcula el motor real, mes por mes.
 *
 * Estructura cubierta por el modelo público (docs/modelo-calculo.md):
 * dos esquemas de coeficientes ("General" por m² y "Agua" con reparto propio, porque los locales
 * tienen medidor propio y los departamentos no), fondo de reserva de 10% sobre la cuota y mora
 * de 1,03% mensual sobre el saldo vencido.
 *
 * Todos los nombres y datos de contacto son sintéticos. Las acciones con efectos externos
 * (email, WhatsApp, pagos, IA, archivos y conciliación) se bloquean en modo demo.
 *
 * Para que las ediciones de quien prueba la demo no queden guardadas para siempre, cada vez que
 * alguien entra al modo demo se revisa qué tan antiguos son los datos: si pasó más de
 * DEMO_RESET_INTERVALO_MS desde que se sembraron, se borran y se vuelven a sembrar desde cero.
 */
export const DEMO_EMAIL = "demo@example.com";
export const DEMO_NOMBRE = "Invitado (demo)";
export const DEMO_COOKIE = "condosync_demo";

// Cada cuánto se reinicia la demo aunque nadie la haya dejado vacía. 3 horas: suficiente
// para una sesión de prueba o una demo en vivo, corto para que no quede "sucia" mucho tiempo.
const DEMO_RESET_INTERVALO_MS = 3 * 60 * 60 * 1000;

/**
 * Meses de gasto común que se siembran. Se cuentan hacia atrás desde el mes pasado (offset 1),
 * NO desde el mes en curso: el gasto de un período se emite recién cuando el mes cerró y llegaron
 * las boletas, y vence el 10 del mes siguiente. Sembrar el mes en curso dejaría un gasto emitido
 * con fecha futura y sin vencer — y el edificio se vería sin morosos aunque tuviera deuda.
 */
const MESES_HISTORIA = 14;

const DIA_MS = 24 * 60 * 60 * 1000;

let cachedDemoId: string | null = null;

/** Id del usuario demo (memorizado). null si aún no existe. */
export async function getDemoUserId(): Promise<string | null> {
  if (cachedDemoId) return cachedDemoId;
  const u = await prisma.user.findUnique({ where: { email: DEMO_EMAIL }, select: { id: true } });
  cachedDemoId = u?.id ?? null;
  return cachedDemoId;
}

/**
 * Asegura que el usuario demo exista y tenga datos vigentes. Si los datos ya existen pero son
 * más viejos que DEMO_RESET_INTERVALO_MS, los borra y vuelve a sembrar (así ninguna edición de
 * quien prueba la demo queda guardada indefinidamente). Devuelve el id del usuario demo.
 */
export async function ensureDemoUserWithData(): Promise<string> {
  let user = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
  if (!user) user = await prisma.user.create({ data: { email: DEMO_EMAIL, name: DEMO_NOMBRE } });
  cachedDemoId = user.id;

  const primero = await prisma.condominio.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: "asc" },
    select: { createdAt: true },
  });

  const sinDatos = !primero;
  const datosViejos = primero ? Date.now() - primero.createdAt.getTime() > DEMO_RESET_INTERVALO_MS : false;

  if (sinDatos || datosViejos) {
    if (datosViejos) await borrarDatosDemo(user.id);
    await seedDemoData(user.id);
  }

  return user.id;
}

/**
 * Borra los datos demo de un usuario. Cobro.unidad es onDelete RESTRICT, así que hay que borrar
 * los cobros antes o el borrado en cascada del condominio queda bloqueado. El resto (unidades,
 * residentes, multas, reservas, votaciones, comunicados, solicitudes) cae en cascada.
 */
async function borrarDatosDemo(userId: string): Promise<void> {
  await prisma.cobro.deleteMany({ where: { unidad: { condominio: { userId } } } });
  await prisma.condominio.deleteMany({ where: { userId } });
}

// ---------------------------------------------------------------------------
// Utilidades deterministas
//
// La demo se re-siembra sola cada 3 horas: si los montos salieran de Math.random(),
// cada reseteo mostraría cifras distintas y una demo en vivo sería impredecible.
// Con un hash de la clave (mes + concepto) los números son estables entre reseteos,
// pero igual de irregulares que una planilla real.
// ---------------------------------------------------------------------------

/**
 * FNV-1a de 32 bits + avalancha final (fmix32 de MurmurHash3).
 *
 * La avalancha no es adorno: con FNV-1a pelado, cambiar el ÚLTIMO carácter de la clave mueve
 * casi solo los bits bajos, y como unitario() divide por 2^32 se queda con los altos. Claves
 * consecutivas ("2025-05", "2025-06", …) devolvían prácticamente el mismo número: las fechas
 * de pago de meses seguidos salían todas el mismo día y los montos apenas se movían.
 */
function hash32(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 3266489909) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/** Número estable en [0, 1) derivado de la clave. */
function unitario(clave: string): number {
  return hash32(clave) / 0x100000000;
}

/** Variación estable en [-amplitud, +amplitud] derivada de la clave. */
function variacion(clave: string, amplitud: number): number {
  return (unitario(clave) * 2 - 1) * amplitud;
}

/** Entero estable en [0, max). */
function entero(clave: string, max: number): number {
  return hash32(clave) % max;
}

/**
 * Reparte el 100% (ESCALA_COEFICIENTE) entre los pesos dados, por mayor resto.
 * Los coeficientes suman exacto, así el motor no levanta la advertencia de "no suman 100%".
 */
function coeficientesDesdePesos(pesos: number[]): number[] {
  const total = pesos.reduce((a, b) => a + b, 0);
  const exactos = pesos.map((p) => (p / total) * ESCALA_COEFICIENTE);
  const valores = exactos.map((v) => Math.floor(v));
  let resto = ESCALA_COEFICIENTE - valores.reduce((a, b) => a + b, 0);
  const porResto = exactos
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac);
  for (const { i } of porResto) {
    if (resto <= 0) break;
    valores[i] += 1;
    resto -= 1;
  }
  return valores;
}

/**
 * Fecha a medianoche UTC, N días desde hoy. SOLO para Reserva.fecha, que es @db.Date y se
 * formatea siempre en UTC. Para campos DateTime normales usar diaLocal(): medianoche UTC son
 * las 21:00 del día anterior en Chile, y el comunicado se vería fechado un día antes.
 */
function diaUTC(ahora: Date, offsetDias: number): Date {
  return new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), ahora.getUTCDate() + offsetDias));
}

/** Fecha local N días desde hoy, a una hora de oficina. Para campos DateTime (comunicados, votos…). */
function diaLocal(ahora: Date, offsetDias: number, hora = 10): Date {
  return new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + offsetDias, hora, 0, 0);
}

/** El sábado más cercano (hacia adelante) al día indicado: las reservas de quincho caen en fin de semana. */
function sabadoCercano(ahora: Date, offsetDias: number): Date {
  const d = diaUTC(ahora, offsetDias);
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7));
  return d;
}

/**
 * Un día del mes calendario `mes` más reciente dentro de la ventana sembrada, o null si ese mes
 * no cayó dentro de los MESES_HISTORIA. Sirve para fechar un comunicado que habla de un gasto
 * anual (el seguro de marzo, la sanitización de noviembre): esos gastos se anclan al calendario,
 * así que el comunicado tiene que seguirlos y no un offset fijo en días.
 */
function fechaEnMesCalendario(ahora: Date, mes: number, dia: number): Date | null {
  for (let offset = 1; offset <= MESES_HISTORIA; offset++) {
    const ref = new Date(ahora.getFullYear(), ahora.getMonth() - offset, 1);
    if (ref.getMonth() + 1 !== mes) continue;
    const f = new Date(ref.getFullYear(), ref.getMonth(), dia, 10, 0, 0);
    return f.getTime() > ahora.getTime() ? diaLocal(ahora, -1) : f;
  }
  return null;
}

// ---------------------------------------------------------------------------
// El edificio
// ---------------------------------------------------------------------------

const RESIDENTE_DESTACADO = {
  nombre: "Valentina Rojas",
  email: "valentina.rojas@example.com",
  telefono: "+56000000000",
};

type MedioEntrega = "IMPRESO" | "EMAIL" | "WHATSAPP";

type UnidadDemo = {
  numero: string;
  piso: number;
  /** Superficie: de acá salen los coeficientes de copropiedad, como en un reglamento real. */
  m2: number;
  /** true = local comercial (tiene medidor de agua propio → paga menos del agua común). */
  local?: boolean;
  nombre: string;
  medio: MedioEntrega;
  /** Residente sintético destacado para la narrativa de morosidad. */
  destacado?: typeof RESIDENTE_DESTACADO;
  /** Ya activó su acceso al portal de residentes. */
  portalActivo?: boolean;
};

let telSeq = 0;
function telefonoFalso() {
  telSeq += 1;
  return `+560000${String(telSeq).padStart(5, "0")}`;
}

function emailFalso(nombre: string) {
  const sinAcentos = nombre
    .toLowerCase()
    .replace(/[aàáäâã]/g, "a")
    .replace(/[eèéëê]/g, "e")
    .replace(/[iìíïî]/g, "i")
    .replace(/[oòóöôõ]/g, "o")
    .replace(/[uùúüû]/g, "u")
    .replace(/ñ/g, "n");
  const slug = sinAcentos.replace(/[^a-z0-9]+/g, ".").replace(/^\.+|\.+$/g, "");
  return `${slug}@example.com`;
}

/**
 * 20 unidades: 8 locales comerciales en el primer piso y 12 departamentos en los pisos 2 a 4.
 * La mezcla local/departamento es lo que hace interesante el prorrateo: los locales pesan
 * mucho en el coeficiente general (son grandes) pero poco en el del agua (tienen medidor propio).
 */
const UNIDADES: UnidadDemo[] = [
  { numero: "L1", piso: 1, m2: 45.5, local: true, nombre: "Ricardo Fuenzalida", medio: "EMAIL", portalActivo: true },
  { numero: "L2", piso: 1, m2: 112.3, local: true, nombre: "Inversiones Maicolpué Ltda", medio: "EMAIL" },
  { numero: "L3", piso: 1, m2: 28.7, local: true, nombre: "Comercial Altamar Ltda", medio: "IMPRESO" },
  { numero: "L4", piso: 1, m2: 31.6, local: true, nombre: "Marcela Contreras", medio: "WHATSAPP", portalActivo: true },
  { numero: "L5", piso: 1, m2: 44.8, local: true, nombre: "Comercial Los Lagos Ltda", medio: "EMAIL" },
  { numero: "L6", piso: 1, m2: 82.4, local: true, nombre: "Cristóbal Wagner", medio: "EMAIL", portalActivo: true },
  { numero: "L7", piso: 1, m2: 41.7, local: true, nombre: "Ignacio Reyes", medio: "WHATSAPP" },
  { numero: "L8", piso: 1, m2: 41.7, local: true, nombre: "Paula Reyes", medio: "EMAIL", portalActivo: true },

  { numero: "201", piso: 2, m2: 58.2, nombre: "Verónica Alarcón", medio: "EMAIL", portalActivo: true },
  { numero: "202", piso: 2, m2: 72.6, nombre: "Carolina Pizarro", medio: "WHATSAPP", portalActivo: true },
  { numero: "203", piso: 2, m2: 89.1, nombre: "Daniela Muñoz", medio: "EMAIL" },
  { numero: "204", piso: 2, m2: 64.8, nombre: "Fernanda Sepúlveda", medio: "EMAIL", portalActivo: true },

  { numero: "301", piso: 3, m2: 66.5, nombre: "Isabel Yáñez", medio: "IMPRESO" },
  { numero: "302", piso: 3, m2: 68.4, nombre: RESIDENTE_DESTACADO.nombre, medio: "EMAIL", destacado: RESIDENTE_DESTACADO, portalActivo: true },
  { numero: "303", piso: 3, m2: 72.6, nombre: "Alejandro Cárdenas", medio: "EMAIL", portalActivo: true },
  { numero: "304", piso: 3, m2: 83.5, nombre: "Sucesión Altamar", medio: "IMPRESO" },

  { numero: "401", piso: 4, m2: 69.5, nombre: "Matías Bahamonde", medio: "WHATSAPP", portalActivo: true },
  { numero: "402", piso: 4, m2: 73.2, nombre: "Consuelo Delgado", medio: "EMAIL", portalActivo: true },
  { numero: "403", piso: 4, m2: 66.4, nombre: "Paola Riquelme", medio: "EMAIL" },
  { numero: "404", piso: 4, m2: 93.3, nombre: "Antonio Vidal", medio: "IMPRESO" },
];

/**
 * Peso de cada unidad en el reparto del agua común. Los locales tienen medidor propio y solo
 * absorben una fracción del consumo común (riego, aseo de fachada); los departamentos no tienen
 * medidor individual, así que se reparten casi toda la boleta de ESSAL. Resultado: para un
 * departamento el coeficiente de agua queda MÁS alto que el general, igual que en las planillas
 * anonimizadas: el coeficiente de agua de un departamento puede superar al general.
 */
const FACTOR_AGUA_LOCAL = 0.25;

/**
 * Partidas de un mes. `offset` = 1 es el mes más reciente emitido y 14 el más antiguo. Los gastos
 * extraordinarios se anclan al offset (no a un mes del calendario) para que la demo siempre
 * muestre la misma historia por más que pase el tiempo y la ventana de 14 meses se corra; los
 * anuales (seguro, sanitización) sí van por calendario, que es como ocurren de verdad.
 */
type PartidaMes = { categoria: CategoriaPartida; descripcion: string; monto: number; agua?: boolean };

function partidasDelMes(anio: number, mes: number, offset: number): PartidaMes[] {
  const k = `${anio}-${String(mes).padStart(2, "0")}`;
  // Reajuste anual de sueldos y contratos a partir de enero (acuerdo de asamblea).
  const reajuste = anio >= 2026 ? 1.042 : 1;
  const invierno = mes >= 5 && mes <= 8;
  const verano = mes === 12 || mes <= 2;

  const p: PartidaMes[] = [];
  const add = (
    categoria: CategoriaPartida,
    descripcion: string,
    base: number,
    opts?: { var?: number; agua?: boolean }
  ) => {
    const monto = Math.round(base * (1 + variacion(`${k}|${descripcion}`, opts?.var ?? 0)));
    p.push({ categoria, descripcion, monto, agua: opts?.agua });
  };

  // Personal y administración: estables, con reajuste anual y un poco de variación por horas extra.
  add("ADMINISTRACION", "Sueldo conserje", 620_000 * reajuste, { var: 0.025 });
  add("ADMINISTRACION", "Previred (AFP, salud y seguro de cesantía)", 148_000 * reajuste, { var: 0.02 });
  add("ADMINISTRACION", "Mutual de Seguridad (ACHS)", 21_500 * reajuste, { var: 0.01 });
  add("ADMINISTRACION", "Honorarios administración", 175_000 * reajuste);

  if (mes === 9) add("ADMINISTRACION", "Aguinaldo de Fiestas Patrias conserje", 175_000 * reajuste);
  if (mes === 12) add("ADMINISTRACION", "Aguinaldo de Navidad conserje", 175_000 * reajuste);

  // Conservación: contrato fijo de ascensor + aseo variable.
  add("CONSERVACION", "Mantención ascensor — Ascensores del Sur Ltda", 126_000 * reajuste);
  add("CONSERVACION", "Aseo, insumos y productos de limpieza", 46_000, { var: 0.12 });

  // Consumos: acá se nota el invierno de Osorno (luz y gas arriba, riego abajo).
  add("CONSUMO", "SAESA — electricidad espacios comunes", 158_000 * (invierno ? 1.42 : verano ? 0.86 : 1), {
    var: 0.06,
  });
  add("CONSUMO", "Gas licuado — caldera de agua caliente central", 92_000 * (invierno ? 1.75 : verano ? 0.55 : 1.1), {
    var: 0.08,
  });
  add("CONSUMO", "ESSAL — agua potable medidor común", 305_000 * (verano ? 1.32 : invierno ? 0.92 : 1), {
    var: 0.07,
    agua: true,
  });

  // Anuales: caen una vez al año, en su mes de siempre.
  if (mes === 3) add("OTROS", "Seguro de incendio y sismo — póliza anual", 372_000);
  if (mes === 11) add("CONSERVACION", "Sanitización y limpieza de estanques de agua", 142_000);

  // Extraordinarios: la historia particular de este edificio, anclada al offset.
  if (offset === 11) add("CONSERVACION", "Reparación de bomba de agua (repuesto y mano de obra)", 287_400);
  if (offset === 9) add("CONSERVACION", "Poda de árboles y retiro de escombros", 88_600);
  if (offset >= 6 && offset <= 8) {
    const cuota = 9 - offset; // offset 8 → cuota 1, offset 6 → cuota 3
    add("OTROS", `Pintura de fachada norte — cuota ${cuota} de 3`, 445_000);
  }
  if (offset === 4) add("CONSERVACION", "Reposición de luminarias LED en escalas y pasillos", 132_800);
  if (offset === 2) add("CONSERVACION", "Reparación de portón eléctrico de acceso vehicular", 164_200);

  return p;
}

/**
 * ¿Esa unidad dejó impago ese mes? (offset 1 = el mes más reciente emitido). La historia de
 * morosidad del edificio, pensada para que se vea como una comunidad sana pero real:
 *  - 302 (residente sintética destacada) lleva 7 meses sin pagar → es la mayor deuda demo.
 *  - L3 (Comercial Altamar) lleva 6 meses sin pagar → el segundo, bastante más atrás.
 *  - 204 (Fernanda Sepúlveda) se atrasó 3 meses y se puso al día: al pagar cubrió todo el arrastre.
 *  - 402 (Consuelo Delgado) viene atrasada los últimos 2 meses.
 *  - Del mes recién vencido, además, un ~20% todavía no paga (siempre llegan pagos atrasados).
 * En total queda una morosidad de alrededor del 30%, en línea con un edificio chileno real.
 *
 * Que el 302 encabece el ranking no sale solo de los 7 meses: el ranking ordena por el monto del
 * último cobro pendiente (que arrastra saldo e interés), y el 302 es un departamento de 68,4 m²
 * mientras que el L3 es un local de 28,7 m² con medidor de agua propio. Por coeficiente el 302
 * paga ~2,4 veces por mes lo que paga el L3, así que la deuda le queda ~2,8x más grande. Si
 * alguien cambia superficies o el reparto del agua, revisar que el 302 siga arriba.
 */
function quedaImpago(numero: string, offset: number): boolean {
  if (numero === "302" && offset <= 7) return true;
  if (numero === "L3" && offset <= 6) return true;
  if (numero === "204" && offset >= 7 && offset <= 9) return true;
  if (numero === "402" && offset <= 2) return true;
  if (offset === 1) return entero(`pago|${numero}`, 100) < 22;
  return false;
}

/** Cuándo pagó: unos días antes o después del vencimiento; nunca en el futuro. */
function fechaDePago(numero: string, clave: string, venc: Date, ahora: Date): Date {
  const dias = Math.round(variacion(`fpago|${numero}|${clave}`, 6));
  const f = new Date(venc.getTime() + dias * DIA_MS);
  if (f.getTime() <= ahora.getTime()) return f;
  // Mes en curso: todavía no vence, así que pagó algún día de estas dos semanas.
  return new Date(ahora.getTime() - (entero(`fpago2|${numero}|${clave}`, 12) + 1) * DIA_MS);
}

// ---------------------------------------------------------------------------
// Siembra
// ---------------------------------------------------------------------------

async function seedDemoData(userId: string) {
  const ahora = new Date();

  const condominio = await prisma.condominio.create({
    data: {
      nombre: "Edificio Los Alerces",
      direccion: "Av. Ejemplo 450",
      comuna: "Osorno",
      region: "Los Lagos",
      esDemo: true,
      userId,
      banco: "Banco Ejemplo",
      tipoCuenta: "Cuenta Corriente",
      numeroCuenta: "000000000",
      nombreTitular: "Comunidad Edificio Los Alerces",
      rutTitular: "00.000.000-0",
      // Fondo de reserva: 10% de la cuota base (1000 basis points).
      fondoReservaModo: "PORCENTAJE",
      fondoReservaValor: 1000,
      tasaMoraBasisPoints: 103,
      unidades: {
        create: UNIDADES.map((u) => ({
          numero: u.numero,
          piso: u.piso,
          metrosCuadrados: u.m2,
          residente: {
            create: {
              nombre: u.destacado?.nombre ?? u.nombre,
              email: u.destacado?.email ?? emailFalso(u.nombre),
              telefono: u.destacado?.telefono ?? telefonoFalso(),
              medioEntrega: u.medio,
              emailVerificadoEn: u.portalActivo
                ? new Date(ahora.getTime() - (entero(`portal|${u.numero}`, 300) + 40) * DIA_MS)
                : null,
            },
          },
        })),
      },
    },
    include: { unidades: { select: { id: true, numero: true } } },
  });

  const idPorNumero = new Map(condominio.unidades.map((u) => [u.numero, u.id]));
  const unidadId = (numero: string) => idPorNumero.get(numero)!;

  // --- Esquemas de coeficientes ---
  // General: por superficie, como el reglamento de copropiedad.
  const coefGeneral = coeficientesDesdePesos(UNIDADES.map((u) => u.m2));
  await prisma.esquemaCoeficiente.create({
    data: {
      nombre: "General",
      modo: "PORCENTAJE",
      esDefault: true,
      condominioId: condominio.id,
      coeficientes: {
        create: UNIDADES.map((u, i) => ({ unidadId: unidadId(u.numero), valor: coefGeneral[i] })),
      },
    },
  });

  // Agua: reparto propio (los locales tienen medidor y casi no cargan el consumo común).
  const coefAgua = coeficientesDesdePesos(UNIDADES.map((u) => u.m2 * (u.local ? FACTOR_AGUA_LOCAL : 1)));
  const esquemaAgua = await prisma.esquemaCoeficiente.create({
    data: {
      nombre: "Agua",
      modo: "PORCENTAJE",
      condominioId: condominio.id,
      coeficientes: {
        create: UNIDADES.map((u, i) => ({ unidadId: unidadId(u.numero), valor: coefAgua[i] })),
      },
    },
  });

  // --- Espacios comunes ---
  const espacios = await Promise.all(
    [
      { nombre: "Quincho", descripcion: "Capacidad 20 personas, con parrilla y baño. Uso hasta las 23:00." },
      { nombre: "Sala multiuso", descripcion: "Para reuniones, cumpleaños y clases. Capacidad 30 personas." },
      { nombre: "Estacionamiento de visitas", descripcion: "3 cupos, máximo 24 horas por reserva." },
    ].map((e) => prisma.espacioComun.create({ data: { ...e, condominioId: condominio.id } }))
  );
  const espacioId = (nombre: string) => espacios.find((e) => e.nombre === nombre)!.id;

  // --- Multas ---
  // Se registran contra la unidad y el motor las carga sola en el gasto del mes siguiente.
  // Estas dos ya fueron cobradas (se crean antes de sembrar el mes que las incluyó).
  // `offset` = el mes en que se cursó; el motor la cobra en el gasto del mes siguiente.
  // La del 203 va después de que se le rechazara la reserva del quincho y lo usó igual.
  const multasHistoricas = [
    { numero: "401", motivo: "Ruidos molestos fuera de horario (Art. 32 del reglamento)", monto: 52_000, offset: 9 },
    { numero: "203", motivo: "Uso del quincho sin reserva previa", monto: 35_000, offset: 2 },
  ];

  // --- 14 meses de gastos comunes ---
  // Se siembran del más antiguo al más nuevo y con el motor real (calcularCobrosCondominio),
  // así el saldo anterior y el interés de cada mes salen del mes previo tal como en producción.
  type AvisoRow = { canal: "EMAIL" | "WHATSAPP"; estado: "ENVIADO" | "FALLIDO"; mensaje: string; cobroId: string; sentAt: Date };
  const avisos: AvisoRow[] = [];

  // Del más antiguo al mes pasado (offset 1): el mes en curso todavía no se puede facturar.
  for (let offset = MESES_HISTORIA; offset >= 1; offset--) {
    const ref = new Date(ahora.getFullYear(), ahora.getMonth() - offset, 1);
    const mes = ref.getMonth() + 1;
    const anio = ref.getFullYear();
    const clave = `${anio}-${String(mes).padStart(2, "0")}`;

    // Vence el 10 del mes siguiente al período facturado (igual que el importador y el form).
    const venc = new Date(anio, mes, 10, 23, 59, 59);
    // Se emite a comienzos del mes siguiente al período.
    const emision = new Date(anio, mes, 1, 9, 0, 0);

    // Multas registradas justo antes de este mes: el motor las cobra acá.
    for (const m of multasHistoricas.filter((x) => x.offset === offset + 1)) {
      await prisma.multa.create({
        data: {
          motivo: m.motivo,
          monto: m.monto,
          estado: "PENDIENTE",
          unidadId: unidadId(m.numero),
          createdAt: new Date(ref.getTime() - 6 * DIA_MS),
        },
      });
    }

    const partidasMes = partidasDelMes(anio, mes, offset);
    const partidas: PartidaNueva[] = partidasMes.map((p) => ({
      categoria: p.categoria,
      descripcion: p.descripcion,
      monto: p.monto,
      esquemaId: p.agua ? esquemaAgua.id : null,
    }));

    // `ahora` = el vencimiento del propio mes: así el interés por mora se aplica igual que
    // cuando el administrador cerró ese mes de verdad, y no como si todo se emitiera hoy.
    const { cobros } = await calcularCobrosCondominio({
      condominioId: condominio.id,
      partidas,
      mes,
      anio,
      ahora: venc,
    });

    const montoTotal = partidas.reduce((s, p) => s + p.monto, 0);

    // Mismo camino que src/lib/actions/cobros.ts: gasto + partidas + cobros en una transacción,
    // y las multas incluidas quedan marcadas COBRADA y vinculadas a su cobro.
    await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const gasto = await tx.gastoComun.create({
        data: {
          mes,
          anio,
          montoTotal,
          descripcion: descripcionDelMes(mes),
          fechaVencimiento: venc,
          condominioId: condominio.id,
          createdAt: emision,
          partidas: {
            create: partidas.map((p) => ({
              categoria: p.categoria,
              descripcion: p.descripcion,
              monto: p.monto,
              esquemaId: p.esquemaId,
              createdAt: emision,
            })),
          },
          cobros: {
            create: cobros.map((c) => {
              const numero = condominio.unidades.find((u) => u.id === c.unidadId)!.numero;
              const impago = quedaImpago(numero, offset);
              return {
                unidadId: c.unidadId,
                montoCuota: c.montoCuota,
                montoFondo: c.montoFondo,
                saldoAnterior: c.saldoAnterior,
                interes: c.interes,
                montoMultas: c.montoMultas,
                monto: c.monto,
                estado: impago ? ("PENDIENTE" as const) : ("PAGADO" as const),
                fechaPago: impago ? null : fechaDePago(numero, clave, venc, ahora),
                metodoPago: impago ? null : metodoDePago(numero, clave),
                createdAt: emision,
              };
            }),
          },
        },
        include: { cobros: { select: { id: true, unidadId: true } } },
      });

      const cobroIdPorUnidad = new Map(gasto.cobros.map((c) => [c.unidadId, c.id]));
      for (const c of cobros) {
        if (c.multaIds.length === 0) continue;
        await tx.multa.updateMany({
          where: { id: { in: c.multaIds }, estado: "PENDIENTE" },
          data: { estado: "COBRADA", cobroId: cobroIdPorUnidad.get(c.unidadId) },
        });
      }

      // Aviso de cobro a quien lo recibe por email o WhatsApp (los IMPRESO no generan aviso).
      for (const c of gasto.cobros) {
        const u = UNIDADES.find((x) => unidadId(x.numero) === c.unidadId)!;
        if (u.medio === "IMPRESO") continue;
        // Un rebote de correo, para que el historial no sea sospechosamente perfecto.
        const fallido = u.numero === "203" && offset === 3;
        avisos.push({
          canal: u.medio,
          estado: fallido ? "FALLIDO" : "ENVIADO",
          mensaje: `Gasto común ${clave} de ${condominio.nombre}, unidad ${u.numero}. Vence el 10/${String(
            venc.getMonth() + 1
          ).padStart(2, "0")}.`,
          cobroId: c.id,
          sentAt: new Date(emision.getTime() + (entero(`aviso|${u.numero}|${clave}`, 8) + 1) * 60 * 60 * 1000),
        });
      }
    });
  }

  // Multa recién cursada, todavía por cobrar: se sumará al gasto del mes que viene.
  await prisma.multa.create({
    data: {
      motivo: "Estacionar en cupo de visitas por más de 24 horas",
      monto: 28_000,
      estado: "PENDIENTE",
      unidadId: unidadId("L7"),
      createdAt: new Date(ahora.getTime() - 4 * DIA_MS),
    },
  });

  if (avisos.length > 0) {
    await prisma.aviso.createMany({
      data: avisos.map((a) => ({
        canal: a.canal,
        estado: a.estado,
        mensaje: a.mensaje,
        error: a.estado === "FALLIDO" ? "El servidor de destino rechazó el mensaje (buzón lleno)" : null,
        cobroId: a.cobroId,
        sentAt: a.sentAt,
      })),
    });
  }

  await sembrarReservas(ahora, unidadId, espacioId);
  await sembrarVotaciones(condominio.id, ahora, unidadId);
  await sembrarComunicados(condominio.id, ahora, unidadId);
  await sembrarSolicitudes(ahora, unidadId);

  console.log(
    `✓ Demo sembrada: ${condominio.nombre} — ${UNIDADES.length} unidades, ${MESES_HISTORIA} meses de historia, ` +
      `reservas, votaciones, comunicados y solicitudes. ${RESIDENTE_DESTACADO.nombre} es la residente del 302.`
  );
}

/** Bajada del mes en la colilla: cambia según lo que pasó ese mes. */
function descripcionDelMes(mes: number): string {
  if (mes === 3) return "Gastos comunes del mes. Incluye la prima anual del seguro de incendio y sismo.";
  if (mes === 9) return "Gastos comunes del mes. Incluye el aguinaldo de Fiestas Patrias del conserje.";
  if (mes === 12) return "Gastos comunes del mes. Incluye el aguinaldo de Navidad del conserje.";
  if (mes >= 5 && mes <= 8) return "Gastos comunes del mes. Consumos de invierno (calefacción central y luz).";
  return "Gastos comunes del mes (administración, consumos y conservación).";
}

/** Con qué pagó: la mayoría por transferencia, algunos por los medios en línea. */
function metodoDePago(numero: string, clave: string): string {
  const r = entero(`metodo|${numero}|${clave}`, 100);
  if (r < 62) return "TEF";
  if (r < 84) return "MERCADOPAGO";
  return "WEBPAY";
}

async function sembrarReservas(
  ahora: Date,
  unidadId: (n: string) => string,
  espacioId: (n: string) => string
) {
  // Historial de uso de los espacios comunes: pasadas aprobadas, una rechazada por choque de
  // fecha, y las próximas (una aprobada y dos esperando respuesta del administrador).
  const reservas: {
    espacio: string;
    numero: string;
    offset: number;
    estado: "PENDIENTE" | "APROBADA" | "RECHAZADA";
    nota?: string;
    respuesta?: string;
    sabado?: boolean;
  }[] = [
    { espacio: "Quincho", numero: "202", offset: -96, estado: "APROBADA", nota: "Cumpleaños de mi hijo", sabado: true },
    { espacio: "Sala multiuso", numero: "301", offset: -78, estado: "APROBADA", nota: "Reunión de vecinos del 3er piso" },
    { espacio: "Quincho", numero: "401", offset: -61, estado: "APROBADA", nota: "Asado familiar", sabado: true },
    {
      espacio: "Quincho",
      numero: "203",
      offset: -61,
      estado: "RECHAZADA",
      nota: "Junta con amigos",
      respuesta: "El quincho ya estaba tomado ese día por el 401. Te queda disponible el sábado siguiente.",
      sabado: true,
    },
    { espacio: "Quincho", numero: "302", offset: -40, estado: "APROBADA", nota: "Almuerzo familiar", sabado: true },
    {
      espacio: "Estacionamiento de visitas",
      numero: "204",
      offset: -27,
      estado: "APROBADA",
      nota: "Visita de mis papás por el fin de semana",
    },
    { espacio: "Sala multiuso", numero: "L6", offset: -19, estado: "APROBADA", nota: "Capacitación del local" },
    { espacio: "Quincho", numero: "303", offset: -12, estado: "APROBADA", nota: "Despedida de soltero", sabado: true },
    { espacio: "Quincho", numero: "201", offset: 9, estado: "APROBADA", nota: "Cumpleaños de mi señora", sabado: true },
    { espacio: "Sala multiuso", numero: "403", offset: 14, estado: "PENDIENTE", nota: "Taller de yoga para los vecinos" },
    { espacio: "Quincho", numero: "302", offset: 23, estado: "PENDIENTE", nota: "Asado con amigos", sabado: true },
  ];

  // createMany en vez de un create por fila: la siembra corre dentro del request de "Probar demo",
  // y contra Neon cada ida y vuelta se paga en latencia.
  await prisma.reserva.createMany({
    data: reservas.map((r) => {
      const fecha = r.sabado ? sabadoCercano(ahora, r.offset) : diaUTC(ahora, r.offset);
      return {
        fecha,
        estado: r.estado,
        nota: r.nota,
        respuesta: r.respuesta,
        espacioId: espacioId(r.espacio),
        unidadId: unidadId(r.numero),
        // La pidió con un par de semanas de anticipación.
        createdAt: new Date(fecha.getTime() - (entero(`res|${r.numero}|${r.offset}`, 10) + 5) * DIA_MS),
      };
    }),
  });
}

async function sembrarVotaciones(condominioId: string, ahora: Date, unidadId: (n: string) => string) {
  // Dos asambleas ya cerradas y una abierta: participación parcial y realista (nunca vota el 100%).
  const votaciones: {
    titulo: string;
    descripcion: string;
    estado: "ABIERTA" | "CERRADA";
    offsetCreada: number;
    offsetCierre: number;
    opciones: string[];
    /** unidad → índice de la opción votada. */
    votos: Record<string, number>;
  }[] = [
    {
      titulo: "Cambio de empresa de mantención de ascensores",
      descripcion:
        "El contrato con Ascensores del Sur vence en dos meses. Se recibieron tres cotizaciones y la comisión de " +
        "ascensores recomienda mantener al proveedor actual por su tiempo de respuesta. Se vota mantener o cambiar.",
      estado: "CERRADA",
      offsetCreada: -214,
      offsetCierre: -200,
      opciones: ["Mantener a Ascensores del Sur", "Cambiar a Elevex Ltda", "Abstención"],
      votos: {
        L1: 0, L2: 1, L5: 0, L6: 0, L8: 0,
        "201": 0, "202": 0, "203": 1, "204": 2,
        "301": 0, "302": 0, "303": 1, "304": 0,
        "401": 0, "402": 2, "404": 0,
      },
    },
    {
      titulo: "Presupuesto 2026 y reajuste del gasto común",
      descripcion:
        "Se propone reajustar el gasto común en un 4,2% (IPC acumulado) para cubrir el reajuste de sueldos del " +
        "conserje y el alza del contrato de ascensores. El detalle del presupuesto se envió por correo a cada unidad.",
      estado: "CERRADA",
      offsetCreada: -128,
      offsetCierre: -114,
      opciones: ["Aprobar el presupuesto", "Rechazar y volver a discutirlo", "Abstención"],
      votos: {
        L1: 0, L2: 0, L3: 1, L4: 0, L6: 0, L7: 0, L8: 0,
        "201": 0, "202": 0, "203": 0, "204": 1,
        "301": 0, "302": 0, "303": 0, "304": 0,
        "401": 0, "402": 1, "403": 0, "404": 2,
      },
    },
    {
      titulo: "Instalación de cámaras de seguridad en accesos",
      descripcion:
        "Tras los portonazos en el sector, se cotizó un sistema de 6 cámaras con grabación de 30 días. El costo " +
        "se financiaría con el fondo de reserva ($2.480.000) o en tres cuotas en el gasto común. Se vota hasta fin de mes.",
      estado: "ABIERTA",
      offsetCreada: -11,
      offsetCierre: 12,
      opciones: [
        "Sí, con cargo al fondo de reserva",
        "Sí, en 3 cuotas en el gasto común",
        "No instalar por ahora",
      ],
      votos: {
        L1: 0, L6: 1,
        "201": 0, "202": 0, "204": 1,
        "302": 0, "303": 1, "304": 0,
        "401": 0, "403": 2,
      },
    },
  ];

  for (const v of votaciones) {
    const creada = diaLocal(ahora, v.offsetCreada);
    const votacion = await prisma.votacion.create({
      data: {
        titulo: v.titulo,
        descripcion: v.descripcion,
        estado: v.estado,
        // Cierra al final de ese día, no a las 00:00 (si no, "cierra el 27" ya no admite votos el 27).
        fechaCierre: diaLocal(ahora, v.offsetCierre, 23),
        condominioId,
        createdAt: creada,
        opciones: { create: v.opciones.map((texto) => ({ texto })) },
      },
      include: { opciones: true },
    });

    await prisma.voto.createMany({
      data: Object.entries(v.votos).map(([numero, idx]) => ({
        votacionId: votacion.id,
        opcionId: votacion.opciones[idx].id,
        unidadId: unidadId(numero),
        // Cada unidad votó algún día entre que se abrió y que se cerró.
        createdAt: new Date(creada.getTime() + (entero(`voto|${votacion.id}|${numero}`, 9) + 1) * DIA_MS),
      })),
    });
  }
}

async function sembrarComunicados(condominioId: string, ahora: Date, unidadId: (n: string) => string) {
  const comunicados: {
    titulo: string;
    mensaje: string;
    /** Días desde hoy (negativo = pasado). */
    offset?: number;
    /** Mes calendario al que sigue el comunicado, si habla de un gasto anual. */
    mesCalendario?: { mes: number; dia: number };
    /** Si viene, el comunicado va solo a esas unidades. */
    soloA?: string[];
  }[] = [
    {
      titulo: "Corte programado de agua — 9:00 a 14:00",
      mensaje:
        "Aguas Ejemplo informa un corte programado por trabajos en la matriz de Av. Ejemplo. Les recomendamos juntar agua la " +
        "noche anterior. La caldera queda fuera de servicio durante el corte.",
      offset: -196,
    },
    {
      titulo: "Resultado de la votación de ascensores",
      mensaje:
        "Con 16 de 20 unidades participando, se aprobó mantener a Ascensores del Sur. El nuevo contrato incluye " +
        "dos visitas mensuales y atención de emergencia en 2 horas. Gracias a todos los que votaron.",
      offset: -199,
    },
    {
      titulo: "Filtración en losa del cuarto piso",
      mensaje:
        "Detectamos una filtración que afecta a los departamentos del cuarto piso. La empresa viene el jueves a " +
        "revisar. Si ven manchas de humedad en el cielo, avísennos por el portal para incluirlo en el informe.",
      offset: -154,
      soloA: ["401", "402", "403", "404"],
    },
    {
      titulo: "Asamblea ordinaria — presupuesto 2026",
      mensaje:
        "Se cita a asamblea ordinaria para revisar el presupuesto del próximo año y el reajuste del gasto común. " +
        "El detalle va adjunto en el correo. Si no pueden asistir, pueden votar desde el portal de residentes.",
      offset: -131,
    },
    {
      titulo: "Pintura de fachada norte — parte en 3 cuotas",
      mensaje:
        "Como se acordó en asamblea, la pintura de la fachada norte se cobrará en tres cuotas dentro del gasto " +
        "común. Los andamios se instalan la próxima semana; por seguridad, mantengan las ventanas cerradas.",
      offset: -252,
    },
    {
      titulo: "Nuevo reglamento de uso del quincho",
      mensaje:
        "Recordamos que el quincho se reserva desde el portal y el uso es hasta las 23:00. Reservar con anticipación " +
        "evita choques de fecha. El uso sin reserva se cursa como multa según el Art. 32 del reglamento.",
      offset: -88,
    },
    {
      titulo: "Sanitización de estanques de agua",
      mensaje:
        "Se realizó la sanitización anual de los estanques, con certificado de la empresa a disposición de quien " +
        "quiera revisarlo. El agua estuvo cortada entre las 10:00 y las 13:00, como se avisó.",
      // Sigue a la partida anual de sanitización (noviembre), no a un offset fijo en días.
      mesCalendario: { mes: 11, dia: 18 },
    },
    {
      titulo: "Luminarias LED en escalas y pasillos",
      mensaje:
        "Terminamos el cambio a luminarias LED en escalas y pasillos. Además de la mejor iluminación, esperamos una " +
        "baja de alrededor del 20% en la cuenta de electricidad de espacios comunes.",
      offset: -119,
    },
    {
      titulo: "Cámaras de seguridad: votación abierta hasta fin de mes",
      mensaje:
        "Ya está abierta la votación por las cámaras en los accesos. Hay dos formas de financiarlo (fondo de reserva " +
        "o tres cuotas). Entren al portal y voten: necesitamos quórum para poder avanzar.",
      offset: -11,
    },
    {
      titulo: "Recordatorio: el gasto común vence el 10",
      mensaje:
        "Les recordamos que el gasto común vence el día 10. Pueden pagar por transferencia, o con tarjeta " +
        "desde el portal. Las unidades con deuda vencida acumulan un interés de 1,03% mensual.",
      // Dos días antes del vencimiento del último gasto emitido (el 10 de este mes).
      offset: -8,
    },
  ];

  const conFecha = comunicados
    .map((c) => ({
      ...c,
      cuando: c.mesCalendario
        ? fechaEnMesCalendario(ahora, c.mesCalendario.mes, c.mesCalendario.dia)
        : diaLocal(ahora, c.offset ?? 0),
    }))
    // Un comunicado anclado a un mes que no cayó en la ventana sembrada no se siembra.
    .filter((c): c is typeof c & { cuando: Date } => c.cuando !== null);

  // Los dirigidos a unidades puntuales necesitan el id del comunicado para las filas de
  // ComunicadoUnidad, así que van de a uno; el resto (la mayoría) en un solo createMany.
  await prisma.comunicado.createMany({
    data: conFecha
      .filter((c) => !c.soloA)
      .map((c) => ({
        titulo: c.titulo,
        mensaje: c.mensaje,
        paraTodos: true,
        condominioId,
        createdAt: c.cuando,
      })),
  });

  for (const c of conFecha.filter((x) => x.soloA)) {
    await prisma.comunicado.create({
      data: {
        titulo: c.titulo,
        mensaje: c.mensaje,
        paraTodos: false,
        condominioId,
        createdAt: c.cuando,
        unidades: { create: c.soloA!.map((n) => ({ unidadId: unidadId(n) })) },
      },
    });
  }
}

async function sembrarSolicitudes(ahora: Date, unidadId: (n: string) => string) {
  const solicitudes: {
    numero: string;
    titulo: string;
    detalle: string;
    estado: "ABIERTA" | "EN_PROCESO" | "RESUELTA";
    offset: number;
    respuesta?: string;
  }[] = [
    {
      numero: "402",
      titulo: "Filtración en el cielo del dormitorio",
      detalle:
        "Desde la lluvia del fin de semana tengo una mancha de humedad en el cielo del dormitorio principal, " +
        "justo bajo la losa. Va creciendo. Adjunto fotos por correo.",
      estado: "RESUELTA",
      offset: -152,
      respuesta:
        "Se revisó con la empresa de impermeabilización y se selló la junta de dilatación de la losa. Quedamos " +
        "atentos a la próxima lluvia; si vuelve a aparecer, reabrimos la solicitud.",
    },
    {
      numero: "203",
      titulo: "La luz del pasillo del 2º piso queda encendida toda la noche",
      detalle: "El sensor de movimiento del pasillo parece que quedó fallando: la luz no se apaga nunca.",
      estado: "RESUELTA",
      offset: -121,
      respuesta: "Se cambió el sensor junto con el recambio a luminarias LED. Ya está funcionando bien.",
    },
    {
      numero: "L4",
      titulo: "Ruido de la bomba de agua en horario nocturno",
      detalle:
        "La bomba hace un golpeteo fuerte cuando parte, y se escucha en el local y en los departamentos de arriba. " +
        "Empezó hace unas semanas.",
      estado: "RESUELTA",
      offset: -337,
      respuesta:
        "Era el rodamiento. Se cambió la bomba completa (está en el gasto común como partida extraordinaria) y el " +
        "ruido desapareció.",
    },
    {
      numero: "301",
      titulo: "El portón eléctrico se traba al cerrar",
      detalle: "Hay que ayudarlo a mano para que cierre. Con este frío se está poniendo peor.",
      estado: "EN_PROCESO",
      offset: -58,
      respuesta: "El técnico vino y cambió el motor, pero pidió volver a ajustar el riel. Queda agendado.",
    },
    {
      numero: "302",
      titulo: "Consulta por el cobro de agua de mi departamento",
      detalle:
        "Me llama la atención que el ítem de agua me salga más caro que el coeficiente general. ¿Es porque los " +
        "locales tienen medidor propio? Quiero entender cómo se reparte.",
      estado: "RESUELTA",
      offset: -34,
      respuesta:
        "Exacto: los locales tienen medidor individual y pagan su consumo aparte, así que del medidor común " +
        "(que es el de los departamentos, riego y aseo) se hacen cargo principalmente los departamentos. Por eso " +
        "el coeficiente de agua es distinto al general. Está desglosado en la colilla, en el ítem ESSAL.",
    },
    {
      numero: "204",
      titulo: "Solicito repactar la deuda de gasto común",
      detalle:
        "Estuve sin trabajo unos meses y me atrasé. Ya me puse al día con lo que debía, pero quiero dejar por " +
        "escrito que prefiero que me avisen por correo si vuelvo a atrasarme.",
      estado: "RESUELTA",
      offset: -142,
      respuesta:
        "Gracias por avisar. Quedó registrado tu correo como medio de aviso y confirmamos que tu cuenta está al día.",
    },
    {
      numero: "L8",
      titulo: "Estacionamiento de visitas ocupado de forma permanente",
      detalle:
        "Hay un auto que lleva días en un cupo de visitas sin reserva. Deja a mis clientes sin dónde estacionar.",
      estado: "EN_PROCESO",
      offset: -6,
      respuesta: "Identificamos la unidad y se cursó la multa correspondiente. Si vuelve a pasar, avísennos.",
    },
    {
      numero: "404",
      titulo: "Cotización para cambiar las ventanas por termopanel",
      detalle:
        "Quiero saber si la comunidad tiene alguna cotización marco para cambiar ventanas, o si cada uno lo hace " +
        "por su cuenta. Con el frío del invierno se hace necesario.",
      estado: "ABIERTA",
      offset: -2,
    },
  ];

  await prisma.solicitud.createMany({
    data: solicitudes.map((s) => ({
      titulo: s.titulo,
      detalle: s.detalle,
      estado: s.estado,
      respuesta: s.respuesta,
      unidadId: unidadId(s.numero),
      createdAt: diaLocal(ahora, s.offset),
    })),
  });
}

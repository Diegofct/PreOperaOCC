/**
 * La bitácora diaria de obra.
 *
 * Sustituye a la **bitácora por máquina**. Lo que antes era un documento por
 * equipo y día es ahora uno por **obra** y día, con la maquinaria dentro como
 * una sección entre siete: maquinaria, personal, actividades, clima, control de
 * calidad, notas y la fotografía del día.
 *
 * ── Por qué el archivo se sigue llamando «partes» ──
 *
 * Durante el desarrollo, a este documento se le dijo «parte» en la interfaz para
 * distinguirlo del formato viejo. No funcionó —en la obra nadie lo llama así— y
 * el 2026-09-23 se volvió a «bitácora» en todo lo que lee una persona (004/RF-90,
 * RF-91). Lo que **no** se renombró fue el código: este archivo, la ruta
 * `/api/panel/partes`, la tabla `partes_de_obra` y los tipos `Parte*` conservan
 * la palabra vieja. Renombrarlos era un diff de cientos de líneas que no cambia
 * nada de lo que ve OCC, y la tabla tiene evidencia escrita apuntándole.
 *
 * La regla, por si hay que tocar esto otra vez: **si lo lee una persona, dice
 * bitácora; si lo lee el compilador, dice parte.**
 *
 * ── Por qué cada sección guarda por su cuenta ──
 *
 * La bitácora se llena a lo largo de la tarde, no de una sentada: el residente
 * apunta las máquinas a media mañana, el personal cuando sale la gente y las
 * actividades al final. Un único botón de guardar al fondo obligaría a tenerlo
 * todo escrito antes de asegurar nada, y una tarde de trabajo se pierde con
 * cerrar el navegador. Cada sección viaja sola y reemplaza solo lo suyo.
 *
 * ── Sobre el día ──
 *
 * La fecha por defecto la decide el servidor, no este navegador: quien mira el
 * panel puede estar en otra ciudad y la bitácora es de la jornada de la obra.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { FuentePanel, Panel, Spacing, TextoPanel } from "@/constants/theme";
import { idDeFila, type OrigenWhatsapp, type ViajeDelParte } from "@/features/bitacoras/tipos";
import { EtiquetaDeEstado, EtiquetaDeVeredicto } from "@/features/laboratorio/etiquetas";
import type { GranulometriaDelParte } from "@/features/laboratorio/tipos";
import {
  formatearAbscisa,
  OPCIONES_DE_PR,
} from "@/shared/rules/cantera";
import {
  CONDICIONES_CLIMA,
  ENSAYOS_DE_CALIDAD,
  NOVEDADES_DE_PERSONAL,
  nombreDeNovedad,
  type NovedadDePersonal,
} from "@/shared/catalogos/bitacora";
import {
  horasDeLaPersona,
  horasLegibles,
  validarFranjas,
  mensajeDeFranja,
} from "@/shared/rules/horas";
import {
  avanceDeMedidor,
  avisoDeLecturaInicial,
  ETIQUETA_MEDIDOR,
  fechaDeJornada,
  horasDeMaquina,
  medidorDeClase,
  mensajeDeAvance,
  sumarDias,
  UNIDAD_DE_MEDIDOR,
  validarAvance,
} from "@/shared/rules/jornada";
import { nombreDeCargo } from "@/shared/catalogos/cargos";
import {
  calcularDimensiones,
  resolverCantidad,
  type OrigenDeCantidad,
} from "@/shared/rules/dimensiones";
import {
  ACTIVIDADES_DEL_PRESUPUESTO,
  actividadPorItem,
  CLAVE_OTRA_ACTIVIDAD,
  etiquetaDeActividad,
  etiquetaDeUnidad,
  UNIDADES_DE_ACTIVIDAD,
} from "@/shared/catalogos/presupuesto";
import {
  actividadDelCatalogo,
  catalogoFijo,
  opcionDeActividad,
  type CatalogoDeActividades,
} from "@/shared/rules/actividades-de-obra";
import { identificacionDeFila } from "@/shared/rules/vehiculos";
import { escritoDistinto } from "@/shared/rules/whatsapp";
import { leerLectura, mostrarLectura } from "@/shared/rules/lecturas";
import { alcanza } from "@/shared/rules/permisos";
import { lecturaDelApartadoDeObra, NOMBRE_DE_SECCION_DE_OBRA } from "@/shared/rules/apartados-de-obra";
import { avisoDeFilaRepetida } from "@/shared/rules/completar-de-obra";
import { avisoDeSinConfirmar, type RenglonDelDiaSinConfirmar } from "@/shared/rules/por-confirmar";
import type { SegundoDelDia } from "@/shared/rules/segundo-reporte";
import { seOfreceEnSelectores } from "@/shared/rules/ficha";
import {
  bloqueosDelCierre,
  faltasDeActividad,
  faltasDelEnsayo,
  LARGO_DEL_MOTIVO_SIN_REGISTRO,
  rotuloSinRegistro,
  SECCIONES_CON_MARCA,
  SECCIONES_SOLO_SIN_CONFIRMAR,
  seccionDelApartadoDeObra,
  seccionesDelParte,
  textoSinRegistro,
  TITULO_DE_SECCION,
  TITULO_DE_LOS_SEGUNDOS,
  TITULO_DEL_ANEXO,
  type IdDeSeccion,
  type CampoDeActividad,
  type SeccionSinRegistro,
  type CampoDeEnsayo,
  type UbicacionPorValidar,
} from "@/shared/rules/parte";

import { useObraDeLaRuta } from "@/features/empresas/contexto-empresa";

import { useAvisos } from './avisos';
import { AccionesPorConfirmar } from "./whatsapp/acciones-por-confirmar";
import { RenglonesPorConfirmar, type LecturaDeRenglon } from "./whatsapp/renglon-por-confirmar";
import { DecisionesDeSegundo } from "./whatsapp/decisiones-de-segundo";
import { SegundoReporte } from "./whatsapp/segundo-reporte";
import { api, ErrorApi, mensajeDe } from "./cliente-api";
import {
  Acciones,
  Ayuda,
  AccionesFormulario,
  FilaDeFormulario,
  FilaDeSeccion,
  RenglonDeCampos,
  Aviso,
  Boton,
  Campo,
  CampoObservacion,
  Confirmacion,
  Casilla,
  Celda,
  Etiqueta,
  Formulario,
  Seccion,
  Selector,
  SelectorDeHora,
  Tabla,
  type Columna,
} from "./componentes";
import {
  DisposicionConIndice,
  IndiceDeSecciones,
  MarcoDeSecciones,
  PieDeSeccion,
  SeccionEnMarco,
  useSaltoASeccion,
} from "./secciones-con-indice";
import type {
  ActividadDelParteFila,
  BitacoraFila,
  EnsayoDelParteFila,
  FilaDeControlDeCalidadFila,
  MaterialDelParteFila,
  CanteraDelParteFila,
  GranulometriaDelParteFila,
  DiaDeObra,
  FotosDelDiaFila,
  JornadaFila,
  ObraFila,
  ParteEditado,
  ParteFila,
  PersonaFila,
  VehiculoFila,
} from "./contratos";
import { FotosDelDia } from "./fotos-del-dia";
import { MarcoPantalla, useListado, type Listado } from "./marco";
import { SubirFoto } from "./subir-foto";
import { usePersona } from "./sesion";

/** Vacío es ausencia, no cero. */
function aNumero(texto: string): number | null {
  const limpio = texto.trim();
  if (limpio === "") return null;
  const valor = Number(limpio);
  return Number.isFinite(valor) ? valor : null;
}

/**
 * Área y volumen de una fila de actividad, tal como los ve quien la llena.
 *
 * Es la misma regla que aplica el servidor al guardar (`calcularDimensiones`),
 * así que lo que la pantalla enseña calculado es lo que queda guardado.
 */
function medidasDe(fila: FilaActividad) {
  return calcularDimensiones({
    longitud: aNumero(fila.longitud),
    ancho: aNumero(fila.ancho),
    alto: aNumero(fila.alto),
    area: aNumero(fila.area),
    volumen: aNumero(fila.volumen),
  });
}

/**
 * La clave de la unidad de una fila: la del presupuesto, la elegida en «otra», o
 * ninguna si todavía no se eligió (spec 004, RF-66, RF-70).
 */
function unidadDe(fila: FilaActividad, catalogo: CatalogoDeActividades = catalogoFijo()): string | null {
  if (fila.clave === CLAVE_OTRA_ACTIVIDAD) return fila.unidad || null;
  // Con presupuesto, la del ítem en su capítulo (spec 031); si no, la de la lista fija.
  const delCatalogo = actividadDelCatalogo(catalogo, fila.clave, fila.capituloId || null);
  return delCatalogo?.unidad ?? actividadPorItem(fila.clave)?.unidad ?? null;
}

/**
 * La cantidad tal como la ve quien llena la fila: la escrita si hay, y si no, la de
 * su medida. La misma regla que aplica el servidor (spec 021, RF-99 y RF-100).
 */
function cantidadDe(fila: FilaActividad, catalogo?: CatalogoDeActividades) {
  return resolverCantidad(unidadDe(fila, catalogo), medidasDe(fila), aNumero(fila.cantidad));
}

/** La cantidad guardada como se pinta al abrir: vacía si es la que dan sus medidas. */
function cantidadInicial(a: {
  clave: string;
  unidad?: string;
  cantidad?: number | null;
  longitud: number | null;
  ancho: number | null;
  alto: number | null;
  area: number | null;
  volumen: number | null;
}): string {
  if (a.cantidad === null || a.cantidad === undefined) return "";
  // La unidad guardada con la fila, que vale también para un ítem del presupuesto de la
  // obra que no está en la lista fija (spec 031); sin ella, la de la lista fija.
  const unidad =
    UNIDADES_DE_ACTIVIDAD.find((u) => u.etiqueta === a.unidad)?.id ??
    (a.clave === CLAVE_OTRA_ACTIVIDAD ? null : (actividadPorItem(a.clave)?.unidad ?? null));
  const { calculada } = resolverCantidad(
    unidad,
    calcularDimensiones({
      longitud: a.longitud,
      ancho: a.ancho,
      alto: a.alto,
      area: a.area,
      volumen: a.volumen,
    }),
    null,
  );
  return calculada !== null && calculada === a.cantidad ? "" : String(a.cantidad);
}

/** Debajo de la cantidad: de dónde sale si está vacía, o la calculada si se escribió otra. */
function ayudaDeCantidad(cantidad: ReturnType<typeof cantidadDe>): string | undefined {
  if (cantidad.calculada === null || !cantidad.origen) return undefined;
  if (cantidad.cantidadCalculada) return `${AYUDA_DE_CANTIDAD[cantidad.origen]}: ${cantidad.calculada}`;
  return cantidad.cantidad === cantidad.calculada
    ? undefined
    : `Calculada: ${cantidad.calculada}`;
}

const AYUDA_DE_CANTIDAD: Record<OrigenDeCantidad, string> = {
  volumen: "Del volumen",
  area: "Del área",
  longitud: "De la longitud",
};

/* ------------------------------------------------------------------------ */

type FilaMaquina = {
  vehiculoId: string;
  inicial: string;
  final: string;
  /** Lo que pasó con la máquina ese día (spec 004, RF-45). */
  observaciones: string;
  /**
   * Quién la operó (spec 021). Todavía no se elige aquí —lo pinta la tarea T23—,
   * pero se devuelve tal como llegó: la sección se reemplaza entera al guardar, y
   * sin esto guardar a mano borraría el operador que puso una aprobación.
   */
  operadorId: string | null;
};
type FilaPersona = {
  usuarioId: string;
  entrada: string;
  salida: string;
  /** Lo que explica sus horas ese día (spec 016, RF-26). Opcional. */
  observaciones: string;
  /** Las horas como las reporta la obra, como se escriben (spec 025, RF-1 a RF-3). */
  horasLaboradas: string;
  extraDiurnas: string;
  extraNocturnas: string;
  /** Spec 025, RF-18. */
  novedad: NovedadDePersonal | null;
};

/** Una fila de personal vacía: en blanco a propósito (ver «Añadir persona»). */
function personaEnBlanco(usuarioId: string): FilaPersona {
  return {
    usuarioId,
    entrada: "",
    salida: "",
    observaciones: "",
    horasLaboradas: "",
    extraDiurnas: "",
    extraNocturnas: "",
    novedad: null,
  };
}

/** Unas horas tal como se escriben: «8», «8.5» u «8,5». */
function horasDeCampo(texto: string): number | null {
  return aNumero(texto.replace(",", "."));
}

/** Unas horas guardadas, para escribirlas en su campo. */
function campoDeHoras(horas: number | null | undefined): string {
  return typeof horas === "number" ? String(horas) : "";
}

const OPCIONES_DE_NOVEDAD = NOVEDADES_DE_PERSONAL.map((n) => ({ valor: n.id, etiqueta: n.nombre }));
type FilaActividad = {
  /**
   * Nace en el navegador al pulsar «Añadir actividad», no al guardar: es a lo
   * que apunta la foto, y así la foto se puede subir antes de guardar
   * (spec 004, RF-47). El servidor lo conserva.
   */
  id: string;
  clave: string;
  /** El capítulo del presupuesto vigente (spec 031, RF-59); vacío con el catálogo fijo o en las viejas. */
  capituloId: string;
  texto: string;
  /** La clave de la unidad elegida. Solo en «otra»; en las demás la pone el presupuesto. */
  unidad: string;
  /** Lo escrito a mano. Solo cuenta si no se puede tomar de una medida. */
  cantidad: string;
  descripcion: string;
  observaciones: string;
  longitud: string;
  ancho: string;
  alto: string;
  area: string;
  volumen: string;
  /**
   * La fila tal como se guardó, si es de antes de los catálogos de OCC (RF-71): se
   * enseña de solo lectura y viaja solo con su id, para que el servidor la conserve.
   */
  heredada: ActividadDelParteFila | null;
};
type FilaClima = { condicion: string; desde: string; hasta: string };
type FilaControlDeCalidad = {
  id: string;
  /** El id del catálogo; vacío hasta que se elige. */
  ensayo: string;
  observacion: string;
  /** Cuándo, quién y dónde (cambio del 2026-09-22, RF-84 a RF-87). Vacíos hasta elegir. */
  horaInicio: string;
  horaFin: string;
  responsable: string;
  /** Qué forma de ubicación se está llenando; solo esa viaja (RF-87; tramo, 025/RF-31). */
  tipoUbicacion: "pr" | "tramo" | "lugar";
  pr: number | null;
  /** Escritos: cualquier valor de 0 a 999 (025/RF-32). */
  metros: string;
  /** El fin del tramo (025/RF-31). */
  prHasta: number | null;
  metrosHasta: string;
  lugar: string;
  /** Edad, resultado, unidad y si cumple (025/RF-34 a RF-36), como se escriben. */
  edadDias: string;
  resultado: string;
  unidad: string;
  cumple: "si" | "no" | null;
  /**
   * Guardado antes del 2026-09-22, sin horas, responsable ni ubicación (RF-89): se
   * sigue editando su ensayo y su observación, sin pedirle lo que no tiene.
   */
  anterior: boolean;
  /**
   * El material tal como se guardó, si la fila es de antes de que la sección fuera
   * de ensayos (RF-63): se ve de solo lectura y viaja solo con su id.
   */
  heredado: MaterialDelParteFila | null;
};

export default function PantallaPartes() {
  const persona = usePersona();
  const rol = persona?.rol ?? "operador";
  const esGerencia = alcanza(rol, "obras", "escribir");

  // Spec 024, RF-59: el historial de WhatsApp abre la bitácora de un día y una obra.
  const enlace = useLocalSearchParams<{ fecha?: string; obraId?: string }>();
  const [fecha, setFecha] = useState(
    enlace.fecha && /^\d{4}-\d{2}-\d{2}$/.test(enlace.fecha) ? enlace.fecha : fechaDeJornada(),
  );
  const [obraId, setObraId] = useState<string | null>(enlace.obraId ?? null);
  // Spec 033, RF-19: dentro de una obra de Proyectos manda la obra de la dirección, y no
  // hay selector.
  const obraDeLaRuta = useObraDeLaRuta();

  const dia = useListado<DiaDeObra>(
    useCallback(async () => [await api.partes.delDia(fecha)], [fecha]),
  );
  const vehiculos = useListado<VehiculoFila>(
    useCallback(() => api.vehiculos.listar(), []),
  );
  const personas = useListado<PersonaFila>(
    useCallback(() => api.personas.listar(), []),
  );
  const obras = useListado<ObraFila>(
    useCallback(
      () => (esGerencia ? api.obras.listar() : Promise.resolve([])),
      [esGerencia],
    ),
  );

  const partes = dia.datos[0]?.partes ?? [];

  /*
   * Cuál de las bitácoras del día se está mirando (004/RF-92 a RF-96).
   *
   * ── El defecto que esto arregla ──
   *
   * Aquí había una sola línea: `partes.find((p) => !p.anuladoEn) ?? partes[0]`.
   * El servidor manda **todas** las bitácoras del día que la sesión alcanza
   * —para la gerencia, las de todas las obras—, y esa línea se quedaba con la
   * primera y tiraba el resto. Con dos obras trabajando el mismo día, la
   * segunda era invisible en el panel aunque estuviera guardada, y RF-34
   * llevaba prometiendo desde el 2026-09-09 que la gerencia podía consultar la
   * de *cualquier* obra.
   *
   * También escondía las anuladas: `find(!anuladoEn)` prefiere una viva de otra
   * obra antes que la anulada de la que se quería ver (RF-96).
   *
   * El residente no elige nada: el servidor ya le manda solo la suya.
   */
  const obraMirada = obraDeLaRuta ?? obraId ?? partes[0]?.obraId ?? null;
  const deLaObra = obraMirada ? partes.filter((p) => p.obraId === obraMirada) : partes;
  // Dentro de una misma obra sigue mandando la viva sobre la anulada: es el
  // modelo de RF-7 —se anula y se abre otra— y no cambia.
  const parte = deLaObra.find((p) => !p.anuladoEn) ?? deLaObra[0] ?? null;

  /**
   * Qué tiene cada obra ese día, para leerlo en el desplegable sin entrar
   * (RF-92). Sin esto hay que abrir obra por obra para saber cuáles faltan por
   * llenar, que es justo lo que la gerencia mira.
   */
  function loQueTieneEseDia(idObra: string): string | undefined {
    const suyas = partes.filter((p) => p.obraId === idObra);
    const viva = suyas.find((p) => !p.anuladoEn);
    if (viva) return viva.cerradoEn ? 'Cerrada' : 'Abierta';
    return suyas.length > 0 ? 'Anulada' : undefined;
  }

  const esHoy = fecha === fechaDeJornada();
  const cerrado = Boolean(parte?.cerradoEn);
  const anulado = Boolean(parte?.anuladoEn);
  const editable = Boolean(parte) && !cerrado && !anulado;

  /**
   * ¿La obra de la bitácora lleva control de cantera? (spec 017, RF-12, RF-16.)
   *
   * La gerencia lo lee de la obra —lleva todas—; el residente, de su sesión, que es
   * la de su obra y es lo único que tiene: no puede listar obras.
   *
   * **Solo esconde la sección de una bitácora abierta.** Una cerrada o anulada enseña lo
   * que fijó ese día, que es evidencia y no depende de lo que la obra lleve hoy.
   */
  const obraDelParte = obras.datos.find((o) => o.id === parte?.obraId) ?? null;
  const llevaCantera = esGerencia
    ? (obraDelParte?.canteraActivo ?? true)
    : (persona?.modulosDeObra.cantera ?? true);
  const llevaAlmacen = esGerencia
    ? (obraDelParte?.almacenActivo ?? true)
    : (persona?.modulosDeObra.almacen ?? true);
  const muestraCantera = Boolean(parte) && (llevaCantera || cerrado || anulado);

  /** Para que el índice pueda llevar la vista a una sección. */
  const desplazamiento = useRef<ScrollView | null>(null);
  const salto = useSaltoASeccion(desplazamiento);
  const [seccionActiva, setSeccionActiva] = useState<string | null>(null);
  /** Bitácoras del formato viejo **cerradas** ese día. Las abiertas no cuentan. */
  const [historicoCerradas, setHistoricoCerradas] = useState(0);

  /**
   * La sección «Fotografía del día» (spec 027, cambio del 2026-10-14): las de WhatsApp, las
   * subidas en el panel y las principales viejas —también las que se subieron por actividad
   * antes de la spec 039 (RF-5)—, juntas y sin las quitadas. Se pide aquí y no dentro de la
   * sección porque el índice y los bloqueos del cierre cuentan cuántas hay (RF-41).
   */
  const seccionDeFotos = useListado<FotosDelDiaFila>(
    useCallback(
      () => (parte ? api.partes.fotosDelDia(parte.id).then((r) => [r]) : Promise.resolve([])),
      [parte],
    ),
  );
  const fotosDelDia = seccionDeFotos.datos[0]?.fotos ?? [];

  /**
   * Los viajes de cantera del día (spec 010), pedidos aquí por la misma razón que
   * las fotos: el índice necesita su conteo (RF-28). La sección los recibe ya
   * decididos —vigentes, fijados o el aviso— por `canteraDelParte` en el servidor.
   */
  const cantera = useListado<CanteraDelParteFila>(
    useCallback(
      () => (parte ? api.partes.cantera(parte.id).then((c) => [c]) : Promise.resolve([])),
      [parte],
    ),
  );
  const seccionCantera = cantera.datos[0] ?? null;
  // Para el índice: `null` mientras carga («comprobando»); sin entrada si la
  // bitácora se cerró antes del módulo, donde no hay viajes que contar.
  const conteoCantera = cantera.cargando
    ? null
    : seccionCantera?.estado === "antes_del_control"
      ? undefined
      : (seccionCantera?.viajes.length ?? 0);

  /**
   * Los ensayos de granulometría del día, del módulo Laboratorio (spec 018, RF-106
   * a RF-112). Pedidos aquí, como los viajes, porque cuentan para el índice y para
   * el cierre (RF-110). El servidor ya decide qué entra: vigentes con el parte
   * abierto —ninguno si la obra no lleva laboratorio (RF-15)—, fijados si se cerró.
   */
  const granulometrias = useListado<GranulometriaDelParteFila>(
    useCallback(
      () =>
        parte
          ? api.partes.granulometrias(parte.id).then((g) => [g])
          : Promise.resolve([]),
      [parte],
    ),
  );
  const seccionGranulometrias = granulometrias.datos[0] ?? null;
  // Mientras cargan cuentan cero: la sección a mano sigue mandando, y el servidor
  // vuelve a contarlos al cerrar, así que nada se cierra por un conteo a medias.
  const ensayosDelModulo = seccionGranulometrias?.ensayos.length ?? 0;

  /**
   * Lo que el índice enseña. Sale de `shared/rules/parte`, que es la misma regla
   * que decide qué impide cerrar — así el índice y el servidor no discrepan.
   *
   * Refleja **lo guardado**, no lo tecleado: cada sección arranca de la bitácora y a
   * partir de ahí manda lo suyo, y al guardar se recarga el día. Encender una
   * entrada por algo escrito y sin guardar sería decir que está lista cuando
   * todavía se pierde al cerrar el navegador.
   */
  // Spec 061: los segundos reportes van aparte, y sus renglones no salen también en las secciones.
  // Los que llegaron con el día cerrado se leen en el anexo.
  const segundosDelDia = (parte?.segundos ?? []).filter((s) => parte?.sinConfirmar.some((r) => s.renglones.includes(r.id)));
  const segundosDelAnexo = (parte?.segundos ?? []).filter((s) => parte?.anexo.some((r) => s.renglones.includes(r.id)));
  const deSegundos = new Set((parte?.segundos ?? []).flatMap((s) => s.renglones));

  const secciones = seccionesDelParte({
    maquinaria: parte?.maquinaria.length ?? 0,
    personal: parte?.personal.length ?? 0,
    actividades: parte?.actividades.length ?? 0,
    clima: parte?.clima.length ?? 0,
    laboratorio: parte?.laboratorio.length ?? 0,
    // Los ensayos del módulo llenan Control Calidad de Obra (spec 018, RF-110).
    ensayosDelModulo,
    notas: parte?.notas ?? "",
    // Con la marca, lo que no se exige sale como «no aplica» (RF-54).
    sinTrabajo: parte?.sinTrabajo ?? false,
    // Spec 032: la sección vacía a propósito, con su motivo guardado.
    actividadesNoAplican: Boolean(parte?.sinActividades && parte.motivoSinActividades),
    ensayosNoAplican: Boolean(parte?.sinEnsayos && parte.motivoSinEnsayos),
    // Spec 039 (RF-14): Maquinaria, Personal, Notas y Fotografía, igual, con su motivo.
    noAplican: Object.fromEntries(
      SECCIONES_CON_MARCA.map((s) => [s, Boolean(parte?.seccionesSinRegistro?.[s]?.motivo?.trim())]),
    ),
    // Mientras cargan es `null`: «comprobando», nunca «sin registrar».
    fotos: seccionDeFotos.cargando ? null : fotosDelDia.length,
    historicoCerradas,
    cerrado,
    anulado,
    // Spec 060: una sección con solo renglones sin confirmar no está vacía.
    sinConfirmar: parte?.sinConfirmar,
    segundos: segundosDelDia.length,
    anexo: parte?.anexo.length,
    // Solo hay sección de cantera con una bitácora en pantalla, y solo si la obra la
    // lleva o si la bitácora ya fijó sus viajes (spec 017, RF-12).
    cantera: muestraCantera ? conteoCantera : undefined,
  });

  /**
   * Qué falta para poder cerrar, dicho **antes** de que alguien pulse Cerrar.
   *
   * Sale de `bloqueosDelCierre`, que es literalmente la misma función que llama
   * la ruta de cierre para rechazar. No es una copia ni una aproximación: si el
   * índice dijera una cosa y el servidor otra, el residente no sabría a cuál
   * hacerle caso.
   */
  //
  // Mientras las fotos cargan no se evalúa: diría «falta la fotografía del día»
  // durante el segundo en que todavía no se sabe si la hay.
  const bloqueos =
    parte && !cerrado && !anulado && !seccionDeFotos.cargando && !granulometrias.cargando
      ? bloqueosDelCierre({ ...parte, ensayosDelModulo }, {
          delDia: fotosDelDia.length,
        })
      : [];

  /* ── Lo de WhatsApp sin confirmar, en su sección (spec 060) ── */

  const puedeAtender = editable && alcanza(rol, "whatsapp", "aprobar");
  const nombres = {
    equipo: (id: string) => {
      const equipo = vehiculos.datos.find((v) => v.id === id);
      const guardado = parte?.maquinaria.find((m) => m.vehiculoId === id)?.codigo;
      return equipo || guardado ? nombreDeLaMaquina(equipo, guardado, editable) : undefined;
    },
    persona: (id: string) => personas.datos.find((p) => p.id === id)?.nombreCompleto,
  };
  const leerApartado = (r: RenglonDelDiaSinConfirmar): LecturaDeRenglon => {
    const otra = r.repiteA ? parte?.maquinaria.find((m) => (m.id ?? m.vehiculoId) === r.repiteA) : null;
    return {
      ...lecturaDelApartadoDeObra(r.seccion, r.datos, nombres),
      seccion: NOMBRE_DE_SECCION_DE_OBRA[r.seccion],
      repiteA: otra ? `${nombres.equipo(otra.vehiculoId) ?? otra.codigo}, que ya está en «${TITULO_DE_SECCION.maquinaria}».` : null,
    };
  };

  /**
   * Completar un renglón le añade una fila a su sección **en el servidor**, y cada sección guarda
   * entera la lista que tiene en pantalla: sin volver a montarla, el siguiente «Guardar» borraría lo
   * recién confirmado. Se monta cuando llega el día con esa fila, y solo esa sección, para no
   * perder lo que se esté escribiendo en las demás. Un segundo reporte puede cambiarlas todas (061).
   */
  const [vueltas, setVueltas] = useState<Partial<Record<IdDeSeccion, number>>>({});
  const [porMontar, setPorMontar] = useState<{ ids: readonly IdDeSeccion[]; antes: ParteFila } | null>(null);
  if (porMontar && parte && parte !== porMontar.antes) {
    setPorMontar(null);
    setVueltas((v) => ({ ...v, ...Object.fromEntries(porMontar.ids.map((id) => [id, (v[id] ?? 0) + 1])) }));
  }

  const apartadosDe = (id: IdDeSeccion) =>
    (parte?.sinConfirmar ?? []).filter((r) => !deSegundos.has(r.id) && seccionDelApartadoDeObra(r.seccion) === id);
  /** Cada segundo reporte, con los renglones suyos que estén en esa lista (spec 061). */
  const losSegundos = (lista: readonly SegundoDelDia[], renglones: readonly RenglonDelDiaSinConfirmar[], titulo?: string) =>
    parte
      ? lista.map((s) => (
          <SegundoReporte
            key={s.id}
            segundo={s}
            renglones={renglones.filter((r) => s.renglones.includes(r.id))}
            fecha={parte.fecha}
            leer={leerApartado}
            titulo={titulo}
            decisiones={
              puedeAtender ? (
                <DecisionesDeSegundo
                  segundo={s}
                  fecha={parte.fecha}
                  alDecidir={() => {
                    setPorMontar({ ids: [...SECCIONES_QUE_SE_MONTAN, "notas"], antes: parte });
                    if (muestraCantera) cantera.recargar();
                    seccionDeFotos.recargar();
                    dia.recargar();
                  }}
                />
              ) : null
            }
          />
        ))
      : null;
  const porConfirmar = (id: IdDeSeccion, nota?: string) =>
    parte ? (
      <RenglonesPorConfirmar
        renglones={apartadosDe(id)}
        fecha={parte.fecha}
        leer={leerApartado}
        nota={
          nota ??
          (puedeAtender && SECCIONES_QUE_SE_MONTAN.includes(id)
            ? "Si tiene cambios sin guardar en esta sección, guárdelos antes de completar un renglón."
            : null)
        }
        acciones={
          puedeAtender
            ? (r, lectura) => (
                <AccionesPorConfirmar
                  deObra
                  sinModulo={
                    (r.seccion === "viajes" && !llevaCantera) || (r.seccion === "almacen" && !llevaAlmacen)
                  }
                  avisoDelEquipo={(elegido) => avisoDeFilaRepetida(parte, r.seccion, elegido, r)}
                  renglon={r}
                  titulo={lectura.titulo}
                  fecha={parte.fecha}
                  alCambiar={(guardado) => {
                    if (guardado) setPorMontar({ ids: [id], antes: parte });
                    if (guardado && id === "cantera") cantera.recargar();
                    dia.recargar();
                  }}
                />
              )
            : undefined
        }
      />
    ) : null;
  /** Una banda que solo existe por sus renglones sin confirmar. */
  const bandaSinConfirmar = (id: IdDeSeccion, titulo: string, nota?: string) =>
    apartadosDe(id).length > 0 ? (
      <SeccionEnMarco id={id} titulo={titulo} alMedir={salto.alMedirBanda}>
        {porConfirmar(id, nota)}
      </SeccionEnMarco>
    ) : null;

  async function abrir() {
    await dia.ejecutar(() => api.partes.abrir(fecha, obraMirada ?? undefined));
  }

  return (
    <MarcoPantalla
      modulo="bitacoras"
      titulo="Bitácora diaria de obra"
      descripcion="Qué se hizo hoy en la obra: máquinas, personal, actividades, clima y control de calidad. Se llena a lo largo del día y se cierra al terminar la jornada."
      error={dia.error ?? vehiculos.error ?? personas.error ?? obras.error}
      cargando={dia.cargando || vehiculos.cargando || personas.cargando}
      refDesplazamiento={desplazamiento}
      // Spec 050, RF-30: abrir la bitácora del día es la acción principal mientras ese día no tiene.
      acciones={
        !parte && !dia.cargando ? (
          <Boton titulo="Abrir la bitácora de este día" onPress={abrir} deshabilitado={esGerencia && !obraMirada} />
        ) : undefined
      }
    >
      <Seccion titulo={`Día ${fecha}`}>
        <Acciones>
          <Boton
            titulo="◀ Día anterior"
            tono="secundario"
            onPress={() => setFecha(sumarDias(fecha, -1))}
          />
          <Boton
            titulo="Día siguiente ▶"
            tono="secundario"
            onPress={() => setFecha(sumarDias(fecha, 1))}
            deshabilitado={esHoy}
          />
          {!esHoy ? (
            <Boton
              titulo="Volver a hoy"
              tono="secundario"
              onPress={() => setFecha(fechaDeJornada())}
            />
          ) : null}
        </Acciones>

        {/* El selector va fuera del `parte ? …` a propósito: antes desaparecía
            en cuanto ese día existía una bitácora, y entonces no había forma de
            ver la de otra obra ni de abrir la que faltaba (RF-92, RF-95). */}
        {esGerencia && !obraDeLaRuta ? (
          <Formulario>
            <Selector
              etiqueta="Obra"
              valor={obraMirada}
              opciones={obras.datos.map((o) => ({
                valor: o.id,
                etiqueta: o.nombre,
                // Qué tiene ese día; sin nada, su código, que es lo que se
                // usaba antes para distinguirlas.
                detalle: loQueTieneEseDia(o.id) ?? o.codigo,
              }))}
              onChange={setObraId}
              vacio="Elija la obra"
              ancho={320}
            />
          </Formulario>
        ) : null}

        {parte ? (
          <View style={estilos.cabecera}>
            {/* Siempre se dice de qué obra es, aunque ese día solo haya una
                (RF-93): con el selector encima, no decirlo deja dudando si lo
                que se mira es lo que se eligió. */}
            <Text style={estilos.obra}>{parte.obraNombre ?? "Sin obra"}</Text>
            {anulado ? (
              <Etiqueta tono="malo">Anulado</Etiqueta>
            ) : cerrado ? (
              <Etiqueta tono="bueno">Cerrado</Etiqueta>
            ) : (
              <Etiqueta tono="atencion">Abierto</Etiqueta>
            )}
            {parte.usuarioNombre ? (
              <Text style={estilos.apoyo}>Lo lleva {parte.usuarioNombre}</Text>
            ) : null}
          </View>
        ) : (
          <Ayuda>Este día todavía no tiene bitácora. Se abre con el botón de arriba.</Ayuda>
        )}

        {anulado && parte?.motivoAnulacion ? (
          <Aviso tono="info">
            {parte.anuladoPorNombre ? `Anulado por ${parte.anuladoPorNombre}: ` : 'Anulado: '}
            {parte.motivoAnulacion}
          </Aviso>
        ) : null}
      </Seccion>

      {parte ? (
        <DisposicionConIndice
          alMedir={salto.alMedirDisposicion}
          indice={
            <IndiceDeSecciones
              secciones={secciones}
              activa={seccionActiva}
              alElegir={(id) => {
                setSeccionActiva(id);
                salto.saltarA(id);
              }}
              pie={
                anulado ? (
                  <Etiqueta tono="neutro">Anulado</Etiqueta>
                ) : cerrado ? (
                  <Etiqueta tono="bueno">Cerrado</Etiqueta>
                ) : (
                  <>
                    <Etiqueta tono="atencion">Falta cerrar</Etiqueta>
                    {bloqueos.map((texto) => (
                      <Text key={texto} style={estilos.bloqueo}>
                        {texto}
                      </Text>
                    ))}
                  </>
                )
              }
            />
          }
        >
          <MarcoDeSecciones>
          {segundosDelDia.length > 0 ? (
            <SeccionEnMarco id="segundos" titulo={TITULO_DE_LOS_SEGUNDOS} alMedir={salto.alMedirBanda}>
              <Aviso tono="info">
                Este día ya tenía su reporte. Nada de lo que sigue cambia la bitácora mientras no se decida qué hacer con él.
              </Aviso>
              {losSegundos(segundosDelDia, parte.sinConfirmar)}
            </SeccionEnMarco>
          ) : null}
          <SeccionMaquinaria
            key={`maquinaria-${parte.id}-${vueltas.maquinaria ?? 0}`}
            sinConfirmar={porConfirmar('maquinaria')}
            parte={parte}
            vehiculos={vehiculos.datos.filter(
              (v) => v.obraId === parte.obraId || v.obraId === null,
            )}
            personas={personas.datos}
            editable={editable}
            alGuardar={dia.recargar}
            alMedir={salto.alMedirBanda}
          />
          <SeccionPersonal
            key={`personal-${parte.id}-${vueltas.personal ?? 0}`}
            sinConfirmar={porConfirmar('personal')}
            parte={parte}
            personas={personas.datos}
            editable={editable}
            alGuardar={dia.recargar}
            alMedir={salto.alMedirBanda}
          />
          <SeccionActividades
            key={`actividades-${parte.id}-${vueltas.actividades ?? 0}`}
            sinConfirmar={porConfirmar('actividades')}
            parte={parte}
            editable={editable}
            alGuardar={dia.recargar}
            alMedir={salto.alMedirBanda}
          />
          <SeccionClima
            key={`clima-${parte.id}-${vueltas.clima ?? 0}`}
            sinConfirmar={porConfirmar('clima')}
            parte={parte}
            editable={editable}
            alGuardar={dia.recargar}
            alMedir={salto.alMedirBanda}
          />
          <SeccionLaboratorio
            key={`laboratorio-${parte.id}-${vueltas.laboratorio ?? 0}`}
            sinConfirmar={porConfirmar('laboratorio')}
            parte={parte}
            editable={editable}
            alGuardar={dia.recargar}
            alMedir={salto.alMedirBanda}
            granulometrias={seccionGranulometrias}
          />
          {muestraCantera ? (
            <SeccionCantera
              seccion={seccionCantera}
              cargando={cantera.cargando}
              error={cantera.error}
              alMedir={salto.alMedirBanda}
              sinConfirmar={porConfirmar('cantera')}
            />
          ) : (
            // La obra no lleva el módulo, pero reportaron viajes (060/RF-10).
            bandaSinConfirmar('cantera', TITULO_DE_SECCION.cantera)
          )}
          {bandaSinConfirmar('almacen', SECCIONES_SOLO_SIN_CONFIRMAR.almacen, 'Todavía no están en el inventario.')}
          {bandaSinConfirmar('mantenimientos', SECCIONES_SOLO_SIN_CONFIRMAR.mantenimientos, 'Todavía no están en Mantenimientos.')}
          {bandaSinConfirmar('otros', SECCIONES_SOLO_SIN_CONFIRMAR.otros)}
          <SeccionNotas
            key={`notas-${parte.id}-${vueltas.notas ?? 0}`}
            sinConfirmar={porConfirmar('notas')}
            parte={parte}
            editable={editable}
            alGuardar={dia.recargar}
            alMedir={salto.alMedirBanda}
          />
          <SeccionFotoDelDia
            key={`foto-${parte.id}`}
            parte={parte}
            editable={editable}
            alMedir={salto.alMedirBanda}
            seccion={seccionDeFotos}
            alSubir={() => {
              seccionDeFotos.recargar();
              // La foto quita «No se tomaron fotos» (039/RF-13): la marca vive en la bitácora.
              dia.recargar();
            }}
            alGuardar={dia.recargar}
          />
          <Cierre
            // Lleva la marca de día sin trabajo en su estado: cambiar de día
            // tiene que montarla de nuevo, como a las demás secciones.
            key={`cierre-${parte.id}`}
            parte={parte}
            editable={editable}
            cerrado={cerrado}
            anulado={anulado}
            puedeAnular={alcanza(rol, "bitacoras", "anular")}
            alCambiar={dia.recargar}
            alMedir={salto.alMedirBanda}
          />
          {parte.anexo.length > 0 ? (
            <SeccionEnMarco id="anexo" titulo={TITULO_DEL_ANEXO} alMedir={salto.alMedirBanda}>
              <Ayuda>Esto no es parte de la bitácora cerrada ni la cambia.</Ayuda>
              {segundosDelAnexo.length > 0 && !anulado ? (
                <Ayuda>Para decidir qué hacer con un segundo reporte hay que anular la bitácora y abrir otra.</Ayuda>
              ) : null}
              {losSegundos(segundosDelAnexo, parte.anexo, TITULO_DE_LOS_SEGUNDOS)}
              <RenglonesPorConfirmar
                anexo
                renglones={parte.anexo.filter((r) => !deSegundos.has(r.id))}
                fecha={parte.fecha}
                leer={leerApartado}
              />
            </SeccionEnMarco>
          ) : null}
          <SeccionHistorico
            fecha={fecha}
            alContar={setHistoricoCerradas}
            alMedir={salto.alMedirBanda}
          />
          </MarcoDeSecciones>
        </DisposicionConIndice>
      ) : null}
    </MarcoPantalla>
  );
}

/* ------------------------------------------------------------------------ */
/* Control Cantera (spec 010)                                                */
/* ------------------------------------------------------------------------ */

/**
 * Los viajes de cantera de ese día en esa obra, **de solo lectura** (RF-26, RF-27).
 *
 * No hay botones: los viajes se registran y se anulan en su módulo, no aquí. Con
 * la bitácora abierta se ven los vigentes; cerrada, los que quedaron fijados al cerrar
 * (RF-29), aunque después se hayan registrado o anulado otros de ese día (RF-30).
 * Sin viajes, la sección lo dice en vez de quedar en blanco (RF-31, RF-37).
 */
function SeccionCantera({
  seccion,
  cargando,
  error,
  alMedir,
  sinConfirmar,
}: {
  seccion: CanteraDelParteFila | null;
  cargando: boolean;
  error: string | null;
  alMedir: (id: string, y: number) => void;
  sinConfirmar?: ReactNode;
}) {
  const viajes = seccion?.viajes ?? [];

  const columnasCantera: Columna<ViajeDelParte>[] = [
    { clave: "hora", titulo: "Hora", ancho: 70, pintar: (v) => <Celda>{v.hora}</Celda> },
    {
      // Spec 023, RF-47: el vale debajo de la volqueta, como en Control Cantera (una
      // columna propia no cabe en esta banda). Sin vale, o fijado antes de que
      // existiera, no se pinta nada (RF-49).
      clave: "volqueta", principal: true,
      titulo: "Volqueta y vale",
      ancho: 110,
      pintar: (v) => (
        <>
          <Celda>{v.volqueta}</Celda>
          {v.vale ? <Celda lineas={2}>{`Vale ${v.vale}`}</Celda> : null}
        </>
      ),
    },
    {
      clave: "conductor",
      titulo: "Conductor",
      ancho: 160,
      pintar: (v) => <Celda>{v.conductor}</Celda>,
    },
    {
      clave: "material",
      titulo: "Material",
      ancho: 150,
      pintar: (v) => <Celda>{v.material}</Celda>,
    },
    { clave: "origen", titulo: "Origen", ancho: 160, pintar: (v) => <Celda>{v.origen}</Celda> },
    {
      clave: "destino",
      titulo: "Destino",
      ancho: 180,
      pintar: (v) => (
        <Celda>
          {v.destinoObra && v.pr !== null && v.metros !== null
            ? `Obra, ${formatearAbscisa(v.pr, v.metros)}`
            : (v.destino ?? "—")}
        </Celda>
      ),
    },
  ];

  return (
    <SeccionEnMarco
      id="cantera"
      error={error}
      titulo={`${TITULO_DE_SECCION.cantera} (${viajes.length})`}
      alMedir={alMedir}
    >
      {cargando ? (
        <Aviso tono="info">Cargando los viajes de cantera…</Aviso>
      ) : seccion?.aviso ? (
        <Aviso tono="info">{seccion.aviso}</Aviso>
      ) : (
        <>
          <Tabla columnas={columnasCantera} filas={viajes} vacio="" />
          <Text style={estilos.apoyo}>
            {seccion?.estado === "fijados"
              ? "Fijados al cerrar la bitácora. Lo que se registre o anule después en Control Cantera no cambia esta lista."
              : "Se registran y se anulan en Control Cantera. Al cerrar la bitácora, esta lista queda fijada."}
          </Text>
        </>
      )}
      {sinConfirmar}
    </SeccionEnMarco>
  );
}

/* ------------------------------------------------------------------------ */
/* Histórico: las bitácoras por máquina de antes de la spec 004              */
/* ------------------------------------------------------------------------ */

/**
 * Lo que se registró cuando la bitácora era un documento por máquina.
 *
 * Se muestra de solo lectura y no se migra al formato nuevo: convertir aquellos
 * registros sería reescribir lo que ya se dio por cerrado. Aparece solo en los
 * días que tienen algo, para no ensuciar la pantalla con una sección vacía
 * todos los días de aquí en adelante.
 */
function SeccionHistorico({
  fecha,
  alContar,
  alMedir,
}: {
  fecha: string;
  /** Cuántas cerradas hay, para que el índice sepa si ofrecer esta entrada. */
  alContar: (cuantas: number) => void;
  alMedir: (id: string, y: number) => void;
}) {
  const jornada = useListado<JornadaFila>(
    useCallback(async () => [await api.bitacoras.delDia(fecha)], [fecha]),
  );

  /**
   * Solo las **cerradas** (spec 006 / RF-28).
   *
   * Una bitácora abierta no es evidencia: es un borrador que alguien empezó y
   * nunca terminó. Al mirar la base al planificar esta spec había seis, las seis
   * abiertas y todas de la misma semana en que se probaba este formato — restos
   * de pruebas, no trabajo registrado. Arrastrarlas al pie de la bitácora nueva todos
   * los días no conservaba nada y ensuciaba el documento.
   *
   * Lo que RF-36 de la spec 004 prometía sigue en pie: una bitácora cerrada de
   * verdad se sigue viendo. Y **ninguna fila se borra** — esto es un filtro de
   * pantalla, no una baja.
   */
  const bitacoras = (jornada.datos[0]?.bitacoras ?? []).filter(
    (b) => b.cerradaEn !== null && b.anuladoEn === null,
  );

  useEffect(() => {
    if (!jornada.cargando) alContar(bitacoras.length);
  }, [jornada.cargando, bitacoras.length, alContar]);

  if (jornada.cargando || bitacoras.length === 0) return null;

  const columnas: Columna<BitacoraFila>[] = [
    {
      clave: "equipo",
      titulo: "Equipo",
      ancho: 130,
      pintar: (b) => <Celda>{b.vehiculoCodigo}</Celda>,
    },
    {
      clave: "operador",
      titulo: "Operador",
      ancho: 170,
      pintar: (b) => <Celda>{b.operadorNombre ?? "—"}</Celda>,
    },
    {
      clave: "horometros",
      titulo: "Horómetros",
      ancho: 150,
      pintar: (b) => (
        <Celda>
          {b.horometroInicial ?? "—"} → {b.horometroFinal ?? "—"} h
        </Celda>
      ),
    },
    {
      clave: "horas",
      titulo: "Horas",
      ancho: 80,
      pintar: (b) => {
        const horas = horasDeMaquina(b.horometroInicial, b.horometroFinal);
        return <Celda>{horas === null ? "—" : `${horas} h`}</Celda>;
      },
    },
    {
      clave: "actividades",
      titulo: "Actividades",
      ancho: 210,
      pintar: (b) => (
        <Celda>{b.actividades.map((a) => a.nombre).join(", ") || "—"}</Celda>
      ),
    },
    {
      clave: "estado",
      titulo: "Estado",
      ancho: 110,
      pintar: (b) =>
        b.anuladoEn ? (
          <Etiqueta tono="malo">Anulada</Etiqueta>
        ) : b.cerradaEn ? (
          <Etiqueta tono="bueno">Cerrada</Etiqueta>
        ) : (
          <Etiqueta tono="atencion">Abierta</Etiqueta>
        ),
    },
  ];

  return (
    <SeccionEnMarco
      id="historico"
      titulo={`Bitácoras por máquina de ese día (${bitacoras.length})`}
      alMedir={alMedir}
      ultima
    >
      <Aviso tono="info">
        Registros del formato anterior, cuando la bitácora era un documento por
        máquina. Se conservan tal como se cerraron y no se pueden editar.
      </Aviso>
      <Tabla columnas={columnas} filas={bitacoras} vacio="" variante="desnuda" />
    </SeccionEnMarco>
  );
}

/* ------------------------------------------------------------------------ */
/* Maquinaria                                                                */
/* ------------------------------------------------------------------------ */

/** Las que guardan su lista entera: al completar un renglón se vuelven a cargar. */
const SECCIONES_QUE_SE_MONTAN: readonly IdDeSeccion[] = ["maquinaria", "personal", "actividades", "clima", "laboratorio"];

interface PropsSeccion {
  /** Dónde empieza esta banda, para que el índice pueda saltar a ella. */
  alMedir: (id: string, y: number) => void;
  parte: ParteFila;
  editable: boolean;
  alGuardar: () => void;
  /** Sus renglones de WhatsApp sin confirmar (spec 060), al pie. */
  sinConfirmar?: ReactNode;
}

/**
 * La marca de lo que se aprobó desde un reporte de WhatsApp (spec 021, RF-47). Con
 * texto y no solo con color: el color nunca es la única señal (constitución 7).
 */
function MarcaWhatsapp({ origen }: { origen?: OrigenWhatsapp }) {
  if (!origen) return null;
  return <Etiqueta tono="neutro">Desde WhatsApp</Etiqueta>;
}

/** El nombre del mensaje, si no era la placa completa (061/RF-36): quien revisa nota si era otra máquina. */
function ComoLaEscribieron({ maquina }: { maquina?: { codigo: string } }) {
  const escrito = maquina ? escritoDistinto(origenDe(maquina)?.escrito, maquina.codigo) : null;
  return escrito ? <Text style={estilos.apoyo}>{`Escribieron «${escrito}»`}</Text> : null;
}

/** El `origen` de una fila guardada, si lo tiene: los materiales anteriores no. */
function origenDe(fila: object | undefined): OrigenWhatsapp | undefined {
  return fila && "origen" in fila ? (fila.origen as OrigenWhatsapp | undefined) : undefined;
}

/**
 * Cómo se lee la máquina en su fila (spec 032). Abierta, con la placa de hoy del
 * vehículo (RF-15). Cerrada, con lo que quedó guardado en la bitácora, que es
 * evidencia y no cambia aunque después cambie la placa (RF-17).
 */
function nombreDeLaMaquina(
  equipo: VehiculoFila | undefined,
  guardado: string | undefined,
  editable: boolean,
): string {
  if (!editable && guardado) return guardado;
  if (!equipo) return guardado ?? "Equipo";
  return equipo.placa ? `${identificacionDeFila(equipo)} · ${equipo.tipoNombre}` : identificacionDeFila(equipo);
}

/**
 * Los anchos de los campos de una máquina: con la columna del nombre y la final, suman
 * el ancho de la fila a 1280 px con unos píxeles de holgura, para que quepa en un
 * renglón (spec 032, RF-4). La lectura, lo justo para «Odómetro inicial (km)».
 */
const ANCHO_OPERADOR = 151;
const ANCHO_LECTURA = 137;

function SeccionMaquinaria({
  parte,
  vehiculos,
  personas,
  editable,
  alGuardar,
  alMedir,
  sinConfirmar,
}: PropsSeccion & { vehiculos: VehiculoFila[]; personas: PersonaFila[] }) {
  const sinMaquinaria = useMarcaSinRegistro(parte, "maquinaria");
  // El error de guardar se pinta dentro de esta sección y no arriba de la
  // página, que es donde no lo ve quien acaba de pulsar Guardar (spec 007, RF-28).
  const [error, alFallar] = useState<string | null>(null);
  // El estado arranca de la bitácora y a partir de ahí manda lo que se teclea. No se
  // vuelve a sincronizar con un efecto a propósito: refrescar desde el servidor
  // mientras alguien escribe le borraría lo que está escribiendo. Cambiar de día
  // monta el componente de nuevo, porque lleva `key` con el id del parte.
  const [filas, setFilas] = useState<FilaMaquina[]>(() =>
    parte.maquinaria.map((m) => ({
      vehiculoId: m.vehiculoId,
      // Sin inicial, se propone la lectura anterior de la máquina (spec 039, RF-23); queda
      // escrita al guardar. Con punto decimal y sin miles (RF-17).
      inicial:
        m.medidorInicial === null
          ? mostrarLectura(parte.lecturasAnteriores[m.vehiculoId]?.valor)
          : mostrarLectura(m.medidorInicial),
      final: mostrarLectura(m.medidorFinal),
      // Los partes anteriores al 2026-09-14 no las traen.
      observaciones: m.observaciones ?? "",
      operadorId: m.operadorId ?? null,
    })),
  );
  const [guardando, setGuardando] = useState(false);

  const usados = new Set(filas.map((f) => f.vehiculoId));
  const libres = vehiculos.filter((v) => !usados.has(v.id));

  function cambiar(indice: number, campo: keyof FilaMaquina, valor: string) {
    setFilas(
      filas.map((f, i) => (i === indice ? { ...f, [campo]: valor } : f)),
    );
  }

  async function guardar() {
    setGuardando(true);
    try {
      await api.partes.guardar(parte.id, {
        ...cambiosDeLaMarca(sinMaquinaria),
        maquinaria: filas.map((f) => ({
          vehiculoId: f.vehiculoId,
          // Con coma o con punto, hasta dos decimales (spec 039, RF-15, RF-16).
          medidorInicial: leerLectura(f.inicial),
          medidorFinal: leerLectura(f.final),
          observaciones: f.observaciones,
          operadorId: f.operadorId,
        })),
      });
      alFallar(null);
      alGuardar();
    } catch (fallo) {
      alFallar(mensajeDe(fallo));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <SeccionEnMarco
      id="maquinaria"
      error={error}
      titulo={`Maquinaria (${filas.length})`}
      alMedir={alMedir}
      accion={
        editable ? (
          <Boton titulo="Guardar" onPress={guardar} deshabilitado={guardando} />
        ) : null
      }
    >
      <SinRegistro
        estado={sinMaquinaria}
        parte={parte}
        editable={editable}
        hayFilas={filas.length > 0}
        alGuardar={alGuardar}
      />
      {filas.length > 0 ? (
        <>
          {filas.map((fila, indice) => {
            const equipo = vehiculos.find((v) => v.id === fila.vehiculoId);
            // Una camioneta se controla por kilómetros y una retroexcavadora por
            // horas de motor. Pedirle horas de motor a la camioneta es pedirle un
            // dato que su tablero no da, y así es como se llena con cualquier cosa.
            const clase = medidorDeClase(equipo?.claseMedidor);
            const unidad = UNIDAD_DE_MEDIDOR[clase];
            const rotulo = ETIQUETA_MEDIDOR[clase];
            const inicial = leerLectura(fila.inicial);
            const final = leerLectura(fila.final);
            const error = validarAvance(clase, inicial, final);
            const avance = avanceDeMedidor(inicial, final);
            // De dónde salió la inicial, o que no coincide con la del día anterior
            // (spec 029, RF-5, RF-9; 039/RF-18). Solo mientras se puede editar.
            const anterior = parte.lecturasAnteriores[fila.vehiculoId] ?? null;
            const lectura = editable ? avisoDeLecturaInicial(inicial, anterior) : {};
            // Propuesta y todavía sin guardar (039/RF-23): que se note que falta «Guardar».
            const guardada = parte.maquinaria.find((m) => m.vehiculoId === fila.vehiculoId);
            const propuesta =
              editable && guardada !== undefined && guardada.medidorInicial === null && inicial !== null;
            const ayudaInicial =
              propuesta && lectura.ayuda ? `${lectura.ayuda} (propuesta, falta guardar)` : lectura.ayuda;

            // Todo en un renglón a 1280 px (spec 032, RF-4): máquina | operador y
            // lecturas | observación con el «Quitar».
            return (
              <FilaDeSeccion
                key={`${fila.vehiculoId}-${indice}`}
                ultima={indice === filas.length - 1}
                nombre={
                  <>
                    <Campo
                      etiqueta="Equipo"
                      valor={nombreDeLaMaquina(
                        equipo,
                        parte.maquinaria.find((m) => m.vehiculoId === fila.vehiculoId)?.codigo,
                        editable,
                      )}
                      onChange={() => {}}
                      // Ya está elegido: cambiarlo es quitar la fila y añadir otra.
                      soloLectura
                      envolver
                    />
                    <MarcaWhatsapp
                      origen={origenDe(parte.maquinaria.find((m) => m.vehiculoId === fila.vehiculoId))}
                    />
                    <ComoLaEscribieron maquina={parte.maquinaria.find((m) => m.vehiculoId === fila.vehiculoId)} />
                  </>
                }
                final={
                  // Detrás de la casilla (spec 029, RF-10 a RF-14). Ya no hace falta para
                  // cerrar (RF-15). Se sigue viendo con la bitácora cerrada, con «Sin
                  // observación» si no hay (RF-18).
                  <CampoObservacion
                    etiqueta="Observaciones del día"
                    valor={fila.observaciones}
                    onChange={(v) => cambiar(indice, "observaciones", v)}
                    editable={editable}
                    ayuda="Qué pasó con la máquina: fallas, tiempos muertos, traslados."
                    accion={
                      editable ? (
                        <Boton
                          titulo="Quitar"
                          tono="peligro"
                          onPress={() => setFilas(filas.filter((_, i) => i !== indice))}
                        />
                      ) : null
                    }
                  />
                }
                debajo={
                  // Avisa y no impide: la escrita manda (spec 029, RF-5).
                  lectura.aviso ? <Aviso tono="info">{lectura.aviso}</Aviso> : null
                }
              >
                <RenglonDeCampos>
                  {/* Quién la operó (spec 021, RF-73, RF-76). Opcional: se cierra sin él (RF-91). */}
                  <Selector
                    etiqueta="Operador"
                    valor={fila.operadorId}
                    // Ni inactivos ni retirados (spec 035, RF-21), salvo quien ya estaba
                    // puesto: un parte de antes sigue diciendo quién la operó.
                    opciones={personas
                      .filter((p) => seOfreceEnSelectores(p) || p.id === fila.operadorId)
                      .map((p) => ({
                        valor: p.id,
                        etiqueta: p.nombreCompleto,
                        detalle: p.cargo ? nombreDeCargo(p.cargo) : undefined,
                      }))}
                    onChange={(v) =>
                      setFilas(filas.map((f, i) => (i === indice ? { ...f, operadorId: v } : f)))
                    }
                    vacio="Sin operador"
                    permiteVacio
                    ancho={ANCHO_OPERADOR}
                  />
                  <Campo
                    etiqueta={`${rotulo} inicial (${unidad})`}
                    valor={fila.inicial}
                    onChange={(v) => cambiar(indice, "inicial", v)}
                    ancho={ANCHO_LECTURA}
                    ayuda={ayudaInicial}
                  />
                  <Campo
                    etiqueta={`${rotulo} final (${unidad})`}
                    valor={fila.final}
                    onChange={(v) => cambiar(indice, "final", v)}
                    ancho={ANCHO_LECTURA}
                    // Mientras se llena, faltar una lectura no es un error: solo se
                    // marca lo imposible, que escrito se queda.
                    error={
                      error === "final_menor" || error === "salto_enorme"
                        ? mensajeDeAvance(clase, error, inicial)
                        : undefined
                    }
                    ayuda={
                      avance === null
                        ? undefined
                        : clase === "odometro"
                          ? `${mostrarLectura(avance)} km recorridos`
                          : `${mostrarLectura(avance)} horas de máquina`
                    }
                  />
                </RenglonDeCampos>
              </FilaDeSeccion>
            );
          })}
        </>
      ) : null}

      {/* Con «Hoy no trabajó maquinaria» marcada no se añade (039/RF-12). */}
      {editable && !sinMaquinaria.marcada ? (
        <PieDeSeccion>
          <Selector
            etiqueta="Añadir máquina"
            valor={null}
            opciones={libres.map((v) => ({
              valor: v.id,
              etiqueta: identificacionDeFila(v),
              detalle: v.tipoNombre,
            }))}
            onChange={(v) => {
              if (!v) return;
              // Empieza donde terminó el día anterior (spec 029, RF-1 a RF-3): la
              // ayuda del campo dice de dónde salió, y se puede cambiar (RF-4).
              const anterior = parte.lecturasAnteriores[v];
              setFilas([
                ...filas,
                {
                  vehiculoId: v,
                  inicial: mostrarLectura(anterior?.valor),
                  final: "",
                  observaciones: "",
                  operadorId: null,
                },
              ]);
            }}
            vacio="Elija un equipo"
            ancho={260}
          />
        </PieDeSeccion>
      ) : null}

      {filas.length === 0 && !editable && !sinMaquinaria.guardada.marcada ? (
        <Aviso tono="info">Ese día no se registró ninguna máquina.</Aviso>
      ) : null}
      {sinConfirmar}
    </SeccionEnMarco>
  );
}

/* ------------------------------------------------------------------------ */
/* Personal                                                                  */
/* ------------------------------------------------------------------------ */

function SeccionPersonal({
  parte,
  personas,
  editable,
  alGuardar,
  alMedir,
  sinConfirmar,
}: PropsSeccion & { personas: PersonaFila[] }) {
  const sinPersonal = useMarcaSinRegistro(parte, "personal");
  // El error de guardar se pinta dentro de esta sección y no arriba de la
  // página, que es donde no lo ve quien acaba de pulsar Guardar (spec 007, RF-28).
  const [error, alFallar] = useState<string | null>(null);
  const [filas, setFilas] = useState<FilaPersona[]>(() =>
    parte.personal.map((p) => ({
      usuarioId: p.usuarioId,
      entrada: p.entrada ?? "",
      salida: p.salida ?? "",
      // Ausentes en los partes anteriores a la spec 016: se leen vacías (RF-29).
      observaciones: p.observaciones ?? "",
      // Ausentes en los partes anteriores a la spec 025 (RF-60).
      horasLaboradas: campoDeHoras(p.horasLaboradas),
      extraDiurnas: campoDeHoras(p.extraDiurnas),
      extraNocturnas: campoDeHoras(p.extraNocturnas),
      novedad: p.novedad ?? null,
    })),
  );
  const [guardando, setGuardando] = useState(false);

  const usados = new Set(filas.map((f) => f.usuarioId));
  // Para agregar, ni inactivos ni retirados (spec 035, RF-21); los que ya están en el parte
  // se siguen viendo con su nombre, porque `quien` busca en la lista entera.
  const libres = personas.filter((p) => !usados.has(p.id) && seOfreceEnSelectores(p));

  function cambiar<C extends keyof FilaPersona>(indice: number, campo: C, valor: FilaPersona[C]) {
    setFilas(
      filas.map((f, i) => (i === indice ? { ...f, [campo]: valor } : f)),
    );
  }

  async function guardar() {
    setGuardando(true);
    try {
      await api.partes.guardar(parte.id, {
        ...cambiosDeLaMarca(sinPersonal),
        personal: filas.map((f) => ({
          usuarioId: f.usuarioId,
          entrada: f.entrada,
          salida: f.salida,
          observaciones: f.observaciones,
          horasLaboradas: horasDeCampo(f.horasLaboradas),
          extraDiurnas: horasDeCampo(f.extraDiurnas),
          extraNocturnas: horasDeCampo(f.extraNocturnas),
          novedad: f.novedad,
        })),
      });
      alFallar(null);
      alGuardar();
    } catch (fallo) {
      alFallar(mensajeDe(fallo));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <SeccionEnMarco
      id="personal"
      error={error}
      titulo={`Personal (${filas.length})`}
      alMedir={alMedir}
      accion={
        editable ? (
          <Boton titulo="Guardar" onPress={guardar} deshabilitado={guardando} />
        ) : null
      }
    >
      <SinRegistro
        estado={sinPersonal}
        parte={parte}
        editable={editable}
        hayFilas={filas.length > 0}
        alGuardar={alGuardar}
      />
      {filas.length > 0 ? (
        <>
          {filas.map((fila, indice) => {
            const quien = personas.find((p) => p.id === fila.usuarioId);
            const conHoras = {
              entrada: fila.entrada || null,
              salida: fila.salida || null,
              horasLaboradas: horasDeCampo(fila.horasLaboradas),
              extraDiurnas: horasDeCampo(fila.extraDiurnas),
              extraNocturnas: horasDeCampo(fila.extraNocturnas),
              novedad: fila.novedad,
            };
            // Solo lo reportado (spec 039, RF-9).
            const horas = horasDeLaPersona(conHoras);
            // Las casillas de la 025 solo se ven si se puede escribir o si traen algo:
            // una bitácora cerrada antes se ve como se guardó (RF-60).
            const verHoras =
              editable || Boolean(fila.horasLaboradas || fila.extraDiurnas || fila.extraNocturnas);

            // El cargo, debajo del nombre (spec 032, RF-5): el guardado en la fila, que ya
            // viene con su nombre, o el de la persona si la fila es nueva.
            const cargo =
              parte.personal.find((p) => p.usuarioId === fila.usuarioId)?.cargo ??
              (quien?.cargo ? nombreDeCargo(quien.cargo) : null);
            // Lo que cuelga de las horas va en su propio renglón y solo si dice algo que
            // los campos no dicen ya: las extra o la novedad (spec 032, RF-5).
            const desgloseReportado =
              horas !== null && (horas.extraDiurna > 0 || horas.extraNocturna > 0);
            // Sin horas y sin novedad: no se calculan de la entrada y la salida (039/RF-8).
            // Mientras se llena una fila nueva no se dice: todavía se están escribiendo.
            const sinHoras =
              horas === null && !fila.novedad && (!editable || Boolean(fila.entrada || fila.salida));
            const hayDebajo = desgloseReportado || Boolean(fila.novedad) || sinHoras;

            // Todo en un renglón a 1280 px (spec 032, RF-5): persona y cargo | horas y
            // novedad | observación con el «Quitar».
            return (
              <FilaDeSeccion
                key={`${fila.usuarioId}-${indice}`}
                ultima={indice === filas.length - 1}
                nombre={
                  <>
                    <Campo
                      etiqueta="Persona"
                      valor={quien?.nombreCompleto ?? fila.usuarioId}
                      onChange={() => {}}
                      // Ya está elegido: cambiarlo es quitar la fila y añadir otra.
                      soloLectura
                      envolver
                      ayuda={cargo ?? undefined}
                    />
                    <MarcaWhatsapp
                      origen={origenDe(parte.personal.find((p) => p.usuarioId === fila.usuarioId))}
                    />
                  </>
                }
                final={
                  // No hace falta para cerrar (RF-27): casi siempre no hay nada que
                  // explicar. Detrás de la casilla (spec 029, RF-10 a RF-14), y se sigue
                  // viendo con la bitácora cerrada o anulada (RF-28, 029/RF-18).
                  <CampoObservacion
                    etiqueta="Observaciones"
                    valor={fila.observaciones}
                    onChange={(v) => cambiar(indice, "observaciones", v)}
                    editable={editable}
                    ayuda="Lo que explica sus horas: llegó tarde, salió a una cita, hizo turno de noche."
                    accion={
                      editable ? (
                        <Boton
                          titulo="Quitar"
                          tono="peligro"
                          onPress={() => setFilas(filas.filter((_, i) => i !== indice))}
                        />
                      ) : null
                    }
                  />
                }
                debajo={
                  hayDebajo ? (
                    <>
                      {desgloseReportado && horas ? (
                        <View style={estilos.desglose}>
                          {/* Tal como se reportaron (RF-13): las laboradas ya traen las extra. */}
                          <Text style={estilos.apoyo}>
                            {`${horasLegibles(horas.trabajados)} laboradas (reportadas)`}
                          </Text>
                          {horas.extraDiurna > 0 ? (
                            <Etiqueta tono="atencion">
                              {horasLegibles(horas.extraDiurna)} extra diurnas
                            </Etiqueta>
                          ) : null}
                          {horas.extraNocturna > 0 ? (
                            <Etiqueta tono="atencion">
                              {horasLegibles(horas.extraNocturna)} extra nocturnas
                            </Etiqueta>
                          ) : null}
                        </View>
                      ) : null}
                      {fila.novedad ? (
                        <View style={estilos.desglose}>
                          <Etiqueta tono="atencion">{nombreDeNovedad(fila.novedad)}</Etiqueta>
                        </View>
                      ) : null}
                      {sinHoras ? (
                        <View style={estilos.desglose}>
                          <Etiqueta tono="atencion">Horas no reportadas</Etiqueta>
                        </View>
                      ) : null}
                    </>
                  ) : null
                }
              >
                <RenglonDeCampos>
                  {/* La obra reporta horas, no la hora de entrada y de salida: ya no se
                      piden (spec 029, RF-19, RF-20). Una fila que las trae las conserva y
                      las muestra tal cual, sin calcular horas con ellas (spec 039, RF-8). */}
                  {fila.entrada || fila.salida ? (
                    <Campo
                      etiqueta="Entrada y salida (registro anterior)"
                      valor={`${fila.entrada || "—"} a ${fila.salida || "—"}`}
                      onChange={() => {}}
                      soloLectura
                      ancho={200}
                    />
                  ) : null}
                  {verHoras ? (
                    <>
                      {/* Sin «(L)», «(ED)», «(EN)»: con ellas no cabían en el renglón
                          (spec 032, RF-5), y el nombre entero dice lo mismo. */}
                      <Campo
                        etiqueta="Laboradas"
                        valor={fila.horasLaboradas}
                        onChange={(v) => cambiar(indice, "horasLaboradas", v)}
                        soloNumeros
                        ancho={88}
                      />
                      <Campo
                        etiqueta="Extra diurnas"
                        valor={fila.extraDiurnas}
                        onChange={(v) => cambiar(indice, "extraDiurnas", v)}
                        soloNumeros
                        ancho={92}
                      />
                      <Campo
                        etiqueta="Extra nocturnas"
                        valor={fila.extraNocturnas}
                        onChange={(v) => cambiar(indice, "extraNocturnas", v)}
                        soloNumeros
                        ancho={108}
                      />
                    </>
                  ) : null}
                  {editable || fila.novedad ? (
                    <Selector
                      etiqueta="Novedad"
                      valor={fila.novedad}
                      opciones={OPCIONES_DE_NOVEDAD}
                      onChange={(v) => cambiar(indice, "novedad", (v as NovedadDePersonal | null) ?? null)}
                      permiteVacio
                      vacio="Sin novedad"
                      ancho={129}
                    />
                  ) : null}
                </RenglonDeCampos>
              </FilaDeSeccion>
            );
          })}
        </>
      ) : null}

      {/* Con «Hoy no se reportó personal» marcada no se añade (039/RF-12). */}
      {editable && !sinPersonal.marcada ? (
        <PieDeSeccion>
          <Selector
            etiqueta="Añadir persona"
            valor={null}
            opciones={libres.map((p) => ({
              valor: p.id,
              etiqueta: p.nombreCompleto,
              // El nombre del cargo, no su slug: se leía «residente_1» (004/RF-20).
              detalle: p.cargo ? nombreDeCargo(p.cargo) : undefined,
            }))}
            onChange={(v) =>
              // En blanco a propósito: un valor puesto de antemano se queda
              // puesto el día que a alguien se le olvide cambiarlo, y nadie
              // distingue después lo escrito de lo que vino solo.
              v &&
              setFilas([...filas, personaEnBlanco(v)])
            }
            vacio="Elija una persona"
            ancho={280}
          />
        </PieDeSeccion>
      ) : null}

      {filas.length === 0 && !editable && !sinPersonal.guardada.marcada ? (
        <Aviso tono="info">Ese día no se registró personal.</Aviso>
      ) : null}
      {sinConfirmar}
    </SeccionEnMarco>
  );
}

/* ------------------------------------------------------------------------ */
/* Actividades                                                               */
/* ------------------------------------------------------------------------ */

/**
 * Los anchos de los campos de una actividad: en dos renglones a 1280 px, la unidad, la
 * descripción y la cantidad en el primero y las cinco medidas en el segundo (spec 032,
 * RF-6), con unos píxeles de holgura.
 */
const ANCHO_UNIDAD = 64;
const ANCHO_UNIDAD_A_ELEGIR = 100;
const ANCHO_DESCRIPCION = 236;
const ANCHO_DESCRIPCION_CON_UNIDAD_A_ELEGIR = 200;
const ANCHO_CANTIDAD = 125;
const ANCHO_MEDIDA = 81;

function SeccionActividades({
  parte,
  editable,
  alGuardar,
  alMedir,
  sinConfirmar,
}: PropsSeccion) {
  const sinActividades = useMarcaSinRegistro(parte, "actividades");
  // El error de guardar se pinta dentro de esta sección y no arriba de la
  // página, que es donde no lo ve quien acaba de pulsar Guardar (spec 007, RF-28).
  const [error, alFallar] = useState<string | null>(null);
  // Lo que le falta a cada «otra», escrito bajo su campo. Solo después de pulsar
  // Guardar: marcar en rojo una fila recién añadida, antes de escribir nada, es
  // regañar por adelantado.
  const [intentoGuardar, setIntentoGuardar] = useState(false);

  const [filas, setFilas] = useState<FilaActividad[]>(() =>
    parte.actividades.map((a) => ({
      id: a.id,
      clave: a.clave,
      capituloId: a.capituloId ?? "",
      texto: a.clave === CLAVE_OTRA_ACTIVIDAD ? a.nombre : "",
      // Se guarda la etiqueta («m³»); el formulario trabaja con la clave.
      unidad: UNIDADES_DE_ACTIVIDAD.find((u) => u.etiqueta === a.unidad)?.id ?? "",
      // Una cantidad que coincide con la que dan sus medidas se trata como calculada
      // y se pinta vacía: así una bitácora guardada antes del 2026-10-05 —cuando la
      // cantidad siempre salía del cálculo— no queda con la cifra fija por haberse
      // abierto (021, caso límite). Solo queda fija si alguien escribe otra.
      cantidad: cantidadInicial(a),
      descripcion: a.descripcion,
      observaciones: a.observaciones,
      longitud: a.longitud === null ? "" : String(a.longitud),
      ancho: a.ancho === null ? "" : String(a.ancho),
      alto: a.alto === null ? "" : String(a.alto),
      area: a.area === null ? "" : String(a.area),
      volumen: a.volumen === null ? "" : String(a.volumen),
      // Sin la propiedad `unidad`: se guardó antes del 2026-09-16.
      heredada: "unidad" in a ? null : a,
    })),
  );
  const [guardando, setGuardando] = useState(false);
  // Spec 031: el catálogo de la obra. Con presupuesto vigente, cada actividad es un ítem
  // dentro de su capítulo (RF-59); mientras llega, la lista fija.
  const lecturaDelCatalogo = useListado<CatalogoDeActividades>(
    useCallback(async () => [await api.presupuestos.catalogo(parte.obraId)], [parte.obraId]),
  );
  const catalogo = lecturaDelCatalogo.datos[0] ?? catalogoFijo();
  const conPresupuesto = catalogo.origen === "presupuesto";

  /** Elegir una opción: con presupuesto, el valor es «capítulo|ítem» y se guardan los dos. */
  function elegirActividad(indice: number, valor: string) {
    const [capituloId, item] = valor.includes("|") ? valor.split("|") : ["", valor];
    setFilas(
      filas.map((f, i) =>
        i === indice ? { ...f, clave: item, capituloId, unidad: item === CLAVE_OTRA_ACTIVIDAD ? f.unidad : "" } : f,
      ),
    );
  }

  function cambiar(indice: number, campo: keyof FilaActividad, valor: string) {
    setFilas(
      filas.map((f, i) => {
        if (i !== indice) return f;
        const cambiada = { ...f, [campo]: valor };
        // Al dejar «otra», la unidad elegida para ella ya no es de nadie.
        if (campo === "clave" && valor !== CLAVE_OTRA_ACTIVIDAD) cambiada.unidad = "";
        return cambiada;
      }),
    );
  }

  function faltasDe(fila: FilaActividad): Partial<Record<CampoDeActividad, string>> {
    if (fila.heredada) return {};
    return Object.fromEntries(
      faltasDeActividad({
        elegida: fila.clave !== "",
        otra: fila.clave === CLAVE_OTRA_ACTIVIDAD,
        texto: fila.texto,
        unidad: fila.unidad,
      }).map((f) => [f.campo, f.mensaje]),
    );
  }

  async function guardar() {
    setIntentoGuardar(true);
    // Lo que la regla ya sabe que se va a rechazar no se manda: el error se ve bajo
    // su campo, que es donde se corrige.
    if (filas.some((f) => Object.keys(faltasDe(f)).length > 0)) {
      alFallar("Falta completar alguna actividad: está marcado bajo su campo.");
      return;
    }
    setGuardando(true);
    try {
      await api.partes.guardar(parte.id, {
        // El «Guardar» de la sección también guarda la marca, si cambió: dos botones
        // que guardan cosas distintas de la misma sección perderían una (spec 032).
        ...cambiosDeLaMarca(sinActividades),
        actividades: filas.map((f) =>
          f.heredada
            ? { id: f.id }
            : {
                id: f.id,
                clave: f.clave,
                capituloId: f.capituloId || null,
                texto: f.texto,
                unidad:
                  f.clave === CLAVE_OTRA_ACTIVIDAD
                    ? UNIDADES_DE_ACTIVIDAD.find((u) => u.id === f.unidad)?.id ?? null
                    : null,
                // Solo la escrita: vacía, el servidor la toma de la medida con la misma
                // regla (021/RF-99, RF-100). Mandar la calculada la dejaría fija.
                cantidad: aNumero(f.cantidad),
                descripcion: f.descripcion,
                observaciones: f.observaciones,
                longitud: aNumero(f.longitud),
                ancho: aNumero(f.ancho),
                alto: aNumero(f.alto),
                area: medidasDe(f).area,
                volumen: medidasDe(f).volumen,
              },
        ),
      });
      alFallar(null);
      setIntentoGuardar(false);
      alGuardar();
    } catch (fallo) {
      alFallar(mensajeDe(fallo));
    } finally {
      setGuardando(false);
    }
  }

  // «Otra actividad» primero (RF-80) y después los ítems del presupuesto con su
  // número delante (RF-78, RF-64). El buscador del selector encuentra por número o
  // por palabras porque busca en la etiqueta (RF-79). El `valor` es el ítem: es la
  // clave que viaja al servidor, no algo que alguien lea.
  //
  // Spec 031: con presupuesto vigente, «ítem · capítulo · vía», con la descripción debajo
  // y sin precios (RF-59, RF-61); el `valor` lleva el capítulo. Una fila guardada antes del
  // presupuesto, sin capítulo, conserva su opción para seguir viéndose (RF-62).
  const opciones = conPresupuesto
    ? [
        { valor: CLAVE_OTRA_ACTIVIDAD, etiqueta: "Otra actividad" },
        ...catalogo.actividades.map((a) => {
          const o = opcionDeActividad(a);
          return { valor: o.clave, etiqueta: o.etiqueta, detalle: o.detalle };
        }),
        ...filas
          .filter((f) => f.clave && f.clave !== CLAVE_OTRA_ACTIVIDAD && !f.capituloId)
          .map((f) => ({ valor: f.clave, etiqueta: `${f.clave} · sin capítulo (registrada antes del presupuesto)` })),
        // Guardada con un capítulo cuyo ítem quitó una versión posterior: se ve como se guardó.
        ...filas
          .filter((f) => f.capituloId && !actividadDelCatalogo(catalogo, f.clave, f.capituloId))
          .map((f) => {
            const guardada = parte.actividades.find((a) => a.id === f.id);
            return {
              valor: `${f.capituloId}|${f.clave}`,
              etiqueta: [f.clave, guardada?.capitulo, guardada?.grupo].filter(Boolean).join(" · ") + " (ya no está en el presupuesto vigente)",
            };
          }),
      ]
    : [
        { valor: CLAVE_OTRA_ACTIVIDAD, etiqueta: "Otra actividad" },
        ...ACTIVIDADES_DEL_PRESUPUESTO.map((a) => ({
          valor: a.item,
          etiqueta: etiquetaDeActividad(a),
        })),
      ];
  const opcionesDeUnidad = UNIDADES_DE_ACTIVIDAD.map((u) => ({
    valor: u.id,
    etiqueta: u.etiqueta,
  }));
  const sinEscribir = () => {};

  return (
    <SeccionEnMarco
      id="actividades"
      error={error}
      titulo={`Actividades (${filas.length})`}
      alMedir={alMedir}
      accion={
        editable ? (
          <Boton titulo="Guardar" onPress={guardar} deshabilitado={guardando} />
        ) : null
      }
    >
      <SinRegistro
        estado={sinActividades}
        parte={parte}
        editable={editable}
        hayFilas={filas.length > 0}
        alGuardar={alGuardar}
      />
      {filas.length > 0 ? (
        <>
          {filas.map((fila, indice) => {
            const ultima = indice === filas.length - 1;
            const quitar = editable ? (
              <Boton
                titulo="Quitar"
                tono="peligro"
                onPress={() => setFilas(filas.filter((_, i) => i !== indice))}
              />
            ) : null;

            // Guardada con la lista anterior: se ve como se guardó y no se toca
            // (RF-71). Quitarla sí, como cualquier fila de una bitácora abierta.
            if (fila.heredada) {
              const h = fila.heredada;
              const numero = (v: number | null) => (v === null ? "" : String(v));
              return (
                <FilaDeSeccion
                  key={fila.id}
                  ultima={ultima}
                  nombre={
                    <>
                      <Campo
                        etiqueta="Actividad"
                        valor={h.nombre}
                        onChange={sinEscribir}
                        soloLectura
                        envolver
                        ayuda="De la lista anterior: se conserva como se guardó."
                      />
                    </>
                  }
                  final={
                    <CampoObservacion
                      etiqueta="Observaciones"
                      valor={h.observaciones}
                      onChange={sinEscribir}
                      editable={false}
                      accion={quitar}
                    />
                  }
                >
                  <RenglonDeCampos>
                    <Campo
                      etiqueta="Descripción"
                      valor={h.descripcion}
                      onChange={sinEscribir}
                      soloLectura
                      ancho={ANCHO_DESCRIPCION}
                    />
                  </RenglonDeCampos>
                  <RenglonDeCampos>
                    <Campo etiqueta="Longitud" valor={numero(h.longitud)} onChange={sinEscribir} soloLectura ancho={ANCHO_MEDIDA} />
                    <Campo etiqueta="Ancho" valor={numero(h.ancho)} onChange={sinEscribir} soloLectura ancho={ANCHO_MEDIDA} />
                    <Campo etiqueta="Alto" valor={numero(h.alto)} onChange={sinEscribir} soloLectura ancho={ANCHO_MEDIDA} />
                    <Campo etiqueta="Área" valor={numero(h.area)} onChange={sinEscribir} soloLectura ancho={ANCHO_MEDIDA} />
                    <Campo etiqueta="Volumen" valor={numero(h.volumen)} onChange={sinEscribir} soloLectura ancho={ANCHO_MEDIDA} />
                  </RenglonDeCampos>
                </FilaDeSeccion>
              );
            }

            const otra = fila.clave === CLAVE_OTRA_ACTIVIDAD;
            const medidas = medidasDe(fila);
            const unidad = unidadDe(fila, catalogo);
            const cantidad = cantidadDe(fila, catalogo);
            const faltas = intentoGuardar ? faltasDe(fila) : {};
            // Dos renglones a 1280 px (spec 032, RF-6): la actividad y «¿Cuál?» en
            // la columna del nombre | unidad, descripción y cantidad, y debajo las medidas |
            // observación con el «Quitar».
            return (
              <FilaDeSeccion
                key={fila.id}
                ultima={ultima}
                nombre={
                  <>
                    <Selector
                      etiqueta="Actividad"
                      valor={(fila.capituloId ? `${fila.capituloId}|${fila.clave}` : fila.clave) || null}
                      opciones={opciones}
                      onChange={(v) => elegirActividad(indice, v ?? "")}
                      vacio="Elija la actividad"
                      error={faltas.clave}
                      obligatorio
                    />
                    {otra ? (
                      <Campo
                        etiqueta="¿Cuál?"
                        valor={fila.texto}
                        onChange={(v) => cambiar(indice, "texto", v)}
                        error={faltas.texto}
                        obligatorio
                      />
                    ) : null}
                    <MarcaWhatsapp origen={origenDe(parte.actividades.find((a) => a.id === fila.id))} />
                  </>
                }
                final={
                  // Detrás de la casilla (spec 029, RF-10 a RF-14, RF-18).
                  <CampoObservacion
                    etiqueta="Observaciones"
                    valor={fila.observaciones}
                    onChange={(v) => cambiar(indice, "observaciones", v)}
                    editable={editable}
                    accion={quitar}
                  />
                }
              >
                <RenglonDeCampos>
                  <Campo
                    etiqueta="Descripción"
                    valor={fila.descripcion}
                    onChange={(v) => cambiar(indice, "descripcion", v)}
                    ancho={otra ? ANCHO_DESCRIPCION_CON_UNIDAD_A_ELEGIR : ANCHO_DESCRIPCION}
                  />
                  {otra ? (
                    <Selector
                      etiqueta="Unidad"
                      valor={fila.unidad || null}
                      opciones={opcionesDeUnidad}
                      onChange={(v) => cambiar(indice, "unidad", v ?? "")}
                      vacio="Elija"
                      error={faltas.unidad}
                      obligatorio
                      ancho={ANCHO_UNIDAD_A_ELEGIR}
                    />
                  ) : (
                    // La unidad del presupuesto se ve, pero no se elige (RF-66).
                    <Campo
                      etiqueta="Unidad"
                      valor={unidad ? etiquetaDeUnidad(unidad) : ""}
                      onChange={sinEscribir}
                      soloLectura
                      ancho={ANCHO_UNIDAD}
                    />
                  )}
                  {/* Cuánto se hizo, en la unidad de la actividad. Se escribe siempre;
                      vacía, sale de su medida (m³, m² o m), y la calculada se muestra
                      debajo para que se note si la escrita es otra (021/RF-99 a RF-101). */}
                  <Campo
                    etiqueta={unidad ? `Cantidad (${etiquetaDeUnidad(unidad)})` : "Cantidad"}
                    valor={fila.cantidad}
                    onChange={(v) => cambiar(indice, "cantidad", v)}
                    soloNumeros
                    ayuda={ayudaDeCantidad(cantidad)}
                    ancho={ANCHO_CANTIDAD}
                  />
                </RenglonDeCampos>
                <RenglonDeCampos>
                  <Campo
                    etiqueta="Longitud"
                    valor={fila.longitud}
                    onChange={(v) => cambiar(indice, "longitud", v)}
                    soloNumeros
                    ancho={ANCHO_MEDIDA}
                  />
                  <Campo
                    etiqueta="Ancho"
                    valor={fila.ancho}
                    onChange={(v) => cambiar(indice, "ancho", v)}
                    soloNumeros
                    ancho={ANCHO_MEDIDA}
                  />
                  <Campo
                    etiqueta="Alto"
                    valor={fila.alto}
                    onChange={(v) => cambiar(indice, "alto", v)}
                    soloNumeros
                    ancho={ANCHO_MEDIDA}
                  />
                  {/* Con sus factores escritos, área y volumen se calculan y no se
                      dejan escribir: escribir ahí no serviría de nada. Sin ellos,
                      se escriben a mano, y lo escrito se conserva aunque luego se
                      añada el factor y se vuelva a quitar (RF-58 a RF-60). */}
                  <Campo
                    etiqueta="Área"
                    valor={medidas.areaCalculada ? String(medidas.area) : fila.area}
                    onChange={(v) => cambiar(indice, "area", v)}
                    soloNumeros
                    soloLectura={medidas.areaCalculada}
                    ayuda={medidas.areaCalculada ? "Largo × ancho" : undefined}
                    ancho={ANCHO_MEDIDA}
                  />
                  <Campo
                    etiqueta="Volumen"
                    valor={medidas.volumenCalculado ? String(medidas.volumen) : fila.volumen}
                    onChange={(v) => cambiar(indice, "volumen", v)}
                    soloNumeros
                    soloLectura={medidas.volumenCalculado}
                    ayuda={medidas.volumenCalculado ? "Largo × ancho × alto" : undefined}
                    ancho={ANCHO_MEDIDA}
                  />
                </RenglonDeCampos>
              </FilaDeSeccion>
            );
          })}
        </>
      ) : null}

      {/* Con «Hoy no se realizaron actividades» marcada no se añade (032/RF-26). */}
      {editable && !sinActividades.marcada ? (
        <PieDeSeccion>
          <Boton
            titulo="Añadir actividad"
            tono="secundario"
            onPress={() =>
              setFilas([
                ...filas,
                {
                  id: idDeFila(),
                  // En blanco (RF-82): una actividad propuesta de antemano se queda
                  // puesta el día que a alguien se le olvida cambiarla.
                  clave: "",
                  capituloId: "",
                  texto: "",
                  unidad: "",
                  cantidad: "",
                  descripcion: "",
                  observaciones: "",
                  longitud: "",
                  ancho: "",
                  alto: "",
                  area: "",
                  volumen: "",
                  heredada: null,
                },
              ])
            }
          />
        </PieDeSeccion>
      ) : null}

      {filas.length === 0 && !editable && !parte.sinActividades ? (
        <Aviso tono="info">Ese día no se registró ninguna actividad.</Aviso>
      ) : null}
      {sinConfirmar}
    </SeccionEnMarco>
  );
}

/* ------------------------------------------------------------------------ */
/* Sección sin registro (spec 032)                                           */
/* ------------------------------------------------------------------------ */

/**
 * La marca «Hoy no se realizaron actividades / ensayos» de una sección, mientras se
 * edita. Arranca de lo guardado y a partir de ahí manda lo que se marca, como el día
 * sin trabajo. Vive en la sección y no en la casilla porque la sección la necesita
 * para esconder su botón de añadir (RF-26, RF-33).
 */
function marcaGuardada(parte: ParteFila, seccion: SeccionSinRegistro) {
  if (seccion === "actividades") {
    return { marcada: parte.sinActividades, motivo: parte.motivoSinActividades ?? "" };
  }
  if (seccion === "ensayos") return { marcada: parte.sinEnsayos, motivo: parte.motivoSinEnsayos ?? "" };
  // Las cuatro de la spec 039 viven juntas en `seccionesSinRegistro` (RF-11).
  const marca = parte.seccionesSinRegistro?.[seccion];
  return { marcada: marca !== undefined, motivo: marca?.motivo ?? "" };
}

function useMarcaSinRegistro(parte: ParteFila, seccion: SeccionSinRegistro) {
  const guardada = marcaGuardada(parte, seccion);
  const [marcada, setMarcada] = useState(guardada.marcada);
  const [motivo, setMotivo] = useState(guardada.motivo);
  const cambiada =
    marcada !== guardada.marcada || (marcada && motivo.trim() !== guardada.motivo);
  return { seccion, guardada, marcada, setMarcada, motivo, setMotivo, cambiada };
}

/** Lo que se manda de la marca: nada si no cambió. */
function cambiosDeLaMarca(estado: ReturnType<typeof useMarcaSinRegistro>): ParteEditado {
  if (!estado.cambiada) return {};
  const motivo = estado.marcada ? estado.motivo : null;
  if (estado.seccion === "actividades") return { sinActividades: estado.marcada, motivoSinActividades: motivo };
  if (estado.seccion === "ensayos") return { sinEnsayos: estado.marcada, motivoSinEnsayos: motivo };
  return { seccionesSinRegistro: { [estado.seccion]: { marcada: estado.marcada, motivo } } };
}

/**
 * La casilla y su motivo (RF-21, RF-22, RF-29, RF-30), o, en una bitácora que ya no
 * se edita, el aviso con el motivo (RF-36). No sale en un día sin trabajo (RF-37) ni
 * en una sección que tiene filas: ahí no hay nada que declarar vacío.
 */
function SinRegistro({
  estado,
  parte,
  editable,
  hayFilas,
  alGuardar,
}: {
  estado: ReturnType<typeof useMarcaSinRegistro>;
  parte: ParteFila;
  editable: boolean;
  hayFilas: boolean;
  alGuardar: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  // Spec 050, RF-57: un fallo al guardar va al aviso de abajo, que se queda hasta que se cierra.
  const avisos = useAvisos();
  const [guardando, setGuardando] = useState(false);
  const { seccion, guardada, marcada, setMarcada, motivo, setMotivo, cambiada } = estado;

  if (parte.sinTrabajo) return null;

  if (!editable) {
    if (!guardada.marcada) return null;
    return <Aviso tono="info">{textoSinRegistro(seccion, guardada.motivo)}</Aviso>;
  }

  if (hayFilas) return null;

  async function guardar() {
    setGuardando(true);
    try {
      await api.partes.guardar(parte.id, cambiosDeLaMarca(estado));
      setError(null);
      alGuardar();
    } catch (fallo) {
      avisos.error(mensajeDe(fallo));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Formulario>
      <Casilla etiqueta={rotuloSinRegistro(seccion)} marcada={marcada} onChange={setMarcada} />
      {marcada ? (
        <Campo
          etiqueta="Motivo"
          obligatorio
          valor={motivo}
          onChange={(texto) => setMotivo(texto.slice(0, LARGO_DEL_MOTIVO_SIN_REGISTRO))}
          ayuda={`Una frase, hasta ${LARGO_DEL_MOTIVO_SIN_REGISTRO} caracteres. Con la marca guardada, la sección cuenta como llena al cerrar.`}
          error={
            !motivo.trim() && guardada.marcada
              ? "Sin motivo no se puede cerrar la bitácora."
              : undefined
          }
        />
      ) : null}
      {error ? <Aviso tono="error">{error}</Aviso> : null}
      {cambiada ? (
        <Acciones>
          <Boton titulo="Guardar" tono="secundario" onPress={guardar} deshabilitado={guardando} />
        </Acciones>
      ) : null}
    </Formulario>
  );
}

/* ------------------------------------------------------------------------ */
/* Clima                                                                     */
/* ------------------------------------------------------------------------ */

function SeccionClima({
  parte,
  editable,
  alGuardar,
  alMedir,
  sinConfirmar,
}: PropsSeccion) {
  // El error de guardar se pinta dentro de esta sección y no arriba de la
  // página, que es donde no lo ve quien acaba de pulsar Guardar (spec 007, RF-28).
  // Con otro nombre que en las demás: aquí `error` ya es el de las franjas.
  const [errorAlGuardar, alFallar] = useState<string | null>(null);
  const [filas, setFilas] = useState<FilaClima[]>(() =>
    parte.clima.map((c) => ({
      condicion: c.condicion,
      desde: c.desde,
      hasta: c.hasta,
    })),
  );
  const [guardando, setGuardando] = useState(false);

  function cambiar(indice: number, campo: keyof FilaClima, valor: string) {
    setFilas(
      filas.map((f, i) => (i === indice ? { ...f, [campo]: valor } : f)),
    );
  }

  const error = validarFranjas(
    filas.map((f) => ({ desde: f.desde, hasta: f.hasta })),
  );

  async function guardar() {
    setGuardando(true);
    try {
      await api.partes.guardar(parte.id, { clima: filas });
      alFallar(null);
      alGuardar();
    } catch (fallo) {
      alFallar(mensajeDe(fallo));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <SeccionEnMarco
      id="clima"
      error={errorAlGuardar}
      titulo={`Clima (${filas.length} ${filas.length === 1 ? "tramo" : "tramos"})`}
      alMedir={alMedir}
      accion={
        editable ? (
          <Boton
            titulo="Guardar"
            onPress={guardar}
            deshabilitado={guardando || error !== null}
          />
        ) : null
      }
    >
      {filas.length > 0 ? (
        <>
          {filas.map((fila, indice) => (
            <FilaDeFormulario key={indice} ultima={indice === filas.length - 1}>
              <MarcaWhatsapp origen={origenDe(parte.clima[indice])} />
              <Selector
                etiqueta="Condición"
                valor={fila.condicion}
                opciones={CONDICIONES_CLIMA.map((c) => ({
                  valor: c.id,
                  etiqueta: c.nombre,
                }))}
                onChange={(v) => cambiar(indice, "condicion", v ?? "")}
                ancho={220}
              />
              <SelectorDeHora
                etiqueta="Desde"
                valor={fila.desde}
                onChange={(v) => cambiar(indice, "desde", v)}
              />
              <SelectorDeHora
                etiqueta="Hasta"
                valor={fila.hasta}
                onChange={(v) => cambiar(indice, "hasta", v)}
              />
              {editable ? (
                <AccionesFormulario>
                  <Boton
                    titulo="Quitar tramo"
                    tono="peligro"
                    onPress={() =>
                      setFilas(filas.filter((_, i) => i !== indice))
                    }
                  />
                </AccionesFormulario>
              ) : null}
            </FilaDeFormulario>
          ))}
        </>
      ) : null}

      {error ? <Aviso tono="error">{mensajeDeFranja(error)}</Aviso> : null}

      {editable ? (
        <PieDeSeccion>
          <Boton
            titulo="Añadir tramo"
            tono="secundario"
            onPress={() =>
              setFilas([
                ...filas,
                { condicion: CONDICIONES_CLIMA[0].id, desde: "", hasta: "" },
              ])
            }
          />
        </PieDeSeccion>
      ) : null}

      {filas.length === 0 && !editable ? (
        <Aviso tono="info">Ese día no se registró el clima.</Aviso>
      ) : null}
      {sinConfirmar}
    </SeccionEnMarco>
  );
}

/* ------------------------------------------------------------------------ */
/* Control Calidad de Obra (antes «Laboratorio»; el id sigue siendo ese)     */
/* ------------------------------------------------------------------------ */

/**
 * Un ensayo recién añadido, sin nada elegido. La ubicación arranca en «PR y
 * metros» porque la mayoría de los ensayos de la guía se hacen en la vía; el PR y
 * los metros siguen en blanco, así que no se propone ningún dato (decisión del
 * plan, cambio del 2026-09-22).
 */
const ENSAYO_EN_BLANCO: Omit<FilaControlDeCalidad, "id" | "heredado"> = {
  ensayo: "",
  observacion: "",
  horaInicio: "",
  horaFin: "",
  responsable: "",
  tipoUbicacion: "pr",
  pr: null,
  metros: "",
  prHasta: null,
  metrosHasta: "",
  lugar: "",
  edadDias: "",
  resultado: "",
  unidad: "",
  cumple: null,
  anterior: false,
};

const OPCIONES_DE_UBICACION = [
  { valor: "pr", etiqueta: "PR y metros" },
  { valor: "tramo", etiqueta: "Tramo (de … a …)" },
  { valor: "lugar", etiqueta: "Otro lugar" },
];

const OPCIONES_DE_PR_DEL_ENSAYO = OPCIONES_DE_PR.map((n) => ({ valor: String(n), etiqueta: `PR ${n}` }));

const OPCIONES_DE_CUMPLE = [
  { valor: "si", etiqueta: "Cumple" },
  { valor: "no", etiqueta: "No cumple" },
];

/** Unos metros escritos: un entero, o `null` si está vacío o no es un número. */
function metrosDeCampo(texto: string): number | null {
  const valor = aNumero(texto);
  return valor === null ? null : valor;
}

/** «PR 1 + 300 a PR 1 + 170», en el orden en que se escribió (025/RF-33). */
function describirUbicacion(ubicacion: NonNullable<EnsayoDelParteFila["ubicacion"]>): string {
  if ("lugar" in ubicacion) return ubicacion.lugar;
  if ("desde" in ubicacion) {
    return `${formatearAbscisa(ubicacion.desde.pr, ubicacion.desde.metros)} a ${formatearAbscisa(ubicacion.hasta.pr, ubicacion.hasta.metros)}`;
  }
  return formatearAbscisa(ubicacion.pr, ubicacion.metros);
}

/** «28 días · 2.98 MPa · No cumple», o vacío si el ensayo no los trae (025/RF-37, RF-44). */
function resultadoDelEnsayo(fila: EnsayoDelParteFila): string {
  const partes: string[] = [];
  if (typeof fila.edadDias === "number") partes.push(`${fila.edadDias} días`);
  if (typeof fila.resultado === "number") partes.push(`${fila.resultado}${fila.unidad ? ` ${fila.unidad}` : ""}`);
  if (fila.cumple === "si") partes.push("Cumple");
  if (fila.cumple === "no") partes.push("No cumple");
  return partes.join(" · ");
}

/** «10:00 a 11:00 · PR 5 + 050», o «—» en un ensayo anterior o un material (RF-89). */
function cuandoYDonde(fila: FilaDeControlDeCalidadFila): string {
  if ("material" in fila || !fila.horaInicio || !fila.ubicacion) return "—";
  // Sin hora de fin desde la spec 025 (RF-29): solo la de inicio.
  const cuando = fila.horaFin ? `${fila.horaInicio} a ${fila.horaFin}` : fila.horaInicio;
  return `${cuando} · ${describirUbicacion(fila.ubicacion)}`;
}

/** La ubicación que viaja: solo la forma elegida, nunca las dos (RF-87). */
function ubicacionDe(fila: FilaControlDeCalidad): UbicacionPorValidar {
  if (fila.tipoUbicacion === "lugar") return { lugar: fila.lugar };
  if (fila.tipoUbicacion === "tramo") {
    return {
      desde: { pr: fila.pr, metros: metrosDeCampo(fila.metros) },
      hasta: { pr: fila.prHasta, metros: metrosDeCampo(fila.metrosHasta) },
    };
  }
  return { pr: fila.pr, metros: metrosDeCampo(fila.metros) };
}

/** La ubicación ya validada, con sus números: lo que viaja al servidor. */
function ubicacionGuardable(u: UbicacionPorValidar): NonNullable<EnsayoDelParteFila["ubicacion"]> {
  if ("lugar" in u) return { lugar: u.lugar ?? "" };
  if ("desde" in u) {
    return {
      desde: { pr: u.desde.pr!, metros: u.desde.metros! },
      hasta: { pr: u.hasta.pr!, metros: u.hasta.metros! },
    };
  }
  return { pr: u.pr!, metros: u.metros! };
}

/** La ubicación guardada, repartida en los campos del formulario. */
function camposDeUbicacion(
  ubicacion: EnsayoDelParteFila["ubicacion"],
): Pick<FilaControlDeCalidad, "tipoUbicacion" | "pr" | "metros" | "prHasta" | "metrosHasta" | "lugar"> {
  const vacia = { pr: null, metros: "", prHasta: null, metrosHasta: "", lugar: "" };
  if (!ubicacion) return { ...vacia, tipoUbicacion: "pr" };
  if ("lugar" in ubicacion) return { ...vacia, tipoUbicacion: "lugar", lugar: ubicacion.lugar };
  if ("desde" in ubicacion) {
    return {
      ...vacia,
      tipoUbicacion: "tramo",
      pr: ubicacion.desde.pr,
      metros: String(ubicacion.desde.metros),
      prHasta: ubicacion.hasta.pr,
      metrosHasta: String(ubicacion.hasta.metros),
    };
  }
  return { ...vacia, tipoUbicacion: "pr", pr: ubicacion.pr, metros: String(ubicacion.metros) };
}

function SeccionLaboratorio({
  parte,
  editable,
  alGuardar,
  alMedir,
  granulometrias,
  sinConfirmar,
}: PropsSeccion & {
  /** Los ensayos del módulo Laboratorio de ese día (spec 018), ya decididos por el servidor. */
  granulometrias: GranulometriaDelParteFila | null;
}) {
  const delModulo = granulometrias?.ensayos ?? [];
  const sinEnsayos = useMarcaSinRegistro(parte, "ensayos");
  // El error de guardar se pinta dentro de esta sección y no arriba de la
  // página, que es donde no lo ve quien acaba de pulsar Guardar (spec 007, RF-28).
  const [error, alFallar] = useState<string | null>(null);
  // Lo que le falta a cada ensayo, bajo su campo, solo después de pulsar Guardar.
  const [intentoGuardar, setIntentoGuardar] = useState(false);
  const [filas, setFilas] = useState<FilaControlDeCalidad[]>(() =>
    parte.laboratorio.map((fila) =>
      "material" in fila
        ? { ...ENSAYO_EN_BLANCO, id: fila.id, heredado: fila }
        : {
            id: fila.id,
            ensayo: fila.ensayo,
            observacion: fila.observacion,
            horaInicio: fila.horaInicio ?? "",
            horaFin: fila.horaFin ?? "",
            responsable: fila.responsable ?? "",
            ...camposDeUbicacion(fila.ubicacion),
            edadDias: typeof fila.edadDias === "number" ? String(fila.edadDias) : "",
            resultado: typeof fila.resultado === "number" ? String(fila.resultado) : "",
            unidad: fila.unidad ?? "",
            cumple: fila.cumple ?? null,
            // Por la forma, como el servidor: todo ensayo nuevo lleva sus horas.
            anterior: fila.horaInicio === undefined,
            heredado: null,
          },
    ),
  );
  const [guardando, setGuardando] = useState(false);

  function cambiar<K extends keyof FilaControlDeCalidad>(
    indice: number,
    campo: K,
    valor: FilaControlDeCalidad[K],
  ) {
    setFilas(filas.map((f, i) => (i === indice ? { ...f, [campo]: valor } : f)));
  }

  function faltasDe(
    fila: FilaControlDeCalidad,
  ): Partial<Record<CampoDeEnsayo | "ensayo", string>> {
    if (fila.heredado) return {};
    // La misma regla que aplica el servidor al construir el ensayo (RF-72, RF-84 a
    // RF-88); aquí solo se reparte bajo cada campo, la primera falta de cada uno.
    const faltas: Partial<Record<CampoDeEnsayo | "ensayo", string>> = {};
    if (!fila.ensayo) faltas.ensayo = "Elija el ensayo.";
    // A uno anterior solo se le mira la observación (RF-72, RF-89), como en el servidor.
    const reglas = faltasDelEnsayo({
      observacion: fila.observacion,
      horaInicio: fila.horaInicio,
      horaFin: fila.horaFin,
      responsable: fila.responsable,
      ubicacion: ubicacionDe(fila),
      resultado: aNumero(fila.resultado.replace(",", ".")),
      cumple: fila.cumple,
    });
    for (const falta of reglas) {
      if (fila.anterior && falta.campo !== "observacion") continue;
      faltas[falta.campo] ??= falta.mensaje;
    }
    return faltas;
  }

  async function guardar() {
    setIntentoGuardar(true);
    // Lo que se va a rechazar no se manda: el error se ve bajo su campo.
    if (filas.some((f) => Object.values(faltasDe(f)).some(Boolean))) {
      alFallar("Falta completar algún ensayo: está marcado bajo su campo.");
      return;
    }
    setGuardando(true);
    try {
      await api.partes.guardar(parte.id, {
        ...cambiosDeLaMarca(sinEnsayos),
        laboratorio: filas.map((f) =>
          f.heredado
            ? { id: f.id }
            : f.anterior
              ? // Sin datos nuevos: el servidor lo reconoce por su id y lo guarda como antes.
                { id: f.id, ensayo: f.ensayo, observacion: f.observacion }
              : {
                id: f.id,
                ensayo: f.ensayo,
                observacion: f.observacion,
                horaInicio: f.horaInicio,
                horaFin: f.horaFin,
                responsable: f.responsable,
                // Ya validada arriba: si faltara el PR o los metros no se llega aquí.
                ubicacion: ubicacionGuardable(ubicacionDe(f)),
                edadDias: aNumero(f.edadDias),
                resultado: aNumero(f.resultado.replace(",", ".")),
                unidad: f.unidad.trim() || null,
                cumple: f.cumple,
              },
        ),
      });
      alFallar(null);
      setIntentoGuardar(false);
      alGuardar();
    } catch (fallo) {
      alFallar(mensajeDe(fallo));
    } finally {
      setGuardando(false);
    }
  }

  // Los 17 de la guía de OCC, en su orden. Con más de ocho opciones el selector
  // trae buscador (RF-61).
  const opciones = ENSAYOS_DE_CALIDAD.map((e) => ({ valor: e.id, etiqueta: e.nombre }));
  const sinEscribir = () => {};

  // De solo lectura, las dos formas en la misma tabla: un ensayo dice su
  // observación; un material de antes, su cantidad (RF-63).
  // Desde el 2026-09-22 también cuándo, quién y dónde. Suman 720, lo mismo que las
  // dos columnas de antes, para que quepan en el marco del parte; lo que una fila
  // anterior o un material no tienen se lee «—» (RF-89). Varios renglones por celda:
  // es evidencia, y cortada con «…» no dice quién ni dónde.
  const columnas: Columna<FilaDeControlDeCalidadFila>[] = [
    {
      clave: "nombre",
      titulo: "Ensayo o material",
      ancho: 200,
      pintar: (f) => <Celda>{f.nombre}</Celda>,
    },
    {
      clave: "responsable",
      titulo: "Responsable",
      ancho: 140,
      pintar: (f) => <Celda lineas={3}>{("responsable" in f && f.responsable) || "—"}</Celda>,
    },
    {
      clave: "cuandoYDonde",
      titulo: "Cuándo y dónde",
      ancho: 180,
      pintar: (f) => <Celda lineas={3}>{cuandoYDonde(f)}</Celda>,
    },
    {
      clave: "detalle",
      titulo: "Resultado, observación o cantidad",
      ancho: 200,
      pintar: (f) => (
        <Celda lineas={6}>
          {"material" in f
            ? `${f.cantidad} ${f.unidad}`
            : [resultadoDelEnsayo(f), f.observacion].filter(Boolean).join(". ") || "—"}
        </Celda>
      ),
    },
  ];

  return (
    <SeccionEnMarco
      id="laboratorio"
      error={error}
      titulo={`${TITULO_DE_SECCION.laboratorio} (${filas.length + delModulo.length})`}
      alMedir={alMedir}
      accion={
        editable ? (
          <Boton titulo="Guardar" onPress={guardar} deshabilitado={guardando} />
        ) : null
      }
    >
      <SinRegistro
        estado={sinEnsayos}
        parte={parte}
        editable={editable}
        // Los ensayos del módulo de Laboratorio también llenan la sección (018/RF-110).
        hayFilas={filas.length + delModulo.length > 0}
        alGuardar={alGuardar}
      />
      {editable ? (
        <>
          {filas.map((fila, indice) => {
            const ultima = indice === filas.length - 1;
            const quitar = (
              <Boton
                titulo="Quitar"
                tono="peligro"
                onPress={() => setFilas(filas.filter((_, i) => i !== indice))}
              />
            );

            // Registrado antes de que la sección fuera de ensayos: se ve como se
            // guardó y no se toca; quitarlo sí (RF-63).
            if (fila.heredado) {
              return (
                <FilaDeSeccion
                  key={fila.id}
                  ultima={ultima}
                  nombre={
                    <Campo
                      etiqueta="Material"
                      valor={fila.heredado.nombre}
                      onChange={sinEscribir}
                      soloLectura
                      envolver
                      ayuda="De la lista anterior: se conserva como se guardó."
                    />
                  }
                  final={<View style={estilos.quitarSolo}>{quitar}</View>}
                >
                  <RenglonDeCampos>
                    <Campo
                      etiqueta="Cantidad"
                      valor={`${fila.heredado.cantidad} ${fila.heredado.unidad}`}
                      onChange={sinEscribir}
                      soloLectura
                      ancho={180}
                    />
                  </RenglonDeCampos>
                </FilaDeSeccion>
              );
            }

            const faltas = intentoGuardar ? faltasDe(fila) : {};
            // Sin resultado ni «cumple», la observación es obligatoria (025/RF-38, 029/RF-16).
            const sinResultado = aNumero(fila.resultado.replace(",", ".")) === null && !fila.cumple;
            // A 1280 px (spec 032, RF-6): ensayo y responsable en la columna del nombre |
            // horas y «¿Cumple?», y debajo dónde y el resultado | observación con el
            // «Quitar». Con «Otro lugar», dos renglones; con PR y metros o un tramo, el
            // segundo se parte en dos.
            return (
              <FilaDeSeccion
                key={fila.id}
                ultima={ultima}
                nombre={
                  <>
                    <Selector
                      etiqueta="Ensayo"
                      valor={fila.ensayo || null}
                      opciones={opciones}
                      onChange={(v) => cambiar(indice, "ensayo", v ?? "")}
                      vacio="Elija el ensayo"
                      error={faltas.ensayo}
                      obligatorio
                    />
                    {fila.anterior ? null : (
                      <Campo
                        etiqueta="Responsable"
                        valor={fila.responsable}
                        onChange={(v) => cambiar(indice, "responsable", v)}
                        error={faltas.responsable}
                        obligatorio
                      />
                    )}
                    <MarcaWhatsapp origen={origenDe(parte.laboratorio.find((e) => e.id === fila.id))} />
                  </>
                }
                final={
                  // Si no hay resultado ni «cumple», obligatoria: la casilla queda marcada y
                  // fija (RF-72; 025/RF-38, RF-39; 029/RF-16). Con uno de los dos, opcional y
                  // detrás de la casilla como en las demás secciones (029/RF-10).
                  <CampoObservacion
                    valor={fila.observacion}
                    onChange={(v) => cambiar(indice, "observacion", v)}
                    editable={editable}
                    obligatoria={sinResultado}
                    ayuda={
                      sinResultado && !faltas.observacion
                        ? "Sin resultado ni «cumple», la observación es obligatoria. Si no hay nada que anotar, escriba «Sin observaciones»."
                        : undefined
                    }
                    error={faltas.observacion}
                    accion={quitar}
                  />
                }
                debajo={
                  fila.anterior ? (
                    <Aviso tono="info">
                      Registrado antes de que se pidieran las horas, el responsable y el
                      lugar: se conserva así.
                    </Aviso>
                  ) : null
                }
              >
                {/* Cuándo, quién y dónde (RF-84 a RF-87): obligatorios en todo
                    ensayo nuevo. Las horas con los desplegables de todo el panel. */}
                {fila.anterior ? null : (
                  <>
                    <RenglonDeCampos>
                      <SelectorDeHora
                        etiqueta="Inicio"
                        valor={fila.horaInicio}
                        onChange={(v) => cambiar(indice, "horaInicio", v)}
                        error={faltas.horaInicio}
                        obligatorio
                        compacta
                      />
                      {/* Opcional desde la spec 025 (RF-29). */}
                      <SelectorDeHora
                        etiqueta="Fin"
                        valor={fila.horaFin}
                        onChange={(v) => cambiar(indice, "horaFin", v)}
                        error={faltas.horaFin}
                        compacta
                      />
                      <Selector
                        etiqueta="¿Cumple?"
                        valor={fila.cumple}
                        opciones={OPCIONES_DE_CUMPLE}
                        onChange={(v) => cambiar(indice, "cumple", v === "si" || v === "no" ? v : null)}
                        permiteVacio
                        vacio="No se sabe"
                        ancho={128}
                      />
                    </RenglonDeCampos>
                    <RenglonDeCampos>
                      <Selector
                        etiqueta="Ubicación"
                        valor={fila.tipoUbicacion}
                        opciones={OPCIONES_DE_UBICACION}
                        onChange={(v) =>
                          cambiar(indice, "tipoUbicacion", v === "lugar" || v === "tramo" ? v : "pr")
                        }
                        obligatorio
                        ancho={116}
                      />
                      {fila.tipoUbicacion !== "lugar" ? (
                        <>
                          <Selector
                            etiqueta={fila.tipoUbicacion === "tramo" ? "PR inicial" : "PR"}
                            valor={fila.pr === null ? null : String(fila.pr)}
                            opciones={OPCIONES_DE_PR_DEL_ENSAYO}
                            onChange={(v) => cambiar(indice, "pr", v === null ? null : Number(v))}
                            vacio="Elija el PR"
                            error={faltas.pr}
                            obligatorio
                            ancho={120}
                          />
                          {/* Cualquier valor de 0 a 999, no de 25 en 25 (025/RF-32). */}
                          <Campo
                            etiqueta={fila.tipoUbicacion === "tramo" ? "Metros iniciales" : "Metros"}
                            valor={fila.metros}
                            onChange={(v) => cambiar(indice, "metros", v)}
                            soloNumeros
                            error={faltas.metros}
                            obligatorio
                            ancho={fila.tipoUbicacion === "tramo" ? 110 : 72}
                          />
                          {fila.tipoUbicacion === "tramo" ? (
                            <>
                              <Selector
                                etiqueta="PR final"
                                valor={fila.prHasta === null ? null : String(fila.prHasta)}
                                opciones={OPCIONES_DE_PR_DEL_ENSAYO}
                                onChange={(v) => cambiar(indice, "prHasta", v === null ? null : Number(v))}
                                vacio="Elija el PR"
                                error={faltas.tramo}
                                obligatorio
                                ancho={120}
                              />
                              <Campo
                                etiqueta="Metros finales"
                                valor={fila.metrosHasta}
                                onChange={(v) => cambiar(indice, "metrosHasta", v)}
                                soloNumeros
                                obligatorio
                                ancho={110}
                              />
                            </>
                          ) : null}
                        </>
                      ) : (
                        <Campo
                          etiqueta="Lugar"
                          valor={fila.lugar}
                          onChange={(v) => cambiar(indice, "lugar", v)}
                          ayuda={faltas.lugar ? undefined : "Ej.: la planta"}
                          error={faltas.lugar}
                          obligatorio
                          ancho={104}
                        />
                      )}
                      {/* En casillas propias (025/RF-34 a RF-36). */}
                      <Campo
                        etiqueta="Edad (días)"
                        valor={fila.edadDias}
                        onChange={(v) => cambiar(indice, "edadDias", v)}
                        soloNumeros
                        ancho={70}
                      />
                      <Campo
                        etiqueta="Resultado"
                        valor={fila.resultado}
                        onChange={(v) => cambiar(indice, "resultado", v)}
                        soloNumeros
                        ancho={66}
                      />
                      <Campo
                        etiqueta="Unidad"
                        valor={fila.unidad}
                        onChange={(v) => cambiar(indice, "unidad", v)}
                        ancho={52}
                      />
                    </RenglonDeCampos>
                  </>
                )}
              </FilaDeSeccion>
            );
          })}
          {/* Con «Hoy no se realizaron ensayos» marcada no se añade (032/RF-33). */}
          {sinEnsayos.marcada ? null : (
            <PieDeSeccion>
              <Boton
                titulo="Añadir ensayo"
                tono="secundario"
                onPress={() =>
                  setFilas([...filas, { ...ENSAYO_EN_BLANCO, id: idDeFila(), heredado: null }])
                }
              />
            </PieDeSeccion>
          )}
        </>
      ) : parte.sinEnsayos &&
        !parte.sinTrabajo &&
        parte.laboratorio.length === 0 &&
        delModulo.length === 0 ? null : (
        // Marcada sin ensayos, el aviso de arriba ya lo dice: en lugar de la tabla
        // vacía, no además de ella (spec 032, RF-36).
        <Tabla
          columnas={columnas}
          filas={parte.laboratorio}
          vacio={
            delModulo.length > 0
              ? "Nada escrito a mano: los ensayos de ese día están abajo."
              : "Ese día no se registró nada en control de calidad."
          }
          variante="desnuda"
        />
      )}
      {delModulo.length > 0 && granulometrias ? (
        <EnsayosDelModulo seccion={granulometrias} />
      ) : null}
      {sinConfirmar}
    </SeccionEnMarco>
  );
}

/**
 * Los ensayos de granulometría del día, del módulo Laboratorio (spec 018, RF-106 a
 * RF-109, RF-112). **De solo lectura**: se registran, se corrigen y se aprueban en su
 * módulo, y desde aquí solo se abren (RF-108, RF-109). Con el parte cerrado son los
 * fijados al cerrar, con el estado que tenían ese día, aunque después se aprueben o
 * se anulen.
 */
function EnsayosDelModulo({ seccion }: { seccion: GranulometriaDelParteFila }) {
  const columnasEnsayos: Columna<GranulometriaDelParte>[] = [
    {
      clave: "informe",
      titulo: "Informe",
      ancho: 90,
      pintar: (e) => <Celda>{e.numeroInforme ?? "—"}</Celda>,
    },
    {
      clave: "material",
      titulo: "Material",
      ancho: 170,
      pintar: (e) => <Celda lineas={2}>{e.material ?? "—"}</Celda>,
    },
    {
      clave: "franja",
      titulo: "Franja",
      ancho: 180,
      pintar: (e) => <Celda lineas={2}>{e.franja ?? "Sin escoger"}</Celda>,
    },
    {
      clave: "veredicto",
      titulo: "Veredicto",
      ancho: 130,
      pintar: (e) => <EtiquetaDeVeredicto veredicto={e.veredicto} />,
    },
    {
      clave: "estado",
      titulo: "Estado",
      ancho: 110,
      pintar: (e) => <EtiquetaDeEstado estado={e.estado} />,
    },
    {
      clave: "abrir",
      titulo: "",
      ancho: 90,
      pintar: (e) => (
        <Acciones>
          <Boton
            titulo="Abrir"
            tono="secundario"
            onPress={() =>
              router.push({ pathname: "/panel/laboratorio/[id]", params: { id: e.id } })
            }
          />
        </Acciones>
      ),
    },
  ];

  return (
    <>
      <Ayuda>
        {seccion.estado === "fijados"
          ? "Ensayos de granulometría del módulo Laboratorio, fijados al cerrar la bitácora con el estado que tenían ese día. Lo que se apruebe o anule después no cambia esta lista."
          : "Ensayos de granulometría del módulo Laboratorio con fecha de ejecución este día. Se registran y se aprueban en Laboratorio; al cerrar la bitácora, esta lista queda fijada."}
      </Ayuda>
      <Tabla columnas={columnasEnsayos} filas={seccion.ensayos} vacio="" variante="desnuda" />
    </>
  );
}

/* ------------------------------------------------------------------------ */
/* Notas                                                                     */
/* ------------------------------------------------------------------------ */

function SeccionNotas({
  parte,
  editable,
  alGuardar,
  alMedir,
  sinConfirmar,
}: PropsSeccion) {
  const sinNovedades = useMarcaSinRegistro(parte, "notas");
  // El error de guardar se pinta dentro de esta sección y no arriba de la
  // página, que es donde no lo ve quien acaba de pulsar Guardar (spec 007, RF-28).
  const [error, alFallar] = useState<string | null>(null);
  const [notas, setNotas] = useState(() => parte.notas ?? "");
  const [guardando, setGuardando] = useState(false);

  async function guardar() {
    setGuardando(true);
    try {
      await api.partes.guardar(parte.id, { ...cambiosDeLaMarca(sinNovedades), notas });
      alFallar(null);
      alGuardar();
    } catch (fallo) {
      alFallar(mensajeDe(fallo));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <SeccionEnMarco
      id="notas"
      error={error}
      titulo="Notas y observaciones"
      alMedir={alMedir}
      accion={
        editable ? (
          <Boton titulo="Guardar" onPress={guardar} deshabilitado={guardando} />
        ) : null
      }
    >
      <SinRegistro
        estado={sinNovedades}
        parte={parte}
        editable={editable}
        hayFilas={notas.trim() !== ""}
        alGuardar={alGuardar}
      />
      {/* Con «Sin novedades» marcada no se escribe (039/RF-12). */}
      {editable ? (
        sinNovedades.marcada ? null : (
          <Campo
            etiqueta="Del día"
            valor={notas}
            onChange={setNotas}
            multilinea
            ayuda="Lo que haya que dejar dicho y no quepa en las secciones de arriba."
          />
        )
      ) : sinNovedades.guardada.marcada ? null : (
        <Aviso tono="info">{parte.notas ?? "Sin notas ese día."}</Aviso>
      )}
      {sinConfirmar}
    </SeccionEnMarco>
  );
}

/* ------------------------------------------------------------------------ */
/* La fotografía del día                                                     */
/* ------------------------------------------------------------------------ */

/**
 * La fotografía del día: **una sola sección** con todas las fotos del día —las que llegaron
 * por WhatsApp y las subidas aquí—, sin foto principal (spec 027, cambio del 2026-10-14,
 * RF-34, RF-35), y el botón para subir otra.
 *
 * Se guardan en el mismo bucket privado que las firmas y las fotos de hallazgo
 * del preoperacional, y se sirven por la misma puerta: nunca hay un enlace
 * directo al almacén. Son evidencia de una obra, y con el bucket abierto
 * bastaría con adivinar un id para verla.
 */
function SeccionFotoDelDia({
  parte,
  editable,
  alMedir,
  seccion,
  alSubir,
  alGuardar,
}: {
  parte: ParteFila;
  editable: boolean;
  alMedir: (id: string, y: number) => void;
  /**
   * Las fotos de la sección, izadas a la pantalla: el índice y los bloqueos del cierre
   * necesitan saber cuántas hay. Se descartó añadir el conteo a la respuesta de la bitácora:
   * habría que tocar contrato, ruta y serialización para un dato que la pantalla ya pide.
   */
  seccion: Listado<FotosDelDiaFila>;
  alSubir: () => void;
  alGuardar: () => void;
}) {
  const sinFotos = useMarcaSinRegistro(parte, "fotografia");
  const hayFotos = (seccion.datos[0]?.fotos.length ?? 0) > 0;
  return (
    <SeccionEnMarco id="fotografia" titulo="Fotografía del día" alMedir={alMedir}>
      {/* Mientras cargan no se ofrece la marca: diría que no hay fotos sin saberlo. */}
      {seccion.cargando ? null : (
        <SinRegistro
          estado={sinFotos}
          parte={parte}
          editable={editable}
          hayFilas={hayFotos}
          alGuardar={alGuardar}
        />
      )}
      {/* Con «No se tomaron fotos» marcada y sin fotos, la lista vacía no dice nada nuevo. */}
      {sinFotos.marcada && !hayFotos ? null : (
        <FotosDelDia parteId={parte.id} editable={editable} seccion={seccion} />
      )}
      {/* Con «No se tomaron fotos» marcada no se sube (039/RF-12). */}
      {sinFotos.marcada ? null : (
        <SubirFoto
          titulo="Añadir fotografía"
          rutaDeSubida={`/api/panel/partes/${parte.id}/foto`}
          fotos={[]}
          sinMiniaturas
          editable={editable}
          alSubir={alSubir}
        />
      )}
    </SeccionEnMarco>
  );
}

/* ------------------------------------------------------------------------ */
/* Cierre y anulación                                                        */
/* ------------------------------------------------------------------------ */

function Cierre({
  parte,
  editable,
  cerrado,
  anulado,
  puedeAnular,
  alCambiar,
  alMedir,
}: {
  parte: ParteFila;
  editable: boolean;
  cerrado: boolean;
  anulado: boolean;
  puedeAnular: boolean;
  alCambiar: () => void;
  alMedir: (id: string, y: number) => void;
}) {
  // El error de guardar se pinta dentro de esta sección y no arriba de la
  // página, que es donde no lo ve quien acaba de pulsar Guardar (spec 007, RF-28).
  const [error, alFallar] = useState<string | null>(null);
  const [anulando, setAnulando] = useState(false);
  const [confirmandoCierre, setConfirmandoCierre] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);

  // Día sin trabajo (spec 004, RF-53 a RF-55). Arranca de lo guardado y a partir
  // de ahí manda lo que se marca, igual que las demás secciones.
  const [sinTrabajo, setSinTrabajo] = useState(parte.sinTrabajo);
  const [motivoSinTrabajo, setMotivoSinTrabajo] = useState(
    parte.motivoSinTrabajo ?? "",
  );
  const marcaSinGuardar =
    sinTrabajo !== parte.sinTrabajo ||
    (sinTrabajo && motivoSinTrabajo.trim() !== (parte.motivoSinTrabajo ?? ""));
  const hayTrabajoRegistrado =
    parte.maquinaria.length > 0 ||
    parte.personal.length > 0 ||
    parte.actividades.length > 0;

  async function guardarDia() {
    setOcupado(true);
    try {
      // El servidor valida el motivo y que no haya trabajo registrado, con la
      // misma regla del cierre; si rechaza, el mensaje sale en el aviso.
      await api.partes.guardar(
        parte.id,
        sinTrabajo ? { sinTrabajo, motivoSinTrabajo } : { sinTrabajo },
      );
      alFallar(null);
      alCambiar();
    } catch (fallo) {
      alFallar(mensajeDe(fallo));
    } finally {
      setOcupado(false);
    }
  }

  async function enviarCierre() {
    try {
      await api.partes.cerrar(parte.id, parte.sinConfirmar.length);
    } catch (fallo) {
      // Cambió algo mientras tanto: se vuelve a leer, con la cuenta nueva (060/RF-49).
      if (fallo instanceof ErrorApi && fallo.estado === 409) alCambiar();
      throw fallo;
    }
    alFallar(null);
    alCambiar();
  }

  async function cerrar() {
    // Con renglones sin confirmar, primero se dice cuántos hay de cada estado (060/RF-49).
    if (parte.sinConfirmar.length > 0) return setConfirmandoCierre(true);
    setOcupado(true);
    try {
      await enviarCierre();
    } catch (fallo) {
      alFallar(mensajeDe(fallo));
    } finally {
      setOcupado(false);
    }
  }

  async function anular() {
    setOcupado(true);
    try {
      await api.partes.anular(parte.id, motivo);
      setAnulando(false);
      setMotivo("");
      alFallar(null);
      alCambiar();
    } catch (fallo) {
      alFallar(mensajeDe(fallo));
    } finally {
      setOcupado(false);
    }
  }

  if (anulado) return null;

  return (
    <SeccionEnMarco
      id="cierre"
      titulo="Cerrar la jornada"
      alMedir={alMedir}
      error={error}
      ultima
    >
      {editable ? (
        <Formulario>
          <Casilla
            etiqueta="Ese día no se trabajó"
            marcada={sinTrabajo}
            onChange={setSinTrabajo}
            // Un día con trabajo registrado se cierra completo (RF-55). Si ya
            // estaba marcado, se deja desmarcar: es la salida de esa contradicción.
            deshabilitada={hayTrabajoRegistrado && !sinTrabajo}
          />
          {hayTrabajoRegistrado && !sinTrabajo ? (
            <Text style={estilos.apoyo}>
              Solo para un día sin máquinas, personas ni actividades registradas,
              como un domingo o un paro por lluvia.
            </Text>
          ) : null}
          {sinTrabajo ? (
            <Campo
              etiqueta="Por qué no se trabajó"
              obligatorio
              valor={motivoSinTrabajo}
              onChange={setMotivoSinTrabajo}
              multilinea
              ayuda="Con la marca guardada, para cerrar bastan el clima, las notas y la fotografía del día."
            />
          ) : null}
          {marcaSinGuardar ? (
            <Acciones>
              <Boton
                titulo="Guardar"
                tono="secundario"
                onPress={guardarDia}
                deshabilitado={ocupado}
              />
            </Acciones>
          ) : null}
        </Formulario>
      ) : parte.sinTrabajo ? (
        <Aviso tono="info">
          {`Día sin trabajo: ${parte.motivoSinTrabajo ?? "sin motivo escrito"}`}
        </Aviso>
      ) : null}

      {editable ? (
        <>
          <Aviso tono="info">
            Al cerrar, la bitácora queda como registro definitivo y los horómetros
            de las máquinas avanzan. Para corregirla después habrá que anularla
            y abrir otra.
          </Aviso>
          <Acciones>
            <Boton
              titulo="Cerrar la bitácora"
              onPress={cerrar}
              deshabilitado={ocupado}
            />
          </Acciones>
          {confirmandoCierre ? (
            <Confirmacion
              titulo="Cerrar la bitácora"
              aviso={[
                avisoDeSinConfirmar(parte.sinConfirmar) ?? "Ya no queda ningún renglón sin confirmar.",
                `Si la cierra así, la bitácora del ${parte.fecha} ya no se cambia y esos renglones quedan como están. Lo que llegue después por WhatsApp va a su anexo.`,
              ].join("\n\n")}
              confirmar="Cerrar la bitácora"
              onConfirmar={async () => {
                await enviarCierre();
                setConfirmandoCierre(false);
              }}
              onCancelar={() => setConfirmandoCierre(false)}
            />
          ) : null}
        </>
      ) : null}

      {cerrado && puedeAnular ? (
        anulando ? (
          <Formulario>
            <Campo
              etiqueta="Motivo de la anulación"
              obligatorio
              valor={motivo}
              onChange={setMotivo}
              ayuda="Queda guardado con su nombre. La bitácora anulada no se borra y el día vuelve a quedar libre."
              multilinea
            />
            <AccionesFormulario>
              <Acciones>
                <Boton
                  titulo="Confirmar anulación"
                  tono="peligro"
                  onPress={anular}
                  deshabilitado={motivo.trim().length === 0 || ocupado}
                />
                <Boton
                  titulo="Cancelar"
                  tono="secundario"
                  onPress={() => setAnulando(false)}
                />
              </Acciones>
            </AccionesFormulario>
          </Formulario>
        ) : (
          <Acciones>
            <Boton
              titulo="Anular esta bitácora"
              tono="peligro"
              onPress={() => setAnulando(true)}
            />
          </Acciones>
        )
      ) : null}
    </SeccionEnMarco>
  );
}

const estilos = StyleSheet.create({
  /** Lo que impide cerrar, en el pie del índice. Se lee, no se decora. */
  bloqueo: {
    fontFamily: FuentePanel.texto,
    fontSize: TextoPanel.micro,
    color: Panel.textoApoyo,
    lineHeight: 16,
  },
  cabecera: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
    flexWrap: "wrap",
  },
  obra: {
    fontFamily: FuentePanel.texto,
    fontSize: TextoPanel.seccion,
    fontWeight: "800",
    color: Panel.texto,
  },
  apoyo: { fontFamily: FuentePanel.texto, fontSize: TextoPanel.apoyo, color: Panel.textoApoyo },
  desglose: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    flexWrap: "wrap",
  },
  // El «Quitar» de una fila sin observación, a la derecha como en las demás (spec 032, RF-3).
  quitarSolo: { flexDirection: "row", justifyContent: "flex-end" },
});

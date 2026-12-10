import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "playwright";
import { getGeminiClient } from "./gemini.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ============================================================================
// SELECTORES DEL PORTAL SIMIT (WebSearch_SIMIT/web_search/selectores.py)
// ============================================================================
const SELECTORS = {
  URL_SIMIT: "https://www.fcm.org.co/simit/#/home-public",
  URL_BACKEND_CONSULTA: "estadocuenta/consulta",
  MODALES_INFORMATIVOS: ".modal.show:not(#whcModal)",
  BOTONES_CIERRE_MODAL: [
    "button.modal-info-close",
    "button.close",
    "button[data-dismiss='modal']",
  ],
  CAMPO_BUSQUEDA: "#txtBusqueda",
  BOTON_CONSULTAR: "#consultar",
  RUTA_RESULTADOS: "#/estado-cuenta",
  MENSAJE_ERROR_CAMPO: "#messageErrorTxtBusqueda",
  TEXTO_SIN_REGISTROS: "No tienes comparendos ni multas registradas en Simit",
  MODAL_CAPTCHA: "#whcModal",
  CONTROLES_CAPTCHA: "input, select, textarea, button, iframe, a[href], canvas, [contenteditable]",
  TABLA_MULTAS: "#multaTable",
  FILAS_MULTAS: "#multaTable tbody tr.page-row",
  FILAS_ACUERDOS: "#acuerdoPagoTable tbody tr",
  RESUMEN: "#resumenEstadoCuenta",
  LOADER: "#loader",
  CELDA: {
    tipo: "Tipo",
    notificacion: "Notificación",
    placa: "Placa",
    secretaria: "Secretaría",
    infraccion: "Infracción",
    estado: "Estado",
    valor: "Valor",
    valor_pagar: "Valor a pagar",
  },
};

// ============================================================================
// CONTRATO JSON v1.1 (WebSearch_SIMIT/web_search/estructura.py)
// ============================================================================
export type SimitEstadoConsulta =
  | "CON_INFRACCIONES"
  | "SIN_INFRACCIONES"
  | "SOLO_ACUERDOS_PAGO"
  | "EXTRACCION_PARCIAL"
  | "ENTRADA_INVALIDA"
  | "ERROR_NAVEGACION"
  | "TIEMPO_AGOTADO"
  | "ACCESO_RESTRINGIDO"
  | "REQUIERE_INTERVENCION_HUMANA"
  | "ERROR_SITIO"
  | "ERROR_MODAL"
  | "RESULTADO_DESCONOCIDO"
  | "ERROR_INTERNO";

export interface SimitInfraccionContrato {
  tipo_registro: "COMPARENDO" | "MULTA" | "DESCONOCIDO";
  numero: string | null;
  codigo_infraccion: string | null;
  descripcion: string | null;
  fecha: string | null;
  tipo_fecha: string | null;
  estado: string | null;
  secretaria: string | null;
  valor: number | null;
  valor_a_pagar: number | null;
  placa: string | null;
  advertencias: string[];
}

export interface SimitAcuerdoPagoContrato {
  numero: string | null;
  secretaria: string | null;
  estado: string | null;
  valor_acuerdo: number | null;
  pendiente: number | null;
}

export interface SimitResumenSitio {
  comparendos: number | null;
  multas: number | null;
  acuerdos: number | null;
  total: number | null;
}

export interface SimitContratoV11 {
  version_esquema: "1.1";
  placa: string | null;
  fuente: {
    sistema: "SIMIT";
    url: string;
    origen: "portal_oficial" | "pagina_local_prueba";
  };
  fecha_consulta: string;
  estado_consulta: SimitEstadoConsulta;
  consulta_exitosa: boolean;
  tiene_infracciones: boolean | null;
  cantidad_infracciones: number | null;
  cantidad_extraida: number | null;
  cantidad_total_sitio: number | null;
  moneda: "COP";
  infracciones: SimitInfraccionContrato[] | null;
  acuerdos_pago: SimitAcuerdoPagoContrato[] | null;
  resumen_sitio: SimitResumenSitio | null;
  advertencias: string[];
  error: {
    tipo: SimitEstadoConsulta;
    causa: string;
    mensaje: string;
    etapa: string | null;
    http_estado: number | null;
  } | null;
  diagnostico: {
    etapa: string | null;
    duracion_s: number;
    modales_cerrados: number;
    http_backend: number | null;
    http_pagina: number | null;
    url_final: string | null;
    reintentos: number;
    reutilizado: boolean;
  };
}

export interface GroundingSource {
  title: string;
  uri: string;
}

// ============================================================================
// VALIDACIÓN Y ENMASCARAMIENTO (WebSearch_SIMIT/web_search/validacion.py)
// ============================================================================
const PATRON_ENTRADA = /^[A-Za-z0-9]{4,20}$/;

function normalizarPlaca(placa: unknown): string {
  return typeof placa === "string" ? placa.replace(/ /g, "").toUpperCase() : "";
}

function validarEntrada(placa: unknown): {
  normalizada: string | null;
  causa: string | null;
  mensaje: string;
} {
  if (placa === null || placa === undefined) {
    return { normalizada: null, causa: "sin_placa", mensaje: "No se recibió placa (sin reconocimiento)." };
  }
  if (typeof placa !== "string") {
    return { normalizada: null, causa: "tipo_invalido", mensaje: "La placa debe ser texto." };
  }
  const n = normalizarPlaca(placa);
  if (!n) {
    return { normalizada: null, causa: "sin_placa", mensaje: "Placa vacía." };
  }
  if (PATRON_ENTRADA.test(n)) {
    return { normalizada: n, causa: null, mensaje: "" };
  }
  if (/^[A-Za-z0-9]*$/.test(n)) {
    return {
      normalizada: null,
      causa: "formato_invalido",
      mensaje: "Se esperan entre 4 y 20 caracteres alfanuméricos.",
    };
  }
  return {
    normalizada: null,
    causa: "caracteres_no_permitidos",
    mensaje:
      "Solo se admiten letras A-Z y dígitos; guiones, puntos, saltos de línea y tildes no se corrigen.",
  };
}

function enmascararPlaca(placa: string | null | undefined): string {
  if (!placa) return "[sin placa]";
  if (PATRON_ENTRADA.test(placa) && placa.length >= 6) {
    return placa.slice(0, 3) + "*".repeat(placa.length - 3);
  }
  return `[entrada oculta, ${placa.length} caracteres]`;
}

// ============================================================================
// PARSERS PUROS DE EXTRACCIÓN (WebSearch_SIMIT/web_search/extraccion.py)
// ============================================================================
function limpiar(texto: string | null | undefined): string | null {
  if (!texto) return null;
  const t = texto.replace(/\s+/g, " ").trim();
  return t || null;
}

function parseMoneda(texto: string | null | undefined): number | null {
  let t = limpiar(texto);
  if (!t) return null;
  t = t.replace(/cop|\$|\s/gi, "");
  if (!/^-?[0-9.,]+$/.test(t)) return null;

  if (t.includes(",") && t.includes(".")) {
    const dec = t.lastIndexOf(",") > t.lastIndexOf(".") ? "," : ".";
    const miles = dec === "," ? "." : ",";
    t = t.split(miles).join("").replace(dec, ".");
  } else if (t.includes(",") || t.includes(".")) {
    const sep = t.includes(",") ? "," : ".";
    const partes = t.split(sep);
    if (partes.length > 2 || partes[partes.length - 1].length === 3) {
      t = t.split(sep).join("");
    } else {
      t = t.replace(sep, ".");
    }
  }

  const num = Number(t);
  return Number.isFinite(num) ? Math.round(num) : null;
}

function parseFecha(texto: string | null | undefined): string | null {
  const t = limpiar(texto);
  if (!t) return null;
  const isoMatch = t.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    if (isValidDate(Number(y), Number(m), Number(d))) return `${y}-${m}-${d}`;
    return null;
  }
  const latamMatch = t.match(/\b(\d{2})[/-](\d{2})[/-](\d{4})\b/);
  if (latamMatch) {
    const [, d, m, y] = latamMatch;
    if (isValidDate(Number(y), Number(m), Number(d))) return `${y}-${m}-${d}`;
    return null;
  }
  return null;
}

function isValidDate(y: number, m: number, d: number): boolean {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function parseCodigo(texto: string | null | undefined): { codigo: string | null; adv: string[] } {
  const t = limpiar(texto);
  if (!t) return { codigo: null, adv: ["código de infracción ausente"] };
  const adv: string[] = [];
  if (t.toLowerCase().includes("renuencia")) {
    adv.push("infracción marcada como renuencia");
  }
  const codigo = t.replace(/\s*-\s*renuencia.*$/i, "").replace(/[. ]+$/g, "").trim();
  if (t.endsWith("...") || t.includes("...")) {
    adv.push("la tabla muestra solo la primera infracción; puede haber más en el detalle");
  }
  if (!codigo) {
    return { codigo: null, adv: [...adv, "código de infracción ausente"] };
  }
  if (!/^[A-Z][0-9]{1,3}$/.test(codigo)) {
    adv.push(`código con formato no reconocido: '${codigo}'`);
  }
  return { codigo, adv };
}

function parseTipoRegistro(texto: string | null | undefined): "COMPARENDO" | "MULTA" | "DESCONOCIDO" {
  const t = limpiar(texto);
  if (t === "Comparendo") return "COMPARENDO";
  if (t === "Multa") return "MULTA";
  return "DESCONOCIDO";
}

function parseTipoFecha(etiqueta: string | null | undefined): string | null {
  const t = (limpiar(etiqueta) || "").toLowerCase();
  for (const clave of ["imposición", "resolución", "coactivo"]) {
    if (t.includes(clave)) return clave;
  }
  return null;
}

interface RawDomExtraction {
  filas: Array<{
    tipo: string | null;
    numero: string | null;
    fecha: string | null;
    placa: string | null;
    secretaria: string | null;
    codigo: string | null;
    descripcion: string | null;
    estado: string | null;
    valor: string | null;
    valor_pagar: string | null;
    celdas_faltantes: string[];
  }>;
  acuerdos: Array<{
    numero: string | null;
    secretaria: string | null;
    estado: string | null;
    valor_acuerdo: string | null;
    pendiente: string | null;
  }>;
  resumen: {
    comparendos: string | null;
    multas: string | null;
    acuerdos: string | null;
    total: string | null;
  } | null;
  advertencias: string[];
}

function interpretarDom(crudo: RawDomExtraction, placaNormalizada: string, mascara: string) {
  const advGlobal = [...(crudo.advertencias ?? [])];
  const registros: SimitInfraccionContrato[] = [];
  const vistos = new Set<string>();
  let completa = true;

  crudo.filas.forEach((f, idx) => {
    const { codigo, adv } = parseCodigo(f.codigo);
    const tipo = parseTipoRegistro(f.tipo);
    const numero = limpiar(f.numero);
    const fecha = parseFecha(f.fecha);
    const fechaTipo = parseTipoFecha(f.fecha);
    const valor = parseMoneda(f.valor);
    const valorPagar = parseMoneda(f.valor_pagar);
    const placaRaw = limpiar(f.placa);
    const placaOut = placaRaw
      ? placaRaw.toUpperCase() === placaNormalizada
        ? mascara
        : enmascararPlaca(placaRaw)
      : null;

    if (limpiar(f.valor) && valor === null) {
      adv.push(`valor ilegible: '${limpiar(f.valor)}'`);
    }
    if (limpiar(f.valor_pagar) && valorPagar === null) {
      adv.push(`valor_a_pagar ilegible: '${limpiar(f.valor_pagar)}'`);
    }
    if (limpiar(f.fecha) && fecha === null) {
      adv.push(`fecha ilegible: '${limpiar(f.fecha)}'`);
    }
    if (tipo === "DESCONOCIDO") {
      adv.push("tipo de registro no reconocido");
    }
    if (f.celdas_faltantes?.length) {
      adv.push(`celdas ausentes: ${f.celdas_faltantes.join(", ")}`);
    }

    if (
      numero === null ||
      tipo === "DESCONOCIDO" ||
      codigo === null ||
      (f.celdas_faltantes?.length ?? 0) > 0
    ) {
      completa = false;
    }

    const reg: SimitInfraccionContrato = {
      tipo_registro: tipo,
      numero,
      codigo_infraccion: codigo,
      descripcion: limpiar(f.descripcion),
      fecha,
      tipo_fecha: fechaTipo,
      estado: limpiar(f.estado),
      secretaria: limpiar(f.secretaria),
      valor,
      valor_a_pagar: valorPagar,
      placa: placaOut,
      advertencias: adv,
    };

    const claveObj = { ...reg, advertencias: undefined };
    const clave = JSON.stringify(claveObj);
    if (numero && vistos.has(clave)) {
      advGlobal.push(`fila ${idx + 1} duplicada (${tipo} ${numero}); se omite`);
      return;
    }
    vistos.add(clave);
    registros.push(reg);
  });

  const acuerdos: SimitAcuerdoPagoContrato[] = (crudo.acuerdos ?? []).map((a) => ({
    numero: limpiar(a.numero),
    secretaria: limpiar(a.secretaria),
    estado: limpiar(a.estado),
    valor_acuerdo: parseMoneda(a.valor_acuerdo),
    pendiente: parseMoneda(a.pendiente),
  }));

  let resumen: SimitResumenSitio | null = null;
  if (crudo.resumen) {
    const parseEntero = (x: string | null) => {
      const c = limpiar(x);
      return c && /^\d+$/.test(c) ? Number(c) : null;
    };
    resumen = {
      comparendos: parseEntero(crudo.resumen.comparendos),
      multas: parseEntero(crudo.resumen.multas),
      acuerdos: parseEntero(crudo.resumen.acuerdos),
      total: parseMoneda(crudo.resumen.total),
    };
    if (resumen.comparendos !== null && resumen.multas !== null) {
      const esperado = resumen.comparendos + resumen.multas;
      if (esperado !== crudo.filas.length) {
        advGlobal.push(
          `el resumen indica ${esperado} comparendos/multas y se leyeron ${crudo.filas.length} filas`
        );
        completa = false;
      }
    }
    if (resumen.acuerdos !== null && resumen.acuerdos !== acuerdos.length) {
      advGlobal.push(
        `el resumen indica ${resumen.acuerdos} acuerdos y se leyeron ${acuerdos.length}`
      );
      completa = false;
    }
  }

  return { registros, acuerdos, resumen, advGlobal, completa };
}

// ============================================================================
// FILTRO DE REPETICIONES (WebSearch_SIMIT/web_search/repeticiones.py)
// ============================================================================
const CACHE_TTL_MS = 300_000; // 5 minutos
const CACHE_MAX_ENTRIES = 100;
const cacheSimit = new Map<string, { ts: number; data: SimitContratoV11 }>();

export function clearSimitCache(plate?: string) {
  if (!plate) {
    cacheSimit.clear();
    return;
  }
  const { normalizada } = validarEntrada(plate);
  if (!normalizada) return;
  for (const key of cacheSimit.keys()) {
    if (key.startsWith(`${normalizada}::`)) {
      cacheSimit.delete(key);
    }
  }
}

// ============================================================================
// MOTOR PLAYWRIGHT SIMIT (ETAPAS 1-8 WebSearch_SIMIT)
// ============================================================================
const EXITOSOS = new Set<SimitEstadoConsulta>([
  "CON_INFRACCIONES",
  "SIN_INFRACCIONES",
  "SOLO_ACUERDOS_PAGO",
]);

function getFixtureUrl(): string {
  const fixturePath = path.resolve(__dirname, "fixtures", "simit_simulado.html");
  return `${pathToFileURL(fixturePath).href}?modal=carga`;
}

export async function consultarSimitPlaywright(
  placaRaw: string,
  options: {
    sourceMode?: "portal_oficial" | "simulado";
    forceRefresh?: boolean;
    timeoutMs?: number;
  } = {}
): Promise<SimitContratoV11> {
  const sourceMode = options.sourceMode === "simulado" ? "simulado" : "portal_oficial";
  const targetUrl = sourceMode === "simulado" ? getFixtureUrl() : SELECTORS.URL_SIMIT;
  const origen: "portal_oficial" | "pagina_local_prueba" =
    sourceMode === "simulado" ? "pagina_local_prueba" : "portal_oficial";

  const { normalizada, causa: causaEntrada, mensaje: msgEntrada } = validarEntrada(placaRaw);
  const t0 = Date.now();
  const fechaIso = new Date().toISOString();

  if (causaEntrada || !normalizada) {
    return {
      version_esquema: "1.1",
      placa: null,
      fuente: { sistema: "SIMIT", url: targetUrl, origen },
      fecha_consulta: fechaIso,
      estado_consulta: "ENTRADA_INVALIDA",
      consulta_exitosa: false,
      tiene_infracciones: null,
      cantidad_infracciones: null,
      cantidad_extraida: null,
      cantidad_total_sitio: null,
      moneda: "COP",
      infracciones: null,
      acuerdos_pago: null,
      resumen_sitio: null,
      advertencias: [],
      error: {
        tipo: "ENTRADA_INVALIDA",
        causa: causaEntrada || "formato_invalido",
        mensaje: msgEntrada,
        etapa: "validacion",
        http_estado: null,
      },
      diagnostico: {
        etapa: "validacion",
        duracion_s: Number(((Date.now() - t0) / 1000).toFixed(2)),
        modales_cerrados: 0,
        http_backend: null,
        http_pagina: null,
        url_final: null,
        reintentos: 0,
        reutilizado: false,
      },
    };
  }

  const cacheKey = `${normalizada}::${targetUrl}`;
  if (!options.forceRefresh) {
    const cached = cacheSimit.get(cacheKey);
    if (cached && Date.now() - cached.ts <= CACHE_TTL_MS) {
      const cloned: SimitContratoV11 = structuredClone(cached.data);
      cloned.diagnostico.reutilizado = true;
      return cloned;
    }
  } else {
    cacheSimit.delete(cacheKey);
  }

  const masc = enmascararPlaca(normalizada);
  const timeoutMs = options.timeoutMs ?? 45_000;
  let etapaActual = "apertura";
  let modalesCerrados = 0;
  let reintentos = 0;
  let httpPagina: number | null = null;
  let httpBackend: number | null = null;
  let urlFinal: string | null = null;
  let abortadoPor: { clave: "modal" | "captcha"; mensaje: string } | null = null;

  const buildResult = (
    estado: SimitEstadoConsulta,
    opts: {
      mensaje?: string;
      causa?: string;
      infracciones?: SimitInfraccionContrato[];
      acuerdos?: SimitAcuerdoPagoContrato[];
      resumen?: SimitResumenSitio | null;
      advertencias?: string[];
    } = {}
  ): SimitContratoV11 => {
    const exitosa = EXITOSOS.has(estado);
    const huboExtraccion = exitosa || estado === "EXTRACCION_PARCIAL";
    const infOut = huboExtraccion ? (opts.infracciones ?? []) : null;
    const acOut = huboExtraccion ? (opts.acuerdos ?? []) : null;
    const resOut = opts.resumen ?? null;

    const totalSitio =
      resOut && resOut.comparendos !== null && resOut.multas !== null
        ? resOut.comparendos + resOut.multas
        : null;

    let tiene: boolean | null = null;
    let cantidad: number | null = null;
    if (exitosa && infOut) {
      tiene = infOut.length > 0;
      cantidad = infOut.length;
    } else if (estado === "EXTRACCION_PARCIAL" && infOut) {
      const confirmadas = infOut.some(
        (g) => g.tipo_registro === "COMPARENDO" || g.tipo_registro === "MULTA"
      );
      tiene = confirmadas ? true : null;
      cantidad = totalSitio;
    }

    const causaFinal = exitosa ? null : opts.causa ?? "indeterminada";
    const httpEstado =
      causaFinal && /^http_\d+$/.test(causaFinal) ? Number(causaFinal.slice(5)) : null;

    return {
      version_esquema: "1.1",
      placa: masc,
      fuente: { sistema: "SIMIT", url: targetUrl, origen },
      fecha_consulta: fechaIso,
      estado_consulta: estado,
      consulta_exitosa: exitosa,
      tiene_infracciones: tiene,
      cantidad_infracciones: cantidad,
      cantidad_extraida: infOut !== null ? infOut.length : null,
      cantidad_total_sitio: totalSitio,
      moneda: "COP",
      infracciones: infOut,
      acuerdos_pago: acOut,
      resumen_sitio: resOut,
      advertencias: opts.advertencias ?? [],
      error: exitosa
        ? null
        : {
            tipo: estado,
            causa: causaFinal || "indeterminada",
            mensaje: opts.mensaje || "",
            etapa: etapaActual,
            http_estado: httpEstado,
          },
      diagnostico: {
        etapa: etapaActual,
        duracion_s: Number(((Date.now() - t0) / 1000).toFixed(2)),
        modales_cerrados: modalesCerrados,
        http_backend: httpBackend,
        http_pagina: httpPagina,
        url_final: urlFinal,
        reintentos,
        reutilizado: false,
      },
    };
  };

  let browser: Browser | null = null;
  let context: BrowserContext | null = null;
  let page: Page | null = null;

  try {
    browser = await chromium.launch({
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
    });

    context = await browser.newContext({
      locale: "es-CO",
      viewport: { width: 1366, height: 900 },
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    });

    await context.addInitScript(
      "globalThis.__name = globalThis.__name || function (target) { return target; };"
    );

    page = await context.newPage();
    page.setDefaultTimeout(20_000);

    page.on("response", (resp) => {
      if (
        resp.url().includes(SELECTORS.URL_BACKEND_CONSULTA) &&
        resp.request().method() === "POST"
      ) {
        httpBackend = resp.status();
      }
    });

    // Handler automático para modales informativos (#modalInformation, etc.)
    const modalVisible = page.locator(SELECTORS.MODALES_INFORMATIVOS).filter({ visible: true }).first();
    await page.addLocatorHandler(modalVisible, async () => {
      if (modalesCerrados >= 5) {
        abortadoPor = {
          clave: "modal",
          mensaje: "La ventana informativa reaparece tras 5 cierres.",
        };
        await page?.close().catch(() => {});
        return;
      }
      for (const btnSel of SELECTORS.BOTONES_CIERRE_MODAL) {
        const btn = modalVisible.locator(btnSel).filter({ visible: true }).first();
        if ((await btn.count()) > 0) {
          await btn.click({ timeout: 5_000 }).catch(() => {});
          await modalVisible.waitFor({ state: "hidden", timeout: 5_000 }).catch(() => {});
          modalesCerrados += 1;
          return;
        }
      }
      abortadoPor = {
        clave: "modal",
        mensaje: "La ventana informativa no tiene botón de cierre visible.",
      };
      await page?.close().catch(() => {});
    });

    // Handler automático para #whcModal (WeHateCaptcha)
    const captchaLocator: Locator = page.locator(SELECTORS.MODAL_CAPTCHA);
    await page.addLocatorHandler(captchaLocator, async () => {
      const interactiveCount = await captchaLocator
        .locator(SELECTORS.CONTROLES_CAPTCHA)
        .filter({ visible: true })
        .count();
      if (interactiveCount > 0) {
        abortadoPor = {
          clave: "captcha",
          mensaje: "El sitio solicita verificación humana (CAPTCHA). Consulta detenida.",
        };
        await page?.close().catch(() => {});
        return;
      }
      // Validación automática del sitio ("¡Espera un momento!"): esperar hasta 30 s a que cierre
      try {
        await captchaLocator.waitFor({ state: "hidden", timeout: 30_000 });
      } catch {
        abortadoPor = {
          clave: "captcha",
          mensaje:
            "La validación de seguridad del sitio (#whcModal) no terminó a tiempo y requiere verificación humana.",
        };
        await page?.close().catch(() => {});
      }
    });

    // Fase de carga inicial (máximo 1 reintento ante fallo temporal)
    etapaActual = "carga";
    for (let attempt = 0; attempt <= 1; attempt++) {
      const resp = await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 25_000 });
      urlFinal = page.url();
      httpPagina = resp ? resp.status() : null;

      if (resp && [401, 403, 429].includes(resp.status())) {
        const res = buildResult("ACCESO_RESTRINGIDO", {
          mensaje: `El portal respondió HTTP ${resp.status()}.`,
          causa: `http_${resp.status()}`,
        });
        saveToCache(cacheKey, res);
        return res;
      }

      if (resp && resp.status() >= 400) {
        if (attempt === 0 && resp.status() >= 500) {
          reintentos += 1;
          await page.waitForTimeout(1500);
          continue;
        }
        const res = buildResult("ERROR_SITIO", {
          mensaje: `El portal respondió HTTP ${resp.status()}.`,
          causa: `http_${resp.status()}`,
        });
        saveToCache(cacheKey, res);
        return res;
      }

      try {
        await page.locator(SELECTORS.CAMPO_BUSQUEDA).waitFor({ state: "visible", timeout: 15_000 });
        break;
      } catch (err) {
        if (abortadoPor) break;
        if (attempt === 0) {
          reintentos += 1;
          await page.waitForTimeout(1500);
          continue;
        }
        throw err;
      }
    }

    if (abortadoPor !== null) {
      const abortInfo = abortadoPor as { clave: "modal" | "captcha"; mensaje: string };
      const res = buildResult(
        abortInfo.clave === "captcha" ? "REQUIERE_INTERVENCION_HUMANA" : "ERROR_MODAL",
        {
          mensaje: abortInfo.mensaje,
          causa: abortInfo.clave === "captcha" ? "captcha" : "modal_no_cerrable",
        }
      );
      saveToCache(cacheKey, res);
      return res;
    }

    // Escritura y envío del formulario
    etapaActual = "escritura";
    await page.locator(SELECTORS.CAMPO_BUSQUEDA).fill(normalizada, { timeout: 10_000 });

    etapaActual = "envio";
    await page.locator(SELECTORS.BOTON_CONSULTAR).click({ timeout: 10_000 });

    // Espera de señal explícita (WebSearch_SIMIT/web_search/estado.py)
    etapaActual = "espera_resultado";
    const senal = await esperarSenal(page, timeoutMs);
    urlFinal = page.url();

    if (abortadoPor !== null) {
      const abortInfo = abortadoPor as { clave: "modal" | "captcha"; mensaje: string };
      const res = buildResult(
        abortInfo.clave === "captcha" ? "REQUIERE_INTERVENCION_HUMANA" : "ERROR_MODAL",
        {
          mensaje: abortInfo.mensaje,
          causa: abortInfo.clave === "captcha" ? "captcha" : "modal_no_cerrable",
        }
      );
      saveToCache(cacheKey, res);
      return res;
    }

    if (httpBackend && [401, 403, 429].includes(httpBackend)) {
      const res = buildResult("ACCESO_RESTRINGIDO", {
        mensaje: `El backend del SIMIT respondió HTTP ${httpBackend}.`,
        causa: `http_${httpBackend}`,
      });
      saveToCache(cacheKey, res);
      return res;
    }

    if (senal.senal === "captcha") {
      const res = buildResult("REQUIERE_INTERVENCION_HUMANA", {
        mensaje: senal.texto || "El sitio solicita verificación humana (CAPTCHA).",
        causa: "captcha",
      });
      saveToCache(cacheKey, res);
      return res;
    }

    if (senal.senal === "error") {
      const res = buildResult("ERROR_SITIO", {
        mensaje: senal.texto || "El portal reportó un error.",
        causa: "mensaje_del_sitio",
      });
      saveToCache(cacheKey, res);
      return res;
    }

    if (senal.senal === "sin_senal") {
      const res = buildResult(
        senal.en_resultados ? "RESULTADO_DESCONOCIDO" : "TIEMPO_AGOTADO",
        {
          mensaje: senal.en_resultados
            ? "Página de resultados sin señal reconocible."
            : `Tiempo agotado esperando señal del SIMIT (${timeoutMs} ms).`,
          causa: senal.en_resultados ? "sin_senal_en_resultados" : "tiempo_resultado",
        }
      );
      saveToCache(cacheKey, res);
      return res;
    }

    if (senal.senal === "desconocido") {
      const res = buildResult("RESULTADO_DESCONOCIDO", {
        mensaje: senal.texto || "Estructura de tabla no reconocida.",
        causa: "estructura_no_reconocida",
      });
      saveToCache(cacheKey, res);
      return res;
    }

    if (senal.senal === "sin_registros") {
      etapaActual = "resultado";
      const res = buildResult("SIN_INFRACCIONES", {
        mensaje: senal.texto || SELECTORS.TEXTO_SIN_REGISTROS,
      });
      saveToCache(cacheKey, res);
      return res;
    }

    // Extracción de registros y acuerdos de pago (ETAPA 3 WebSearch_SIMIT)
    etapaActual = "extraccion";
    const crudo = (await page.evaluate(
      (sel) => {
        const txt = (n: Element | null) => (n ? n.textContent : null);
        const sin = (td: Element | null, quitar: string) => {
          if (!td) return null;
          const c = td.cloneNode(true) as Element;
          c.querySelectorAll(quitar).forEach((x) => x.remove());
          return c.textContent;
        };
        const celda = (tr: Element, k: keyof typeof sel.CELDA) =>
          tr.querySelector(`td[data-label="${sel.CELDA[k]}"]`);

        const out: RawDomExtraction = { filas: [], acuerdos: [], resumen: null, advertencias: [] };
        const tabla = document.querySelector(sel.TABLA_MULTAS);
        if (tabla) {
          const ths = [...tabla.querySelectorAll("thead th")]
            .map((th) => (th.textContent || "").trim())
            .filter(Boolean);
          const requeridos: Array<keyof typeof sel.CELDA> = [
            "tipo",
            "placa",
            "secretaria",
            "infraccion",
            "estado",
            "valor",
            "valor_pagar",
          ];
          const faltan = requeridos.filter((k) => !ths.includes(sel.CELDA[k]));
          if (faltan.length) {
            out.advertencias.push(
              "encabezados ausentes: " + faltan.map((k) => sel.CELDA[k]).join(", ")
            );
          }

          for (const tr of document.querySelectorAll(sel.FILAS_MULTAS)) {
            const tTipo = celda(tr, "tipo");
            const tInf = celda(tr, "infraccion");
            const falt = (Object.keys(sel.CELDA) as Array<keyof typeof sel.CELDA>)
              .filter((k) => k !== "notificacion" && !celda(tr, k))
              .map((k) => sel.CELDA[k]);
            const pop = tInf ? tInf.querySelector("span.popover-infraccion") : null;
            out.filas.push({
              tipo: tTipo ? txt(tTipo.querySelector("p.font-weight-bold")) : null,
              numero: tTipo ? txt(tTipo.querySelector("a u")) : null,
              fecha: tTipo ? txt(tTipo.querySelector("span.fs-13")) : null,
              placa: txt(celda(tr, "placa")),
              secretaria: sin(celda(tr, "secretaria"), "p"),
              codigo: pop ? txt(pop.querySelector("label")) : null,
              descripcion: pop ? pop.getAttribute("data-content") : null,
              estado: sin(celda(tr, "estado"), "p"),
              valor: sin(celda(tr, "valor"), "p"),
              valor_pagar: sin(celda(tr, "valor_pagar"), "p, div"),
              celdas_faltantes: falt,
            });
          }
        }

        for (const tr of document.querySelectorAll(sel.FILAS_ACUERDOS)) {
          const tds = tr.querySelectorAll("td");
          out.acuerdos.push({
            numero: tds[0] ? sin(tds[0], "p, a") : null,
            secretaria: txt(tds[1] || null),
            estado: txt(tds[2] || null),
            valor_acuerdo: txt(tds[3] || null),
            pendiente: tds[4] ? sin(tds[4], "p") : null,
          });
        }

        const resEl = document.querySelector(sel.RESUMEN);
        if (resEl) {
          const val = (re: RegExp) => {
            const l = [...resEl.querySelectorAll("label")].find((x) =>
              re.test((x.textContent || "").trim())
            );
            return l && l.nextElementSibling ? l.nextElementSibling.textContent : null;
          };
          out.resumen = {
            comparendos: val(/^Comparendos/i),
            multas: val(/^Multas/i),
            acuerdos: val(/^Acuerdos de pago/i),
            total: val(/^Total/i),
          };
        }

        return out;
      },
      SELECTORS
    )) as RawDomExtraction;

    const ext = interpretarDom(crudo, normalizada, masc);
    const advFinal = [...ext.advGlobal];
    if (!senal.estable) {
      advFinal.push("el contenido siguió cambiando durante la extracción");
    }

    let estadoFinal: SimitEstadoConsulta;
    let causaFinal: string | undefined;
    if (ext.registros.length === 0 && ext.acuerdos.length === 0) {
      estadoFinal = "EXTRACCION_PARCIAL";
      causaFinal = "sin_registros_extraibles";
      advFinal.push("hay filas en la página, pero no se pudo extraer ningún registro");
    } else if (!senal.estable) {
      estadoFinal = "EXTRACCION_PARCIAL";
      causaFinal = "contenido_inestable";
    } else if (!ext.completa) {
      estadoFinal = "EXTRACCION_PARCIAL";
      causaFinal = "extraccion_incompleta";
    } else if (ext.registros.length === 0) {
      estadoFinal = "SOLO_ACUERDOS_PAGO";
    } else {
      estadoFinal = "CON_INFRACCIONES";
    }

    etapaActual = "resultado";
    const finalRes = buildResult(estadoFinal, {
      causa: causaFinal,
      infracciones: ext.registros,
      acuerdos: ext.acuerdos,
      resumen: ext.resumen,
      advertencias: advFinal,
    });
    saveToCache(cacheKey, finalRes);
    return finalRes;
  } catch (error) {
    if (abortadoPor !== null) {
      const abortInfo = abortadoPor as { clave: "modal" | "captcha"; mensaje: string };
      const res = buildResult(
        abortInfo.clave === "captcha" ? "REQUIERE_INTERVENCION_HUMANA" : "ERROR_MODAL",
        {
          mensaje: abortInfo.mensaje,
          causa: abortInfo.clave === "captcha" ? "captcha" : "modal_no_cerrable",
        }
      );
      saveToCache(cacheKey, res);
      return res;
    }

    const msg = error instanceof Error ? error.message.split("\n")[0].slice(0, 260) : String(error);
    const isTimeout = msg.toLowerCase().includes("timeout");
    const estadoErr: SimitEstadoConsulta = isTimeout ? "TIEMPO_AGOTADO" : "ERROR_NAVEGACION";
    const res = buildResult(estadoErr, {
      mensaje: msg,
      causa: isTimeout ? `tiempo_${etapaActual}` : "error_navegacion",
    });
    return res;
  } finally {
    await page?.close().catch(() => {});
    await context?.close().catch(() => {});
    await browser?.close().catch(() => {});
  }
}

function saveToCache(key: string, data: SimitContratoV11) {
  if (data.estado_consulta === "ERROR_INTERNO" || data.estado_consulta === "ENTRADA_INVALIDA") {
    return;
  }
  if (cacheSimit.has(key)) {
    cacheSimit.delete(key);
  }
  cacheSimit.set(key, { ts: Date.now(), data: structuredClone(data) });
  while (cacheSimit.size > CACHE_MAX_ENTRIES) {
    const oldest = cacheSimit.keys().next().value;
    if (oldest) cacheSimit.delete(oldest);
    else break;
  }
}

async function esperarSenal(
  page: Page,
  timeoutMs: number
): Promise<{
  senal: "captcha" | "error" | "registros" | "sin_registros" | "desconocido" | "sin_senal";
  texto?: string;
  multas?: number;
  acuerdos?: number;
  estable?: boolean;
  en_resultados?: boolean;
}> {
  try {
    const handle = await page.waitForFunction(
      (s) => {
        const vis = (e: Element | null) => {
          if (!e) return false;
          if ("checkVisibility" in e && typeof (e as HTMLElement).checkVisibility === "function") {
            return (e as HTMLElement).checkVisibility({
              visibilityProperty: true,
              opacityProperty: true,
            });
          }
          const st = getComputedStyle(e);
          return (
            st.display !== "none" &&
            st.visibility === "visible" &&
            Number(st.opacity) > 0 &&
            e.getClientRects().length > 0
          );
        };

        const whc = document.querySelector(s.MODAL_CAPTCHA);
        if (vis(whc) && [...whc!.querySelectorAll(s.CONTROLES_CAPTCHA)].some(vis)) {
          return { senal: "captcha" as const };
        }

        const err = document.querySelector(s.MENSAJE_ERROR_CAMPO) as HTMLElement | null;
        if (vis(err) && err?.innerText.trim()) {
          return { senal: "error" as const, texto: err.innerText.trim() };
        }

        const toast = [...document.querySelectorAll(".toast, .swal2-popup, [role=alert]")].find(
          vis
        ) as HTMLElement | undefined;
        if (toast && toast.innerText.trim()) {
          return { senal: "error" as const, texto: toast.innerText.trim() };
        }

        if (!location.hash.startsWith(s.RUTA_RESULTADOS)) return null;

        const loader = document.querySelector(s.LOADER);
        if (loader && loader.classList.contains("active") && vis(loader)) return null;

        const multas = document.querySelectorAll(s.FILAS_MULTAS).length;
        const acuerdos = document.querySelectorAll(s.FILAS_ACUERDOS).length;
        if (multas || acuerdos) {
          return { senal: "registros" as const, multas, acuerdos };
        }

        const h = [...document.querySelectorAll("h1,h2,h3,h4")].find(
          (e) => vis(e) && (e as HTMLElement).innerText.trim().startsWith(s.TEXTO_SIN_REGISTROS)
        ) as HTMLElement | undefined;
        if (h) {
          return { senal: "sin_registros" as const, texto: h.innerText.trim() };
        }

        const raiz = document.querySelector("#mainView") || document.body;
        if (
          [...raiz.querySelectorAll("table tbody tr")].some(
            (tr) => vis(tr) && !tr.closest(".modal")
          )
        ) {
          return {
            senal: "desconocido" as const,
            texto: "Tabla visible que no es la de multas ni la de acuerdos.",
          };
        }

        return null;
      },
      SELECTORS,
      { timeout: timeoutMs, polling: 250 }
    );

    const senal = await handle.jsonValue();
    if (!senal) {
      return {
        senal: "sin_senal",
        en_resultados: page.url().includes(SELECTORS.RUTA_RESULTADOS),
      };
    }
    if (senal.senal !== "registros") {
      return senal;
    }

    // Estabilización de filas dinámicas (hasta 3 sondeos iguales consecutivos)
    let ultimo = "";
    let iguales = 0;
    const deadline = Date.now() + 8000;
    let lastMultas = senal.multas ?? 0;
    let lastAcuerdos = senal.acuerdos ?? 0;

    while (Date.now() < deadline) {
      const conteo = await page.evaluate(
        (s) => {
          const m = document.querySelectorAll(s.FILAS_MULTAS).length;
          const a = document.querySelectorAll(s.FILAS_ACUERDOS).length;
          const loaderEl = document.querySelector(s.LOADER);
          const loaderActive = !!(loaderEl && loaderEl.classList.contains("active"));
          return [m, a, loaderActive] as [number, number, boolean];
        },
        SELECTORS
      );
      lastMultas = conteo[0];
      lastAcuerdos = conteo[1];
      const sig = `${conteo[0]}:${conteo[1]}`;
      iguales = sig === ultimo && !conteo[2] ? iguales + 1 : 0;
      ultimo = sig;
      if (iguales >= 2) {
        return {
          senal: "registros",
          multas: lastMultas,
          acuerdos: lastAcuerdos,
          estable: true,
        };
      }
      await page.waitForTimeout(250);
    }

    return {
      senal: "registros",
      multas: lastMultas,
      acuerdos: lastAcuerdos,
      estable: false,
    };
  } catch (err) {
    const validando = await page
      .evaluate((sel) => {
        const e = document.querySelector(sel) as HTMLElement | null;
        if (!e) return false;
        const st = getComputedStyle(e);
        return st.display !== "none" && st.visibility === "visible" && Number(st.opacity) > 0;
      }, SELECTORS.MODAL_CAPTCHA)
      .catch(() => false);

    if (validando) {
      return {
        senal: "captcha",
        texto: "La validación de seguridad del sitio no terminó a tiempo.",
      };
    }

    const msg = err instanceof Error ? err.message : String(err);
    const isTimeout =
      (err instanceof Error && err.name === "TimeoutError") ||
      msg.toLowerCase().includes("timeout");
    if (!isTimeout) {
      console.error("[SIMIT esperarSenal unexpected error]", msg);
      throw err;
    }

    return {
      senal: "sin_senal",
      en_resultados: page.url().includes(SELECTORS.RUTA_RESULTADOS),
    };
  }
}

// ============================================================================
// CONSULTA COMPLEMENTARIA DE CÓDIGO DE INFRACCIÓN (GOOGLE SEARCH GROUNDING)
// ============================================================================
export async function lookupInfractionCodeWeb(
  code: string,
  plate?: string
): Promise<{
  code: string;
  descriptionMarkdown: string;
  sources: GroundingSource[];
}> {
  const cleanCode = code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  if (!cleanCode) {
    throw new Error("Código de infracción inválido.");
  }

  const ai = getGeminiClient();

  const prompt = `Busca en fuentes oficiales colombianas (Código Nacional de Tránsito Ley 769 de 2002, Resolución 3027 de 2010 y SIMIT) la descripción exacta de la infracción de tránsito código "${cleanCode}"${plate ? ` asociada a la consulta de la placa ${plate}` : ""}.
Resume de forma precisa en español:
- Descripción oficial de la infracción ${cleanCode}
- Categoría y equivalente en SMDLV / salarios mínimos diarios legales vigentes
- Si conlleva inmovilización o descuento por curso pedagógico.`;

  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
    },
  });

  const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seenUris = new Set<string>();
  const sources: GroundingSource[] = [];
  for (const chunk of rawChunks) {
    const uri = chunk.web?.uri;
    const title = chunk.web?.title;
    if (uri && !seenUris.has(uri)) {
      seenUris.add(uri);
      sources.push({ uri, title: title || uri });
    }
  }

  return {
    code: cleanCode,
    descriptionMarkdown: (response.text ?? "").trim(),
    sources,
  };
}

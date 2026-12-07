"""ETAPA 3 — Extracción de la página de resultados del SIMIT.

Dos capas:
- `leer_dom(pagina)`: lee textos crudos con selectores de la plantilla oficial (no modifica el DOM;
  trabaja sobre copias de los nodos). Lee también filas ocultas por la paginación propia del sitio.
- funciones puras (`interpretar`, `parse_moneda`, `parse_fecha`, `parse_codigo`): convierten los
  textos en estructuras nativas. Un dato ausente es None; nunca se inventa.
No recopila nombres ni documentos: la proyección de cada multa (que incluye el documento
enmascarado del infractor) no se lee.
"""
from __future__ import annotations

import re
from dataclasses import asdict, dataclass, field
from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

from web_search import selectores as S

PATRON_CODIGO = re.compile(r"[A-Z][0-9]{1,3}")  # p. ej. C02, D12; códigos fuera de patrón → advertencia


@dataclass
class Registro:
    tipo: str                      # COMPARENDO | MULTA | DESCONOCIDO
    numero: str | None             # número de comparendo, resolución o coactivo según la fila
    fecha: str | None              # ISO 8601 (AAAA-MM-DD)
    fecha_tipo: str | None         # "imposición", "resolución" o "coactivo", según la etiqueta
    codigo_infraccion: str | None  # solo el primero visible en la tabla
    descripcion: str | None
    estado: str | None
    secretaria: str | None
    valor: int | None              # pesos colombianos
    valor_a_pagar: int | None      # saldo a pagar mostrado
    placa: str | None              # tal como aparece en la fila (se enmascara en la salida)
    advertencias: list[str] = field(default_factory=list)


@dataclass
class AcuerdoPago:
    numero: str | None
    secretaria: str | None
    estado: str | None
    valor_acuerdo: int | None
    pendiente: int | None


@dataclass
class Extraccion:
    registros: list[Registro]
    acuerdos: list[AcuerdoPago]
    resumen: dict | None           # {"comparendos": int, "multas": int, "acuerdos": int, "total": int} (None si ausente)
    advertencias: list[str]
    completa: bool                 # False si faltan campos esenciales o el resumen no cuadra

    def a_dict(self) -> dict:
        return asdict(self)


# ------------------------------------------------------------------ parsers puros
def limpiar(texto: str | None) -> str | None:
    if texto is None:
        return None
    t = " ".join(texto.split())
    return t or None


def parse_moneda(texto: str | None) -> int | None:
    """'$ 1.234.567' → 1234567; '$1,234,567.00' → 1234567; '$ 0' → 0; ilegible → None."""
    t = limpiar(texto)
    if not t:
        return None
    t = re.sub(r"(?i)cop|\$|\s", "", t)
    if not re.fullmatch(r"-?[0-9.,]+", t):
        return None
    if "," in t and "." in t:  # el último separador es el decimal
        dec = "," if t.rfind(",") > t.rfind(".") else "."
        miles = "." if dec == "," else ","
        t = t.replace(miles, "").replace(dec, ".")
    elif "," in t or "." in t:
        sep = "," if "," in t else "."
        partes = t.split(sep)
        if len(partes) > 2 or len(partes[-1]) == 3:   # separador de miles
            t = t.replace(sep, "")
        else:                                          # separador decimal
            t = t.replace(sep, ".")
    try:  # redondeo comercial, como $UTIL.moneda del sitio ($ 1500.5 → $ 1.501)
        return int(Decimal(t).quantize(Decimal(1), rounding=ROUND_HALF_UP))
    except InvalidOperation:
        return None


_FORMATOS_FECHA = ("%d/%m/%Y", "%d/%m/%Y %H:%M:%S", "%d/%m/%Y %H:%M", "%Y-%m-%d", "%Y-%m-%dT%H:%M:%S", "%d-%m-%Y")


def parse_fecha(texto: str | None) -> str | None:
    t = limpiar(texto)
    if not t:
        return None
    m = re.search(r"\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2})?|\d{2}[/-]\d{2}[/-]\d{4}(?: \d{2}:\d{2}(?::\d{2})?)?", t)
    if not m:
        return None
    for fmt in _FORMATOS_FECHA:
        try:
            return datetime.strptime(m.group(0), fmt).date().isoformat()
        except ValueError:
            continue
    return None


def parse_codigo(texto: str | None) -> tuple[str | None, list[str]]:
    """'C02... ' → 'C02'; 'F... - Renuencia' → 'F' con advertencia; vacío → None."""
    t = limpiar(texto)
    if not t:
        return None, ["código de infracción ausente"]
    adv = []
    if "renuencia" in t.lower():
        adv.append("infracción marcada como renuencia")
    codigo = re.sub(r"\s*-\s*renuencia.*$", "", t, flags=re.I).rstrip(". ").strip()
    if t.rstrip().endswith("...") or "..." in t:
        adv.append("la tabla muestra solo la primera infracción; puede haber más en el detalle")
    if not codigo:
        return None, adv + ["código de infracción ausente"]
    if not PATRON_CODIGO.fullmatch(codigo):
        adv.append(f"código con formato no reconocido: {codigo!r}")
    return codigo, adv


def _tipo(texto: str | None) -> str:
    t = limpiar(texto) or ""
    return S.TEXTO_TIPO.get(t, "DESCONOCIDO")


def _fecha_tipo(etiqueta: str | None) -> str | None:
    t = (limpiar(etiqueta) or "").lower()
    for clave in ("imposición", "resolución", "coactivo"):
        if clave in t:
            return clave
    return None


def interpretar(crudo: dict) -> Extraccion:
    """Convierte la lectura cruda del DOM en estructuras tipadas. Pura: no usa el navegador."""
    adv_global: list[str] = list(crudo.get("advertencias", []))
    registros: list[Registro] = []
    vistos: set[tuple] = set()
    esenciales_ok = True
    for i, f in enumerate(crudo.get("filas", []), 1):
        codigo, adv = parse_codigo(f.get("codigo"))
        fecha_txt = f.get("fecha")
        r = Registro(
            tipo=_tipo(f.get("tipo")), numero=limpiar(f.get("numero")),
            fecha=parse_fecha(fecha_txt), fecha_tipo=_fecha_tipo(fecha_txt),
            codigo_infraccion=codigo, descripcion=limpiar(f.get("descripcion")),
            estado=limpiar(f.get("estado")), secretaria=limpiar(f.get("secretaria")),
            valor=parse_moneda(f.get("valor")), valor_a_pagar=parse_moneda(f.get("valor_pagar")),
            placa=limpiar(f.get("placa")), advertencias=adv)
        for campo, txt in (("valor", f.get("valor")), ("valor_a_pagar", f.get("valor_pagar")), ("fecha", fecha_txt)):
            if limpiar(txt) and getattr(r, campo) is None:
                r.advertencias.append(f"{campo} ilegible: {limpiar(txt)!r}")
        if r.tipo == "DESCONOCIDO":
            r.advertencias.append("tipo de registro no reconocido")
        if f.get("celdas_faltantes"):
            r.advertencias.append("celdas ausentes: " + ", ".join(f["celdas_faltantes"]))
        # El código de infracción es esencial (lo consume el RAG): sin él la extracción es parcial.
        if r.numero is None or r.tipo == "DESCONOCIDO" or r.codigo_infraccion is None or f.get("celdas_faltantes"):
            esenciales_ok = False
        # ETAPA 4: solo se omite una fila IDÉNTICA en todos sus campos; registros distintos con el
        # mismo número (p. ej. otro estado o valor) se conservan.
        clave = tuple((k, v) for k, v in asdict(r).items() if k != "advertencias")
        if r.numero and clave in vistos:
            adv_global.append(f"fila {i} duplicada ({r.tipo} {r.numero}); se omite")
            continue
        vistos.add(clave)
        registros.append(r)

    acuerdos = [AcuerdoPago(numero=limpiar(a.get("numero")), secretaria=limpiar(a.get("secretaria")),
                            estado=limpiar(a.get("estado")), valor_acuerdo=parse_moneda(a.get("valor_acuerdo")),
                            pendiente=parse_moneda(a.get("pendiente"))) for a in crudo.get("acuerdos", [])]

    resumen = None
    rc = crudo.get("resumen")
    if rc:
        def entero(x):
            x = limpiar(x)
            return int(x) if x and x.isdigit() else None
        resumen = {"comparendos": entero(rc.get("comparendos")), "multas": entero(rc.get("multas")),
                   "acuerdos": entero(rc.get("acuerdos")), "total": parse_moneda(rc.get("total"))}
        esperado = [resumen["comparendos"], resumen["multas"]]
        if None not in esperado:
            n_filas = len(crudo.get("filas", []))
            if sum(esperado) != n_filas:
                adv_global.append(f"el resumen indica {sum(esperado)} comparendos/multas y se leyeron {n_filas} filas")
                esenciales_ok = False
        if resumen["acuerdos"] is not None and resumen["acuerdos"] != len(acuerdos):
            adv_global.append(f"el resumen indica {resumen['acuerdos']} acuerdos y se leyeron {len(acuerdos)}")
            esenciales_ok = False
    return Extraccion(registros=registros, acuerdos=acuerdos, resumen=resumen,
                      advertencias=adv_global, completa=esenciales_ok)


# ------------------------------------------------------------------ lectura del DOM
_JS_LEER = """([sel]) => {
  const txt = n => n ? n.textContent : null;
  const sin = (td, quitar) => { if (!td) return null; const c = td.cloneNode(true);
    c.querySelectorAll(quitar).forEach(x => x.remove()); return c.textContent; };
  const celda = (tr, k) => tr.querySelector(`td[data-label="${sel.celda[k]}"]`);
  const out = {filas: [], acuerdos: [], resumen: null, advertencias: []};
  const tabla = document.querySelector(sel.tabla);
  if (tabla) {
    const ths = [...tabla.querySelectorAll('thead th')].map(th => th.textContent.trim()).filter(Boolean);
    const faltan = ['tipo','placa','secretaria','infraccion','estado','valor','valor_pagar']
      .filter(k => !ths.includes(sel.celda[k]));
    if (faltan.length) out.advertencias.push('encabezados ausentes: ' + faltan.map(k => sel.celda[k]).join(', '));
    for (const tr of document.querySelectorAll(sel.filas)) {
      const tTipo = celda(tr, 'tipo'), tInf = celda(tr, 'infraccion');
      const falt = Object.keys(sel.celda).filter(k => k !== 'notificacion' && !celda(tr, k)).map(k => sel.celda[k]);
      const pop = tInf ? tInf.querySelector('span.popover-infraccion') : null;
      out.filas.push({
        tipo: tTipo ? txt(tTipo.querySelector('p.font-weight-bold')) : null,
        numero: tTipo ? txt(tTipo.querySelector('a u')) : null,
        fecha: tTipo ? txt(tTipo.querySelector('span.fs-13')) : null,
        placa: txt(celda(tr, 'placa')),
        secretaria: sin(celda(tr, 'secretaria'), 'p'),
        codigo: pop ? txt(pop.querySelector('label')) : null,   // solo dentro del popover: nunca la proyección
        descripcion: pop ? pop.getAttribute('data-content') : null,
        estado: sin(celda(tr, 'estado'), 'p'),
        valor: sin(celda(tr, 'valor'), 'p'),
        valor_pagar: sin(celda(tr, 'valor_pagar'), 'p, div'),
        celdas_faltantes: falt,
      });
    }
  }
  for (const tr of document.querySelectorAll(sel.filasAcuerdos)) {
    const tds = tr.querySelectorAll('td');
    out.acuerdos.push({numero: tds[0] ? sin(tds[0], 'p, a') : null, secretaria: txt(tds[1]),
      estado: txt(tds[2]), valor_acuerdo: txt(tds[3]), pendiente: tds[4] ? sin(tds[4], 'p') : null});
  }
  const res = document.querySelector(sel.resumen);
  if (res) {
    const val = re => { const l = [...res.querySelectorAll('label')].find(x => re.test(x.textContent.trim()));
      return l && l.nextElementSibling ? l.nextElementSibling.textContent : null; };
    out.resumen = {comparendos: val(/^Comparendos/i), multas: val(/^Multas/i),
                   acuerdos: val(/^Acuerdos de pago/i), total: val(/^Total/i)};
  }
  return out;
}"""


def leer_dom(pagina) -> dict:
    sel = {"tabla": S.TABLA_MULTAS, "filas": S.FILAS_MULTAS, "filasAcuerdos": S.FILAS_ACUERDOS,
           "resumen": S.RESUMEN, "celda": S.CELDA}
    return pagina.evaluate(_JS_LEER, [sel])


def extraer(pagina) -> Extraccion:
    return interpretar(leer_dom(pagina))

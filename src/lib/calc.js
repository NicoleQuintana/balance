/* ---------- Números y formato ---------- */

export function num(v) {
  if (v === null || v === undefined || v === '') return 0
  const x = Number(String(v).replace(',', '.'))
  return Number.isFinite(x) ? x : 0
}

const fmtPesos = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
})
export const pesos = (v) => fmtPesos.format(Math.round(v || 0))
export const fmtNum = (v, dec = 1) =>
  new Intl.NumberFormat('es-AR', { maximumFractionDigits: dec }).format(v || 0)
export const corto = (v) => (Math.abs(v) >= 1000 ? `${fmtNum(v / 1000, 0)}k` : fmtNum(v, 0))

/* ---------- Fechas (siempre "AAAA-MM-DD", hora local) ---------- */

export function aFecha(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export function aISO(date) {
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${m}-${d}`
}
export const hoyISO = () => aISO(new Date())
export function sumarDias(iso, n) {
  const d = aFecha(iso)
  d.setDate(d.getDate() + n)
  return aISO(d)
}
export function sumarMeses(iso, n) {
  const d = aFecha(iso)
  return aISO(new Date(d.getFullYear(), d.getMonth() + n, 1))
}
export const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
export const diaSemana = (iso) => (aFecha(iso).getDay() + 6) % 7 // lunes = 0

export function rangoSemana(iso) {
  const desde = sumarDias(iso, -diaSemana(iso))
  return { desde, hasta: sumarDias(desde, 6) }
}
export function rangoMes(iso) {
  const d = aFecha(iso)
  return {
    desde: aISO(new Date(d.getFullYear(), d.getMonth(), 1)),
    hasta: aISO(new Date(d.getFullYear(), d.getMonth() + 1, 0)),
  }
}
export const enRango = (iso, r) => iso >= r.desde && iso <= r.hasta
export function diasDelRango(r) {
  const dias = []
  for (let d = r.desde; d <= r.hasta; d = sumarDias(d, 1)) dias.push(d)
  return dias
}
export const fechaCorta = (iso) =>
  aFecha(iso).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' })

/* ---------- Combustible (nafta, GNC o los dos) ---------- */

export const COMBUSTIBLES = {
  nafta: { nombre: 'Nafta', unidad: 'l', unidadLarga: 'litro' },
  gnc: { nombre: 'GNC', unidad: 'm³', unidadLarga: 'm³' },
}
export const combDe = (carga) => (carga?.combustible === 'gnc' ? 'gnc' : 'nafta')

export function infoCombustible(ajustes) {
  const tipo = ajustes?.combustible === 'gnc' || ajustes?.combustible === 'ambos' ? ajustes.combustible : 'nafta'
  if (tipo === 'ambos') return { tipo, nombre: 'Combustible', usado: 'Combustible usado', unidad: null }
  return { tipo, ...COMBUSTIBLES[tipo], usado: tipo === 'gnc' ? 'GNC usado' : 'Nafta usada' }
}

const porKm = (a, b) => num(a.kmOdometro) - num(b.kmOdometro)
const conKm = (cargas) => cargas.filter((c) => num(c.kmOdometro) > 0).sort(porKm)

// Ventana entre dos tanques llenos: los km entre ellos y todo lo que se cargó en el medio
// (incluido el segundo lleno). Así las cargas parciales no arruinan el cálculo.
function ventanaLlenas(cargas, iso) {
  const ord = conKm(cargas)
  const llenas = ord.filter((c) => c.lleno)
  let sub = llenas.filter((c) => c.fecha <= iso)
  if (sub.length < 2) sub = llenas
  if (sub.length < 2) return null
  sub = sub.slice(-4)
  const desde = num(sub[0].kmOdometro)
  const hasta = num(sub.at(-1).kmOdometro)
  const medio = ord.filter((c) => num(c.kmOdometro) > desde && num(c.kmOdometro) <= hasta)
  const km = hasta - desde
  const cantidad = medio.reduce((s, c) => s + num(c.litros), 0)
  const monto = medio.reduce((s, c) => s + num(c.monto), 0)
  return km > 0 && cantidad > 0 ? { km, cantidad, monto } : null
}

// Con nafta y GNC no hay un solo tanque para llenar: se promedia lo pagado entre cargas.
// Con muchas cargas el error de las parciales se compensa.
function costoPorKmMezcla(cargas, iso) {
  const validas = conKm(cargas).filter((c) => num(c.monto) > 0)
  if (validas.length < 3) return null
  let sub = validas.filter((c) => c.fecha <= iso)
  if (sub.length < 3) sub = validas
  sub = sub.slice(-10)
  const km = num(sub.at(-1).kmOdometro) - num(sub[0].kmOdometro)
  const monto = sub.slice(1).reduce((s, c) => s + num(c.monto), 0)
  return km > 0 && monto > 0 ? monto / km : null
}

// Rendimiento (km por litro o por m³) cuando el auto usa un solo combustible:
// entre dos tanques llenos; si todavía no hay dos, el estimado de Ajustes.
export function rendimiento(cargas, ajustes) {
  const info = infoCombustible(ajustes)
  if (info.tipo === 'ambos') return { kmPorUnidad: null, fuente: null }
  const v = ventanaLlenas(cargas.filter((c) => combDe(c) === info.tipo), '9999-12-31')
  if (v) return { kmPorUnidad: v.km / v.cantidad, fuente: 'real' }
  const manual = num(ajustes?.kmPorLitroManual)
  if (manual > 0) return { kmPorUnidad: manual, fuente: 'manual' }
  return { kmPorUnidad: null, fuente: null }
}

// Precio por litro (o m³) de la última carga hecha hasta esa fecha.
export function precioUnidadEn(cargas, iso) {
  const validas = cargas
    .filter((c) => num(c.litros) > 0 && num(c.monto) > 0)
    .sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0))
  if (!validas.length) return null
  let elegida = validas[0]
  for (const c of validas) if (c.fecha <= iso) elegida = c
  return num(elegida.monto) / num(elegida.litros)
}

export function crearContexto(cargas, ajustes) {
  const info = infoCombustible(ajustes)
  const rend = rendimiento(cargas, ajustes)
  const costoKm = (iso) => {
    if (info.tipo === 'ambos') return costoPorKmMezcla(cargas, iso) ?? 0
    const v = ventanaLlenas(cargas.filter((c) => combDe(c) === info.tipo), iso)
    if (v) return v.monto / v.km
    if (rend.kmPorUnidad && info.tipo !== 'ambos') {
      const precio = precioUnidadEn(cargas.filter((c) => combDe(c) === info.tipo), iso)
      return precio ? precio / rend.kmPorUnidad : 0
    }
    return 0
  }
  return { info, rend, costoKm }
}

/* ---------- Alquiler del auto ---------- */

const DIAS_PERIODO = { dia: 1, semana: 7, mes: 30.4375 }
export const PERIODOS_ALQUILER = [
  { valor: 'dia', etiqueta: 'Por día' },
  { valor: 'semana', etiqueta: 'Semanal' },
  { valor: 'mes', etiqueta: 'Mensual' },
]

export function alquilerDiario(ajustes) {
  if (ajustes?.tipoAuto !== 'alquilado') return 0
  return num(ajustes.alquilerMonto) / (DIAS_PERIODO[ajustes.alquilerPeriodo] ?? 7)
}

// Alquiler de los días transcurridos del período (hasta hoy), desde que se alquila el auto.
export function alquilerEnRango(ajustes, r, hoy = hoyISO()) {
  const diario = alquilerDiario(ajustes)
  if (!diario) return 0
  const desde = ajustes.alquilerDesde && ajustes.alquilerDesde > r.desde ? ajustes.alquilerDesde : r.desde
  const hasta = r.hasta < hoy ? r.hasta : hoy
  if (desde > hasta) return 0
  return diario * diasDelRango({ desde, hasta }).length
}

/* ---------- Jornadas ---------- */

// Km de la jornada: por cuentakilómetros (inicio y fin) o el total del día cargado directo.
export const usaCuentakm = (j) => num(j.kmFin) > 0 && num(j.kmInicio) > 0
export const kmJornada = (j) =>
  usaCuentakm(j) ? Math.max(0, num(j.kmFin) - num(j.kmInicio)) : Math.max(0, num(j.kmDia))

export function calcularJornada(j, ctx) {
  const km = kmJornada(j)
  const efectivo = num(j.efectivo)
  const app = num(j.app)
  const propinas = num(j.propinas)
  const peajes = num(j.peajes)
  const horas = num(j.horas)
  const ingresos = efectivo + app + propinas
  const nafta = km * ctx.costoKm(j.fecha || hoyISO())
  const ganancia = ingresos - peajes - nafta
  return {
    km, efectivo, app, propinas, peajes, horas, ingresos, nafta, ganancia,
    porHora: horas > 0 ? ganancia / horas : 0,
  }
}

export function totalizar(jornadas, ctx) {
  const t = { km: 0, efectivo: 0, app: 0, propinas: 0, peajes: 0, horas: 0, ingresos: 0, nafta: 0, ganancia: 0 }
  for (const j of jornadas) {
    const r = calcularJornada(j, ctx)
    for (const k of Object.keys(t)) t[k] += r[k]
  }
  return {
    ...t,
    cantidad: jornadas.length,
    gastos: t.nafta + t.peajes,
    porHora: t.horas > 0 ? t.ganancia / t.horas : 0,
  }
}

/* ---------- Mejor horario ---------- */

export const FRANJAS = ['Mañana', 'Tarde', 'Noche', 'Madrugada']
export function franja(hora) {
  if (!hora) return null
  const h = Number(hora.split(':')[0])
  if (h < 6) return 'Madrugada'
  if (h < 12) return 'Mañana'
  if (h < 18) return 'Tarde'
  return 'Noche'
}

export function mejorHorario(jornadas, ctx) {
  const porDia = DIAS.map((nombre) => ({ nombre, ganancia: 0, horas: 0 }))
  const porFranja = FRANJAS.map((nombre) => ({ nombre, ganancia: 0, horas: 0 }))
  for (const j of jornadas) {
    const r = calcularJornada(j, ctx)
    if (r.horas <= 0) continue
    const d = porDia[diaSemana(j.fecha)]
    d.ganancia += r.ganancia
    d.horas += r.horas
    const f = porFranja.find((x) => x.nombre === franja(j.horaInicio))
    if (f) {
      f.ganancia += r.ganancia
      f.horas += r.horas
    }
  }
  const cerrar = (arr) => arr.map((x) => ({ ...x, porHora: x.horas > 0 ? x.ganancia / x.horas : 0 }))
  return { porDia: cerrar(porDia), porFranja: cerrar(porFranja) }
}

/* ---------- Kilometraje, uso personal y mantenimiento ---------- */

function lecturas(jornadas, cargas, gastos = []) {
  return [
    ...jornadas.flatMap((j) => [num(j.kmInicio), num(j.kmFin)]),
    ...cargas.map((c) => num(c.kmOdometro)),
    ...gastos.map((g) => num(g.kmOdometro)),
  ].filter((v) => v > 0)
}

export const kmActual = (jornadas, cargas, gastos = []) => Math.max(0, ...lecturas(jornadas, cargas, gastos))

export function usoPersonal(jornadas, cargas, ctx) {
  const l = lecturas(jornadas, cargas)
  if (l.length < 2) return null
  const total = Math.max(...l) - Math.min(...l)
  const trabajo = jornadas.reduce((s, j) => s + kmJornada(j), 0)
  const personal = Math.max(0, total - trabajo)
  return { total, trabajo, personal, costo: personal * ctx.costoKm(hoyISO()) }
}

export function estadoMantenimiento(ajustes, km) {
  return [
    { clave: 'Service', nombre: 'Service', ultimo: ajustes.kmUltimoService, intervalo: ajustes.intervaloService },
    { clave: 'Aceite', nombre: 'Cambio de aceite', ultimo: ajustes.kmUltimoAceite, intervalo: ajustes.intervaloAceite },
  ].map((m) => {
    const ultimo = num(m.ultimo)
    const intervalo = num(m.intervalo)
    const costo = num(ajustes[`costo${m.clave}`])
    if (!ultimo || !intervalo) return { ...m, costo, configurado: false }
    const proximo = ultimo + intervalo
    const faltan = proximo - km
    const estado = faltan <= 0 ? 'vencido' : faltan <= 1000 ? 'pronto' : 'ok'
    return { ...m, costo, configurado: true, proximo, faltan, estado }
  })
}

/* ---------- Estaciones ---------- */

export function resumenEstaciones(cargas) {
  const mapa = new Map()
  for (const c of cargas) {
    const nombre = (c.estacion || '').trim()
    if (!nombre) continue
    const comb = combDe(c)
    const clave = `${nombre.toLowerCase()}|${comb}`
    const e = mapa.get(clave) ?? { nombre, combustible: COMBUSTIBLES[comb].nombre, unidad: COMBUSTIBLES[comb].unidad, veces: 0, litros: 0, monto: 0 }
    e.veces += 1
    e.litros += num(c.litros)
    e.monto += num(c.monto)
    mapa.set(clave, e)
  }
  return [...mapa.values()]
    .map((e) => ({ ...e, precioLitro: e.litros > 0 ? e.monto / e.litros : 0 }))
    .sort((a, b) => b.veces - a.veces)
}

/* ---------- Gastos del auto ---------- */

export const TIPOS_GASTO = [
  { valor: 'Service', etiqueta: 'Service', nombre: 'Service' },
  { valor: 'Aceite', etiqueta: 'Aceite', nombre: 'Cambio de aceite' },
  { valor: 'Repuesto', etiqueta: 'Repuesto', nombre: 'Repuesto o arreglo' },
  { valor: 'Otro', etiqueta: 'Otro', nombre: 'Otro gasto' },
]
export const nombreGasto = (tipo) => TIPOS_GASTO.find((t) => t.valor === tipo)?.nombre ?? 'Gasto'
export const totalGastos = (gastos) => gastos.reduce((s, g) => s + num(g.monto), 0)

// Lo ganado trabajando desde el último service (o aceite), para ver cuánto del próximo ya cubriste.
// Las jornadas cargadas con "km del día" no tienen cuentakilómetros: se toman por fecha,
// desde el primer registro en que el auto ya había pasado ese kilometraje.
export function ganadoDesde(jornadas, ctx, kmDesde, otros = []) {
  const desde = num(kmDesde)
  const fechas = [...jornadas.filter(usaCuentakm).map((j) => ({ km: num(j.kmInicio), fecha: j.fecha })),
    ...otros.map((o) => ({ km: num(o.kmOdometro), fecha: o.fecha }))]
    .filter((x) => x.km >= desde && x.fecha)
    .map((x) => x.fecha)
    .sort()
  const fechaDesde = fechas[0]
  return totalizar(jornadas.filter((j) =>
    usaCuentakm(j) ? num(j.kmInicio) >= desde : Boolean(fechaDesde && j.fecha >= fechaDesde)), ctx).ganancia
}

/* ---------- Plataformas ---------- */

export const PLATAFORMAS_SUGERIDAS = ['Uber', 'Didi', 'Cabify', 'inDrive']
const COLORES_PLATAFORMA = {
  uber: { fondo: '#f4f4f5', texto: '#0a0a0b' },
  didi: { fondo: '#ff7a1a', texto: '#0a0a0b' },
  cabify: { fondo: '#8b5cf6', texto: '#ffffff' },
  indrive: { fondo: '#a3e635', texto: '#0a0a0b' },
}
const PALETA_EXTRA = ['#60a5fa', '#f472b6', '#facc15', '#2dd4bf', '#f87171', '#94a3b8']

export const nombrePlataforma = (p) => (p === 'Didi' ? 'DiDi' : p)

export function colorPlataforma(nombre = '') {
  const clave = nombre.toLowerCase().replace(/\s+/g, '')
  if (COLORES_PLATAFORMA[clave]) return COLORES_PLATAFORMA[clave]
  let h = 0
  for (const ch of clave) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return { fondo: PALETA_EXTRA[h % PALETA_EXTRA.length], texto: '#0a0a0b' }
}

export function plataformasDe(ajustes) {
  const lista = Array.isArray(ajustes?.plataformas) ? ajustes.plataformas.filter(Boolean) : []
  return lista.length ? lista : ['Uber', 'Didi']
}

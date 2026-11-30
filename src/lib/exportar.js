import { calcularJornada, combDe, COMBUSTIBLES, hoyISO, nombreGasto, num } from './calc'

const porFecha = (a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0)

export async function exportarExcel(jornadas, cargas, gastos, ctx) {
  const XLSX = await import('xlsx')

  const filasJornadas = [...jornadas].sort(porFecha).map((j) => {
    const r = calcularJornada(j, ctx)
    return {
      Fecha: j.fecha,
      Plataforma: j.plataforma,
      'Hora de inicio': j.horaInicio || '',
      Horas: r.horas,
      'Km inicio': num(j.kmInicio) || '',
      'Km fin': num(j.kmFin) || '',
      'Km trabajados': r.km,
      Efectivo: r.efectivo,
      'App / tarjeta': r.app,
      Propinas: r.propinas,
      Peajes: r.peajes,
      'Combustible (estimado)': Math.round(r.nafta),
      'Ganancia limpia': Math.round(r.ganancia),
      'Ganancia por hora': Math.round(r.porHora),
    }
  })

  const filasNafta = [...cargas].sort(porFecha).map((c) => ({
    Fecha: c.fecha,
    Combustible: COMBUSTIBLES[combDe(c)].nombre,
    Estación: c.estacion || '',
    Cantidad: num(c.litros),
    'Lleno': c.lleno ? 'Sí' : 'No',
    Unidad: COMBUSTIBLES[combDe(c)].unidad,
    Monto: num(c.monto),
    'Precio por unidad': num(c.litros) > 0 ? Math.round(num(c.monto) / num(c.litros)) : '',
    Cuentakilómetros: num(c.kmOdometro),
  }))

  const filasGastos = [...gastos].sort(porFecha).map((g) => ({
    Fecha: g.fecha,
    Tipo: nombreGasto(g.tipo),
    Detalle: g.detalle || '',
    Monto: num(g.monto),
    Cuentakilómetros: num(g.kmOdometro) || '',
  }))

  const libro = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(libro, XLSX.utils.json_to_sheet(filasJornadas), 'Jornadas')
  XLSX.utils.book_append_sheet(libro, XLSX.utils.json_to_sheet(filasNafta), 'Combustible')
  XLSX.utils.book_append_sheet(libro, XLSX.utils.json_to_sheet(filasGastos), 'Gastos del auto')
  XLSX.writeFile(libro, `kilometro-neto-${hoyISO()}.xlsx`)
}

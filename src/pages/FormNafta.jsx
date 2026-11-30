import { useMemo, useState } from 'react'
import { combDe, COMBUSTIBLES, fmtNum, hoyISO, num, pesos } from '../lib/calc'
import { Campo, Segmentos } from '../components/ui'

// Carga de combustible: nafta (litros) o GNC (m³).
const VACIA = { fecha: '', litros: '', monto: '', kmOdometro: '', estacion: '' }

// Precio por litro (o m³) de la última carga de ese combustible, para completar solo.
function ultimoPrecio(cargas, comb) {
  const previas = cargas
    .filter((x) => combDe(x) === comb && num(x.litros) > 0 && num(x.monto) > 0)
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
  return previas[0] ? Math.round(num(previas[0].precioUnidad) || num(previas[0].monto) / num(previas[0].litros)) : 0
}

const leerModo = () => {
  try { return localStorage.getItem('balance:modoCarga') === 'litros' ? 'litros' : 'precio' } catch { return 'precio' }
}

export default function FormNafta({ inicial, cargas, kmAct, info, onGuardar, onCancelar }) {
  const ultima = useMemo(
    () => [...cargas].sort((a, b) => (a.fecha < b.fecha ? 1 : -1))[0],
    [cargas],
  )
  const [f, setF] = useState(() =>
    inicial
      ? Object.fromEntries(Object.entries({ ...VACIA, ...inicial }).map(([k, v]) => [k, v === 0 ? '' : String(v ?? '')]))
      : { ...VACIA, fecha: hoyISO() })
  const [comb, setComb] = useState(() =>
    info.tipo !== 'ambos' ? info.tipo : inicial ? combDe(inicial) : ultima ? combDe(ultima) : 'nafta')
  const [lleno, setLleno] = useState(() => Boolean(inicial?.lleno))
  // Cómo se carga la cantidad: con el precio por litro del surtidor (calcula los litros) o con los litros.
  const [modo, setModo] = useState(() => (inicial ? (num(inicial.precioUnidad) ? 'precio' : 'litros') : leerModo()))
  const [precio, setPrecio] = useState(() => {
    if (inicial) return num(inicial.precioUnidad) ? String(inicial.precioUnidad) : ''
    const p = ultimoPrecio(cargas, info.tipo !== 'ambos' ? info.tipo : ultima ? combDe(ultima) : 'nafta')
    return p ? String(p) : ''
  })
  const cambiarModo = (m) => {
    setModo(m)
    if (m === 'precio' && !num(precio) && num(f.litros) > 0 && num(f.monto) > 0) {
      setPrecio(String(Math.round(num(f.monto) / num(f.litros))))
    }
    try { localStorage.setItem('balance:modoCarga', m) } catch { /* nada */ }
  }
  const cambiarComb = (nuevo) => {
    setComb(nuevo)
    if (!inicial) { const p = ultimoPrecio(cargas, nuevo); setPrecio(p ? String(p) : '') }
  }
  const [errores, setErrores] = useState({})
  const cambiar = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const estaciones = useMemo(
    () => [...new Set(cargas.map((c) => (c.estacion || '').trim()).filter(Boolean))],
    [cargas],
  )
  const c = COMBUSTIBLES[comb]
  const litrosCalc = modo === 'precio' ? (num(precio) > 0 ? num(f.monto) / num(precio) : 0) : num(f.litros)
  const precioUnidad = modo === 'precio' ? num(precio) : litrosCalc > 0 ? num(f.monto) / litrosCalc : 0

  const enviar = (e) => {
    e.preventDefault()
    const err = {}
    if (!f.fecha) err.fecha = 'Poné la fecha'
    if (!num(f.monto)) err.monto = '¿Cuánto pagaste?'
    if (modo === 'precio') {
      if (!num(precio)) err.precio = `¿A cuánto estaba el ${c.unidadLarga}?`
    } else if (!num(f.litros)) err.litros = comb === 'gnc' ? '¿Cuántos m³ cargaste?' : '¿Cuántos litros cargaste?'
    if (!num(f.kmOdometro)) err.kmOdometro = 'Lo necesito para calcular el consumo'
    setErrores(err)
    if (Object.keys(err).length) return
    const datos = {
      fecha: f.fecha,
      combustible: comb,
      lleno,
      litros: Math.round(litrosCalc * 100) / 100,
      precioUnidad: modo === 'precio' ? num(precio) : 0,
      monto: num(f.monto),
      kmOdometro: num(f.kmOdometro),
      estacion: f.estacion.trim(),
    }
    if (inicial?.id) datos.id = inicial.id
    onGuardar(datos)
  }

  return (
    <form className="formulario" onSubmit={enviar} noValidate>
      {info.tipo === 'ambos' && (
        <Segmentos
          opciones={[{ valor: 'nafta', etiqueta: 'Nafta' }, { valor: 'gnc', etiqueta: 'GNC' }]}
          valor={comb}
          onCambio={cambiarComb}
        />
      )}
      <Campo etiqueta="Fecha" type="date" value={f.fecha} onChange={cambiar('fecha')} error={errores.fecha} />
      <div className="grupo">
        <span className="campo-etiqueta">Sabés…</span>
        <Segmentos
          opciones={[
            { valor: 'precio', etiqueta: comb === 'gnc' ? 'Precio por m³' : 'Precio por litro' },
            { valor: 'litros', etiqueta: comb === 'gnc' ? 'Los m³' : 'Los litros' },
          ]}
          valor={modo}
          onCambio={cambiarModo}
        />
      </div>
      <div className="dos-col">
        <Campo etiqueta="Pagaste" inputMode="decimal" prefijo="$" value={f.monto} onChange={cambiar('monto')} error={errores.monto} />
        {modo === 'precio' ? (
          <Campo etiqueta={comb === 'gnc' ? 'Precio por m³' : 'Precio por litro'} inputMode="decimal" prefijo="$"
            value={precio} onChange={(e) => setPrecio(e.target.value)} error={errores.precio} />
        ) : (
          <Campo etiqueta={comb === 'gnc' ? 'Metros cúbicos' : 'Litros'} inputMode="decimal" sufijo={c.unidad}
            value={f.litros} onChange={cambiar('litros')} error={errores.litros} />
        )}
      </div>
      <Campo etiqueta="Cuentakilómetros" inputMode="numeric" sufijo="km"
        placeholder={kmAct ? fmtNum(kmAct, 0) : ''} value={f.kmOdometro}
        onChange={cambiar('kmOdometro')} error={errores.kmOdometro}
        />
      <label className="casilla">
        <input type="checkbox" checked={lleno} onChange={(e) => setLleno(e.target.checked)} />
        <span>
          <b>{comb === 'gnc' ? 'Llené el tubo' : 'Llené el tanque'}</b>
          <span className="campo-msj">
            El consumo se calcula entre dos cargas llenas. Las parciales igual cuentan como gasto.
          </span>
        </span>
      </label>
      <Campo etiqueta="Estación" list="estaciones" placeholder="Opcional" autoComplete="off"
        value={f.estacion} onChange={cambiar('estacion')} />
      <datalist id="estaciones">
        {estaciones.map((e) => <option key={e} value={e} />)}
      </datalist>

      {modo === 'precio' && litrosCalc > 0 && (
        <p className="tenue">Te entraron <b className="blanco">{fmtNum(litrosCalc)} {comb === 'gnc' ? 'm³' : 'litros'}</b>.</p>
      )}
      {modo === 'litros' && precioUnidad > 0 && (
        <p className="tenue">Te salió <b className="blanco">{pesos(precioUnidad)}</b> el {c.unidadLarga}.</p>
      )}

      <div className="botones">
        {inicial && <button type="button" className="btn-secundario" onClick={onCancelar}>Cancelar</button>}
        <button type="submit" className="btn-primario">{inicial ? 'Guardar cambios' : 'Guardar carga'}</button>
      </div>
    </form>
  )
}

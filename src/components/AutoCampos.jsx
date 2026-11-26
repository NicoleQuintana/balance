import { useState } from 'react'
import { colorPlataforma, nombrePlataforma, PERIODOS_ALQUILER, PLATAFORMAS_SUGERIDAS } from '../lib/calc'
import { Campo, Segmentos } from './ui'

function SelectorPlataformas({ elegidas, onCambio, error }) {
  const [nueva, setNueva] = useState('')
  const opciones = [...PLATAFORMAS_SUGERIDAS, ...elegidas.filter((p) => !PLATAFORMAS_SUGERIDAS.includes(p))]
  const alternar = (p) =>
    onCambio(elegidas.includes(p) ? elegidas.filter((x) => x !== p) : [...elegidas, p])
  const agregar = () => {
    const nombre = nueva.trim()
    if (!nombre) return
    const existente = opciones.find((p) => p.toLowerCase() === nombre.toLowerCase())
    if (existente) { if (!elegidas.includes(existente)) onCambio([...elegidas, existente]) }
    else onCambio([...elegidas, nombre])
    setNueva('')
  }
  return (
    <div className="grupo">
      <span className="campo-etiqueta">En qué apps trabajás</span>
      <div className="chips">
        {opciones.map((p) => {
          const activa = elegidas.includes(p)
          const { fondo, texto } = colorPlataforma(p)
          return (
            <button key={p} type="button" className={`chip ${activa ? 'activo' : ''}`} aria-pressed={activa}
              style={activa ? { background: fondo, color: texto } : undefined} onClick={() => alternar(p)}>
              {!activa && <span className="chip-punto" style={{ background: fondo }} />}
              {nombrePlataforma(p)}
            </button>
          )
        })}
      </div>
      <div className="agregar">
        <Campo etiqueta="¿Otra?" placeholder="Escribí el nombre" value={nueva} autoComplete="off"
          onChange={(e) => setNueva(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregar() } }} />
        <button type="button" className="btn-secundario" onClick={agregar}>Agregar</button>
      </div>
      {error && <span className="campo-msj error">{error}</span>}
    </div>
  )
}

// Datos del auto: propio o alquilado (con su costo) y qué combustible usa.
// Se usa en la pantalla de bienvenida y en Ajustes.
export default function AutoCampos({ valores, onCambio, errores = {} }) {
  const set = (k) => (v) => onCambio({ ...valores, [k]: v })
  const alquilado = valores.tipoAuto === 'alquilado'

  return (
    <>
      <SelectorPlataformas elegidas={valores.plataformas ?? []} onCambio={set('plataformas')} error={errores.plataformas} />

      <div className="grupo">
        <span className="campo-etiqueta">El auto es…</span>
        <Segmentos
          opciones={[{ valor: 'propio', etiqueta: 'Propio' }, { valor: 'alquilado', etiqueta: 'Alquilado' }]}
          valor={valores.tipoAuto}
          onCambio={set('tipoAuto')}
        />
      </div>

      {alquilado && (
        <div className="grupo grupo-caja">
          <Campo etiqueta="Cuánto pagás de alquiler" inputMode="decimal" prefijo="$"
            value={valores.alquilerMonto} onChange={(e) => set('alquilerMonto')(e.target.value)}
            error={errores.alquilerMonto} />
          <Segmentos opciones={PERIODOS_ALQUILER} valor={valores.alquilerPeriodo} onCambio={set('alquilerPeriodo')} />
          <Campo etiqueta="Lo alquilás desde" type="date" value={valores.alquilerDesde}
            onChange={(e) => set('alquilerDesde')(e.target.value)}
            ayuda="Se descuenta de tu ganancia, repartido por día, a partir de esta fecha." />
        </div>
      )}

      <div className="grupo">
        <span className="campo-etiqueta">Qué le cargás</span>
        <Segmentos
          opciones={[
            { valor: 'nafta', etiqueta: 'Nafta' },
            { valor: 'gnc', etiqueta: 'GNC' },
            { valor: 'ambos', etiqueta: 'Los dos' },
          ]}
          valor={valores.combustible}
          onCambio={set('combustible')}
        />
        {valores.combustible === 'ambos' && (
          <span className="campo-msj">En cada carga vas a elegir si fue nafta o GNC.</span>
        )}
      </div>

      <div className="grupo">
        <span className="campo-etiqueta">Cómo cargás los km de cada jornada</span>
        <Segmentos
          opciones={[{ valor: 'cuentakm', etiqueta: 'Cuentakilómetros' }, { valor: 'total', etiqueta: 'Km del día' }]}
          valor={valores.modoKm}
          onCambio={set('modoKm')}
        />
        <span className="campo-msj">
          {valores.modoKm === 'total'
            ? 'Ponés un solo número, por ejemplo el que te muestra la app. Más rápido, pero no cuenta lo que manejás con la app apagada.'
            : 'Anotás lo que marca el auto al arrancar y al terminar. Es lo más preciso.'}
        </span>
      </div>
    </>
  )
}

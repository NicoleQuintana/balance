import { useState } from 'react'
import { hoyISO, num, plataformasDe } from '../lib/calc'
import AutoCampos from '../components/AutoCampos'

// Primera vez que se entra: contanos de tu auto.
export default function Bienvenida({ ajustes, guardarAjustes }) {
  const [v, setV] = useState({
    tipoAuto: ajustes.tipoAuto || 'propio',
    alquilerMonto: num(ajustes.alquilerMonto) ? String(ajustes.alquilerMonto) : '',
    alquilerPeriodo: ajustes.alquilerPeriodo || 'semana',
    alquilerDesde: ajustes.alquilerDesde || hoyISO(),
    combustible: ajustes.combustible || 'nafta',
    modoKm: ajustes.modoKm || 'cuentakm',
    plataformas: plataformasDe(ajustes),
  })
  const [errores, setErrores] = useState({})

  const empezar = (e) => {
    e.preventDefault()
    const err = {}
    if (!v.plataformas.length) err.plataformas = 'Elegí al menos una app.'
    if (v.tipoAuto === 'alquilado' && !num(v.alquilerMonto)) err.alquilerMonto = '¿Cuánto pagás de alquiler?'
    setErrores(err)
    if (Object.keys(err).length) return
    guardarAjustes({ ...v, alquilerMonto: num(v.alquilerMonto), autoConfigurado: true })
  }

  return (
    <div className="app">
      <section className="pagina">
        <header className="cabecera">
          <img src="/icon.svg" alt="" width="56" height="56" />
          <h1>Contanos de tu auto</h1>
          <p className="tenue">Así la app descuenta lo que corresponde. Lo podés cambiar después en Ajustes.</p>
        </header>
        <form className="formulario" onSubmit={empezar} noValidate>
          <AutoCampos valores={v} onCambio={setV} errores={errores} />
          <button type="submit" className="btn-primario">Empezar</button>
        </form>
      </section>
    </div>
  )
}

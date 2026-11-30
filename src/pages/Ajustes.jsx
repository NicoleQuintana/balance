import { useState } from 'react'
import { estadoMantenimiento, fmtNum, hoyISO, num, plataformasDe } from '../lib/calc'
import { exportarExcel } from '../lib/exportar'
import { borrarCuenta, mensajeError } from '../lib/store'
import { firebaseActivo } from '../lib/firebase'
import { Campo } from '../components/ui'
import AutoCampos from '../components/AutoCampos'

const CAMPOS = ['metaSemanal', 'kmPorLitroManual', 'kmUltimoService', 'intervaloService', 'kmUltimoAceite', 'intervaloAceite', 'costoService', 'costoAceite']

export default function Ajustes({ ajustes, guardarAjustes, jornadas, cargas, gastos, ctx, kmAct, auth, avisar }) {
  const [f, setF] = useState(() =>
    Object.fromEntries(CAMPOS.map((k) => [k, num(ajustes[k]) ? String(ajustes[k]) : ''])))
  const [auto, setAuto] = useState(() => ({
    tipoAuto: ajustes.tipoAuto || 'propio',
    alquilerMonto: num(ajustes.alquilerMonto) ? String(ajustes.alquilerMonto) : '',
    alquilerPeriodo: ajustes.alquilerPeriodo || 'semana',
    alquilerDesde: ajustes.alquilerDesde || hoyISO(),
    combustible: ajustes.combustible || 'nafta',
    modoKm: ajustes.modoKm || 'cuentakm',
    plataformas: plataformasDe(ajustes),
  }))
  const [exportando, setExportando] = useState(false)
  const unidad = auto.combustible === 'gnc' ? 'm³' : 'l'
  const cambiar = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const mant = estadoMantenimiento(ajustes, kmAct)

  const [erroresAuto, setErroresAuto] = useState({})
  const [hora, setHora] = useState(() => {
    try { return localStorage.getItem('balance:horaRecordatorio') || '22:00' } catch { return '22:00' }
  })
  const [borrando, setBorrando] = useState(false)
  const [claveBorrar, setClaveBorrar] = useState('')
  const [errorBorrar, setErrorBorrar] = useState('')
  const [enCurso, setEnCurso] = useState(false)

  const agregarRecordatorio = () => {
    try { localStorage.setItem('balance:horaRecordatorio', hora) } catch { /* nada */ }
    window.location.href = `/api/recordatorio?hora=${encodeURIComponent(hora || '22:00')}`
  }

  const confirmarBorrado = async () => {
    setErrorBorrar('')
    if (firebaseActivo && !claveBorrar) return setErrorBorrar('Escribí tu contraseña para confirmar.')
    setEnCurso(true)
    try {
      await borrarCuenta(claveBorrar)
    } catch (err) {
      setErrorBorrar(mensajeError(err))
      setEnCurso(false)
    }
  }

  const guardar = (e) => {
    e.preventDefault()
    if (!auto.plataformas.length) {
      setErroresAuto({ plataformas: 'Elegí al menos una app.' })
      return
    }
    setErroresAuto({})
    guardarAjustes({
      ...Object.fromEntries(CAMPOS.map((k) => [k, num(f[k])])),
      ...auto,
      alquilerMonto: num(auto.alquilerMonto),
      autoConfigurado: true,
    })
    avisar('Ajustes guardados')
  }

  const hechoHoy = (clave) => {
    const k = `kmUltimo${clave}`
    setF((x) => ({ ...x, [k]: String(kmAct) }))
    guardarAjustes({ [k]: kmAct })
    avisar('Anotado')
  }

  const exportar = async () => {
    setExportando(true)
    try { await exportarExcel(jornadas, cargas, gastos, ctx) } finally { setExportando(false) }
  }

  return (
    <section className="pagina">
      <header className="cabecera"><h1>Ajustes</h1></header>

      <form className="formulario" onSubmit={guardar} noValidate>
        <fieldset>
          <legend>Tu auto</legend>
          <AutoCampos valores={auto} onCambio={setAuto} errores={erroresAuto} />
        </fieldset>

        <fieldset>
          <legend>Objetivo</legend>
          <Campo etiqueta="Meta de ganancia semanal" inputMode="decimal" prefijo="$"
            value={f.metaSemanal} onChange={cambiar('metaSemanal')} ayuda="Dejala vacía si no querés meta." />
        </fieldset>

        {auto.combustible !== 'ambos' && (
          <fieldset>
            <legend>Consumo</legend>
            <Campo etiqueta="Consumo estimado" inputMode="decimal" sufijo={`km/${unidad}`}
              value={f.kmPorLitroManual} onChange={cambiar('kmPorLitroManual')}
              ayuda={ctx.rend.fuente === 'real' && auto.combustible === ctx.info.tipo
                ? `Ya se usa el consumo real: ${fmtNum(ctx.rend.kmPorUnidad)} km/${unidad}.`
                : 'Se usa hasta que llenes el tanque dos veces. Lo podés sacar de la computadora de a bordo.'} />
          </fieldset>
        )}

        <fieldset>
          <legend>Mantenimiento</legend>
          {mant.map((m) => (
            <div key={m.clave} className="bloque-mant">
              <div className="dos-col">
                <Campo etiqueta={`Último ${m.nombre.toLowerCase()}`} inputMode="numeric" sufijo="km"
                  value={f[`kmUltimo${m.clave}`]} onChange={cambiar(`kmUltimo${m.clave}`)} />
                <Campo etiqueta="Cada" inputMode="numeric" sufijo="km"
                  value={f[`intervalo${m.clave}`]} onChange={cambiar(`intervalo${m.clave}`)} />
              </div>
              <Campo etiqueta="Costo estimado" inputMode="decimal" prefijo="$"
                value={f[`costo${m.clave}`]} onChange={cambiar(`costo${m.clave}`)}
                ayuda="Lo que te cobran en la concesionaria. Opcional." />
              <div className="fila-entre">
                <span className="tenue chico">
                  {m.configurado ? `Próximo a los ${fmtNum(m.proximo, 0)} km` : 'Sin configurar'}
                </span>
                {kmAct > 0 && (
                  <button type="button" className="btn-texto" onClick={() => hechoHoy(m.clave)}>
                    Lo hice hoy ({fmtNum(kmAct, 0)} km)
                  </button>
                )}
              </div>
            </div>
          ))}
          <p className="tenue chico">Revisá los intervalos en el manual del auto.</p>
        </fieldset>

        <button type="submit" className="btn-primario">Guardar ajustes</button>
      </form>

      <div className="tarjeta">
        <span className="tarjeta-titulo">Exportar</span>
        <p className="tenue chico">Tus jornadas, cargas de combustible y gastos del auto en una planilla de Excel.</p>
        <button className="btn-secundario" onClick={exportar} disabled={exportando || (!jornadas.length && !cargas.length && !gastos.length)}>
          {exportando ? 'Armando…' : 'Descargar Excel'}
        </button>
      </div>

      <div className="tarjeta">
        <span className="tarjeta-titulo">Recordatorio para cargar el día</span>
        <p className="tenue chico">
          Se agrega un aviso diario al calendario del celu. Para cambiar la hora o sacarlo, editalo desde la app Calendario.
        </p>
        <div className="agregar">
          <Campo etiqueta="Hora" type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
          <button type="button" className="btn-secundario" onClick={agregarRecordatorio}>Agregar al calendario</button>
        </div>
      </div>

      <div className="tarjeta">
        <span className="tarjeta-titulo">Cuenta</span>
        {firebaseActivo ? (
          <>
            <p className="tenue chico">Conectada como {auth.user?.email}. Tus datos se guardan en la nube.</p>
            <button className="btn-secundario" onClick={auth.salir}>Cerrar sesión</button>
          </>
        ) : (
          <p className="tenue chico">
            <b className="blanco">Modo local:</b> los datos quedan guardados solo en este navegador.
            Cuando configures Firebase, vas a entrar con tu mail y se guardan en la nube.
          </p>
        )}

        {!borrando ? (
          <button type="button" className="btn-texto rojo" onClick={() => setBorrando(true)}>
            Borrar mi cuenta y todos mis datos
          </button>
        ) : (
          <div className="zona-peligro">
            <p className="chico">
              <b>Esto no se puede deshacer.</b> Se borran todas tus jornadas, cargas, gastos y ajustes
              {firebaseActivo ? ', y tu cuenta.' : '.'}
            </p>
            {firebaseActivo && (
              <Campo etiqueta="Tu contraseña" type="password" autoComplete="current-password"
                value={claveBorrar} onChange={(e) => setClaveBorrar(e.target.value)} />
            )}
            {errorBorrar && <p className="rojo chico">{errorBorrar}</p>}
            <div className="botones">
              <button type="button" className="btn-secundario" onClick={() => { setBorrando(false); setClaveBorrar(''); setErrorBorrar('') }}>
                Cancelar
              </button>
              <button type="button" className="btn-peligro" onClick={confirmarBorrado} disabled={enCurso}>
                {enCurso ? 'Borrando…' : 'Borrar todo'}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

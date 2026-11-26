// Devuelve un evento de calendario (.ics) que se repite todos los días a la hora elegida,
// con una alarma para acordarse de cargar la jornada. Lo usa el botón de Ajustes.
export default function handler(req, res) {
  const url = new URL(req.url, `https://${req.headers.host}`)
  const hora = /^\d{2}:\d{2}$/.test(url.searchParams.get('hora') ?? '') ? url.searchParams.get('hora') : '22:00'
  const [hh, mm] = hora.split(':')
  const hoy = new Date()
  const fecha = `${hoy.getUTCFullYear()}${String(hoy.getUTCMonth() + 1).padStart(2, '0')}${String(hoy.getUTCDate()).padStart(2, '0')}`
  const sello = hoy.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const app = `https://${req.headers.host}/`

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kilometro Neto//Recordatorio//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:recordatorio-${hh}${mm}@kilometroneto`,
    `DTSTAMP:${sello}`,
    // Hora "flotante" (sin zona): el celu la toma como hora local.
    `DTSTART:${fecha}T${hh}${mm}00`,
    'DURATION:PT5M',
    'RRULE:FREQ=DAILY',
    'SUMMARY:Cargar el día en Km Neto',
    `DESCRIPTION:Anotá la jornada y el cuentakilómetros: ${app}`,
    `URL:${app}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Cargar el día en Km Neto',
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')

  res.setHeader('Content-Type', 'text/calendar; charset=utf-8')
  res.setHeader('Content-Disposition', 'inline; filename="recordatorio-km-neto.ics"')
  res.setHeader('Cache-Control', 'no-store')
  res.status(200).send(ics)
}

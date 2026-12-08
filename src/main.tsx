import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { TimerProvider } from './timer'
import { seed, setOnChange } from './lib/db'
import { scheduleSync, startSync } from './lib/sync'
import { startCalendar } from './lib/calendar'
import './styles.css'

registerSW({ immediate: true })
setOnChange(scheduleSync)
seed().then(() => { startSync(); startCalendar() })
navigator.storage?.persist?.() // chiede al browser di non cancellare i dati locali

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TimerProvider><App /></TimerProvider>
  </StrictMode>,
)

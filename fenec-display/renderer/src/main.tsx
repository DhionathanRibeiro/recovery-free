import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import './styles.css'
import { App } from './App'
import { Viewer } from './views/Viewer'
import { Host } from './views/Host'

// A mesma página serve as três janelas: principal (#), sessão (#view/<id>) e acesso (#host/<id>).
const [route, sid] = location.hash.replace(/^#/, '').split('/')

createRoot(document.getElementById('root')!).render(
  <StrictMode>{route === 'view' && sid ? <Viewer sid={sid} /> : route === 'host' && sid ? <Host sid={sid} /> : <App />}</StrictMode>,
)

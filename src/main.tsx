import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import 'lenis/dist/lenis.css'
import './styles/base.css'
import './styles/cover.css'
import './styles/chapters.css'
import './styles/dialogs.css'
import './styles/panel.css'
import { App } from './App'

const root = document.getElementById('root')!
const application = <StrictMode><App /></StrictMode>
if (root.hasChildNodes()) hydrateRoot(root, application)
else createRoot(root).render(application)

import { renderToString } from 'react-dom/server'
import { App } from './App'

// Vite embeds the full, readable portfolio into the production HTML at build time.
export const markup = renderToString(<App />)

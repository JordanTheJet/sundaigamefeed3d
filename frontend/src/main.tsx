import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles/global.css'
import * as BABYLON from '@babylonjs/core'
import { Howl, Howler } from 'howler'
import { Microgame3D } from './engine/Microgame3D'

// Expose runtime helpers so dynamically imported games can access them
// Guard to avoid redefining (helps in HMR)
if (!(window as any).BABYLON) {
  (window as any).BABYLON = BABYLON
}
if (!(window as any).Howl) {
  (window as any).Howl = Howl
}
if (!(window as any).Howler) {
  (window as any).Howler = Howler
}
if (!(window as any).__MICROGAME_RUNTIME__) {
  (window as any).__MICROGAME_RUNTIME__ = { Microgame3D }
}

// Simple sanity log to verify globals are present
console.log('Microgame runtime globals', {
  micro: (window as any).__MICROGAME_RUNTIME__,
  babylon: (window as any).BABYLON,
  howl: (window as any).Howl
})

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

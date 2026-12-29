import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Point at something on a page and copy what you want changed. Only under npm run dev: a build leaves it out.
const Agentation = import.meta.env.DEV ? lazy(() => import('agentation').then((module) => ({ default: module.Agentation }))) : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    {Agentation && (
      <Suspense>
        <Agentation />
      </Suspense>
    )}
  </StrictMode>,
)

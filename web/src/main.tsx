import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { App } from './app/App'
import { almacen } from './app/almacen'
import 'bootstrap/dist/css/bootstrap.min.css'
import 'bootstrap-icons/font/bootstrap-icons.min.css'
import './app/tema.css'

const raiz = document.getElementById('raiz')

if (!raiz) {
  throw new Error('Falta el elemento raíz de Feria Andina')
}

createRoot(raiz).render(
  <StrictMode>
    <Provider store={almacen}>
      <App />
    </Provider>
  </StrictMode>,
)

import {StrictMode} from 'react'
import {createRoot} from 'react-dom/client'
import {createHashRouter, RouterProvider} from 'react-router'

import {diezApi} from '@/shared/api'

import {AppProviders} from './providers'
import {routes} from './router'

import './styles/index.css'

const root = document.getElementById('root')
if (!root) throw new Error('Не найден корневой элемент приложения')

// Контекстные меню ДИЭС получают событие до отмены действия браузера.
document.addEventListener('contextmenu', (event) => event.preventDefault())

const router = createHashRouter(routes)

void diezApi.connect().catch(() => {
    console.error('Не удалось подключиться к API при запуске. Повторная попытка — при входе.')
})

createRoot(root).render(
    <StrictMode>
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>
    </StrictMode>,
)

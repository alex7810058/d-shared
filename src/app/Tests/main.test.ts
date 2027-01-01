import {expect, test, vi} from 'vitest'

import {diezApi} from '@/shared/api'

vi.mock('react-dom/client', () => ({createRoot: () => ({render: vi.fn<() => void>()})}))
vi.mock('../router', () => ({routes: [{path: '*'}]}))

test('запуск подключает API и подавляет стандартное контекстное меню', async () => {
    const root = document.createElement('div')
    root.id = 'root'
    const field = document.createElement('input')
    const fieldHandler = vi.fn<(event: Event) => void>((event) => {
        expect(event.defaultPrevented).toBe(false)
    })
    field.addEventListener('contextmenu', fieldHandler)
    root.append(field)
    document.body.append(root)
    const connect = vi.spyOn(diezApi, 'connect').mockResolvedValue(undefined)
    try {
        await import('../main')
        expect(connect).toHaveBeenCalledTimes(1)

        for (const target of [field, document.body]) {
            const event = new MouseEvent('contextmenu', {
                button: 2,
                bubbles: true,
                cancelable: true,
            })
            expect(target.dispatchEvent(event)).toBe(false)
        }
        expect(fieldHandler).toHaveBeenCalledTimes(1)
    } finally {
        connect.mockRestore()
        root.remove()
    }
})

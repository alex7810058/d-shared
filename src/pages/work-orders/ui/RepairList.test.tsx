import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, expect, test, vi} from 'vitest'

import {diezApi} from '@/shared/api'
import {TooltipProvider} from '@/shared/ui/tooltip'

import {RepairList} from './RepairList'

vi.mock('@/features/equipment-tree', () => ({
    useEquipmentSelection: () => ({records: []}),
}))

afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

function renderList(incomplete: boolean, items: unknown[] = []) {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) =>
            parse({placementId: 2, location: 'Цех', revision: 'v1', items, incomplete}),
        )
    render(
        <QueryClientProvider client={new QueryClient()}>
            <TooltipProvider>
                <RepairList placementId={2} name="Цех" />
            </TooltipProvider>
        </QueryClientProvider>,
    )
    return request
}

test('предупреждает о неполных данных, даже когда список пуст', async () => {
    renderList(true)
    expect(await screen.findByText(/Недостаточно данных для оценки всех агрегатов/)).toBeVisible()
    expect(screen.queryByRole('button', {name: /Экспорт/})).toBeNull()
    expect(screen.queryByText(/По последним диагнозам/)).toBeNull()
    expect(screen.queryByText(/Требуется ремонт \(0\)/)).toBeNull()
})

test('при полных данных отличает отсутствие показаний от нехватки данных', async () => {
    renderList(false)
    expect(await screen.findByText(/По последним диагнозам/)).toBeVisible()
    expect(screen.queryByText(/Недостаточно данных/)).toBeNull()
})

test('сохраняет показанные строки без нового запроса, включая агрегаты вне дерева и признак неполноты', async () => {
    const user = userEvent.setup()
    const files: Blob[] = []
    const names: string[] = []
    vi.stubGlobal(
        'URL',
        class extends URL {
            static createObjectURL(blob: Blob) {
                files.push(blob)
                return 'blob:repair'
            }
            static revokeObjectURL = vi.fn<(url: string) => void>()
        },
    )
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
    ) {
        names.push(this.download)
    })
    const row = {
        houseId: 1,
        house: 'Цех 2',
        date: '2026-12-29T10:00:00Z',
        reason: 'Превышение вибрации',
    }
    const request = renderList(true, [
        {...row, uid: 7, name: 'Якорь'},
        {...row, uid: 4, name: 'Агрегат'},
    ])
    expect(await screen.findByText(/Недостаточно данных/)).toBeVisible()
    expect(screen.getAllByText('Нет в дереве')).toHaveLength(2)
    const date = new Date(row.date).toLocaleString('ru-RU')
    expect(screen.getAllByText(date)).toHaveLength(2)
    for (const format of ['CSV', 'XML']) {
        await user.click(screen.getByRole('button', {name: 'Экспорт списка ремонта'}))
        await user.click(screen.getByRole('button', {name: 'Сохранить в ' + format}))
    }
    expect(request).toHaveBeenCalledTimes(1)
    expect(names).toEqual(['Список ремонта.csv', 'Список ремонта.xml'])
    const [csv = '', xml = ''] = await Promise.all(
        files.map(
            (file) =>
                new Promise<string>((resolve, reject) => {
                    const reader = new FileReader()
                    reader.onload = () =>
                        resolve(typeof reader.result === 'string' ? reader.result : '')
                    reader.onerror = () => reject(reader.error)
                    reader.readAsText(file)
                }),
        ),
    )
    expect(csv.split('\r\n').slice(1)).toEqual(
        ['Якорь', 'Агрегат']
            .map((name) => '"Цех 2";"' + name + '";"' + date + '";"Превышение вибрации";"Да"')
            .concat(''),
    )
    const doc = new DOMParser().parseFromString(xml, 'application/xml')
    expect(doc.documentElement.getAttribute('incomplete')).toBe('true')
    expect(Array.from(doc.querySelectorAll('house > unit'), (u) => u.getAttribute('name'))).toEqual(
        ['Якорь', 'Агрегат'],
    )
    expect(doc.querySelector('unit')?.getAttribute('diagnosisDate')).toBe(date)
})

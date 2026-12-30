import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {fireEvent, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi, queryKeys} from '@/shared/api'

import {EquipmentBranch} from './EquipmentBranch'

const time = '2026-11-24T14:52:39.000000Z'
const diagnosis = {
    uid: 1407,
    contractVersion: 1,
    available: true,
    imageIndex: 8,
    probabilityLevel: 3,
    strengthLevel: 3,
    diagnosisRunId: '10001',
    latestPersistedDiagnosisTimestamp: time,
    contributingDefects: [
        {
            name: 'Дисбаланс вала',
            probabilityPercent: 95,
            strength: 2.6571,
            isMaxProbability: true,
            isMaxStrength: false,
        },
        {
            name: 'Повышенная вибрация на опоре 1',
            probabilityPercent: 95,
            strength: 7.2708,
            isMaxProbability: true,
            isMaxStrength: true,
        },
    ],
}

afterEach(() => {
    vi.restoreAllMocks()
})

function renderUnit(data: unknown) {
    const user = userEvent.setup()
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) => parse(await data))
    const client = new QueryClient({defaultOptions: {queries: {gcTime: 0}}})
    const select = vi.fn<(id: string) => void>()
    render(
        <QueryClientProvider client={client}>
            <EquipmentBranch
                showDiagnosticLevels
                nodes={[
                    {
                        kind: 'unit',
                        id: 'unit:1407',
                        sourceId: '1407',
                        name: 'ДВ-8',
                        order: 0,
                        parentId: null,
                        children: [],
                    },
                ]}
                selectedId={null}
                expanded={new Set()}
                searching={false}
                onSelect={select}
                onToggle={vi.fn<(id: string) => void>()}
            />
        </QueryClientProvider>,
    )
    const row = screen.getByRole('button', {name: 'ДВ-8'})
    return {user, row, request, select, client}
}

async function showUnit(data: unknown) {
    const view = renderUnit(data)
    await waitFor(() => expect(view.row.querySelector('svg')).toBeInTheDocument())
    return view
}

test('после ухода с ещё загружаемой строки запоздалый ответ не открывает подсказку', async () => {
    let finish!: (value: typeof diagnosis) => void
    const pending = new Promise<typeof diagnosis>((resolve) => {
        finish = resolve
    })
    const {user, row} = renderUnit(pending)
    await user.hover(row)
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Загрузка состояния')
    await user.unhover(row)
    fireEvent.pointerMove(document.body, {clientX: 500, clientY: 500})
    finish(diagnosis)
    await waitFor(() => expect(row.querySelector('svg')).toBeInTheDocument())
    expect(screen.queryByRole('tooltip')).toBeNull()
})

test('при наведении на значок показывает время и всех участников максимумов из одного ответа', async () => {
    const {user, row, request, select} = await showUnit(diagnosis)
    expect(request.mock.calls[0]?.[0]).toEqual({
        iface: apiIfaces.diaes,
        method: apiMethods.getLegacyTreeState,
        data: {uid: 1407, latestDiagnosisOnly: true},
    })
    expect(row).not.toHaveAttribute('title')
    expect(row.querySelector('svg title')).toBeNull()
    await user.hover(row.querySelector('svg')!)
    const tooltip = await screen.findByRole('tooltip')
    expect(tooltip).toHaveTextContent(new Date(time).toLocaleString('ru-RU').replace(',', ''))
    expect(tooltip).toHaveTextContent('Вероятность: высокая; сила: сильная')
    expect(tooltip).toHaveTextContent(/Дисбаланс вала.*95 %.*2,657/)
    expect(tooltip).toHaveTextContent(/Повышенная вибрация на опоре 1.*95 %.*7,271/)
    expect(request).toHaveBeenCalledTimes(1)
    await user.click(row)
    expect(select).toHaveBeenCalledWith('unit:1407')
})

test('отмечает источники максимумов даже при совпадении округлённых чисел', async () => {
    const {user, row} = await showUnit({
        ...diagnosis,
        contributingDefects: [
            {
                name: 'А',
                probabilityPercent: 95,
                strength: 7.2706,
                isMaxProbability: true,
                isMaxStrength: false,
            },
            {
                name: 'Б',
                probabilityPercent: 94.9998,
                strength: 7.2708,
                isMaxProbability: false,
                isMaxStrength: true,
            },
        ],
    })
    await user.hover(row)
    await screen.findByRole('tooltip')
    const items = screen.getAllByRole('listitem').filter((item) => item.closest('[role="tooltip"]'))
    expect(items[0]).toHaveTextContent('Вероятность 95 % (макс.) · Сила 7,271')
    expect(items[1]).toHaveTextContent('Вероятность 95 % · Сила 7,271 (макс.)')
})

test('без предупреждения и при отсутствии имён остаются оба уровня', async () => {
    const {user, row} = await showUnit({
        ...diagnosis,
        imageIndex: 1,
        probabilityLevel: 1,
        contributingDefects: [],
    })
    await user.hover(row)
    const tooltip = await screen.findByRole('tooltip')
    expect(tooltip).toHaveTextContent('Нет предупреждения')
    expect(tooltip).toHaveTextContent('Вероятность: низкая; сила: сильная')
})

test('длинный список прокручивается с клавиатуры без потери фокуса строки', async () => {
    const {user, row} = await showUnit(diagnosis)
    await user.tab()
    const list = (await screen.findByRole('tooltip')).querySelector('ul')!
    Object.defineProperties(list, {clientHeight: {value: 200}, scrollHeight: {value: 600}})
    await user.keyboard('{PageDown}')
    expect(list.scrollTop).toBe(200)
    await user.keyboard('{PageUp}')
    expect(list.scrollTop).toBe(0)
    expect(row).toHaveFocus()
})

test('в фокусе строки обновляет подсказку вместе со значком и не оставляет прежние имена', async () => {
    const {user, row, client} = await showUnit(diagnosis)
    await user.tab()
    expect(row).toHaveFocus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Дисбаланс вала')
    expect(row).toHaveAccessibleDescription(/Дисбаланс вала/)
    client.setQueryData(queryKeys.equipment.legacyTreeState(1407), {
        ...diagnosis,
        diagnosisRunId: '10002',
        probabilityLevel: 0,
        strengthLevel: 0,
        imageIndex: 1,
        contributingDefects: [],
    })
    await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent('Нет предупреждения'))
    expect(screen.getByRole('tooltip')).not.toHaveTextContent('Дисбаланс вала')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('tooltip')).toBeNull()
})

test.each([
    {contributingDefects: []},
    {contributingDefects: [{name: 'Чужая строка', probabilityPercent: 110, strength: 5}]},
])('при недостоверной детализации оставляет дату и уровни', async ({contributingDefects}) => {
    const {row, user} = await showUnit({...diagnosis, contributingDefects})
    await user.hover(row)
    const tooltip = await screen.findByRole('tooltip')
    expect(tooltip).toHaveTextContent('Последний диагноз')
    expect(tooltip).toHaveTextContent('Вероятность: высокая; сила: сильная')
    expect(tooltip).not.toHaveTextContent('Чужая строка')
})

test.each([{uid: 7}, {diagnosisRunId: null}, {latestPersistedDiagnosisTimestamp: 'ошибка'}])(
    'не использует неподтверждённое состояние %o',
    async (invalid) => {
        const {row, user} = await showUnit({...diagnosis, ...invalid})
        await user.hover(row)
        const tooltip = await screen.findByRole('tooltip')
        expect(tooltip).toHaveTextContent('Нет данных о состоянии агрегата')
        expect(tooltip).not.toHaveTextContent('Дисбаланс вала')
    },
)

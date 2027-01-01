import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test, vi} from 'vitest'

import type {useStd510InteractiveReception} from '../hooks/useStd510InteractiveReception'
import {Std510InteractiveDialog} from '../ui/Std510InteractiveDialog'

vi.mock('@/features/equipment-tree/api/equipment-repository', () => ({
    equipmentRepository: {
        getUnits: async () => [
            {
                id: 'unit:12',
                sourceId: '12',
                name: 'Насос',
                unitId: 'NASOS',
                kind: 'unit',
                parentId: null,
                order: 0,
            },
            {
                id: 'unit:13',
                sourceId: '13',
                name: 'Вентилятор',
                unitId: 'VENT',
                kind: 'unit',
                parentId: null,
                order: 1,
            },
        ],
    },
}))

type Reception = ReturnType<typeof useStd510InteractiveReception>

function setup(
    replacement: NonNullable<NonNullable<Reception['session']>['report']>['replacement'] = null,
) {
    const edit = vi.fn<Reception['edit']>()
    const skip = vi.fn<Reception['skip']>()
    const skipName = vi.fn<Reception['skipName']>()
    const replace = vi.fn<Reception['replace']>()
    const keep = vi.fn<Reception['keep']>()
    const close = vi.fn<Reception['close']>()
    const record = {
        sourceKey: 'one',
        source: {unitId: null, pointNo: 0, directionCode: 1},
        proposedTarget: null,
        status: 'DECISION_REQUIRED' as const,
        reason: 'MISSING_AGGREGATE',
        targetIssue: null,
        conflict: null,
        deviceCivilTime: '2026-12-02',
        sourceRouteNumber: -1,
        sourcePointIndex: 0,
        sourceReadMode: 'direct',
        functionTypeCode: 2,
        measurementModeCode: 1,
        unitsCode: 1,
    }
    const reception: Reception = {
        busy: false,
        includeSignal: true,
        setIncludeSignal: () => {},
        autoUnpack: true,
        setAutoUnpack: () => {},
        interactive: true,
        setInteractive: () => {},
        saveFile: false,
        setSaveFile: () => {},
        exportFolder: {
            available: false,
            picking: false,
            name: undefined,
            pick: async () => {},
            save: async () => {},
        },
        stepByStep: false,
        setStepByStep: () => {},
        canView: true,
        canUnpack: true,
        open: () => {},
        loadFile: () => {},
        capture: () => {},
        start: () => {},
        unpack: () => {},
        showRecords: () => {},
        edit,
        skip,
        skipName,
        replace,
        keep,
        close,
        session: {
            hubUid: 'hub',
            inventory: {routes: [], unroutedPointCount: 2, unroutedIdentitySha256: 'a'.repeat(64)},
            snapshotSha256: 'b'.repeat(64),
            screen: 'unpack',
            report: {
                deviceType: 'STD510',
                hubUid: 'hub',
                snapshotSha256: 'b'.repeat(64),
                previewSha256: 'c'.repeat(64),
                status: replacement ? 'AWAITING_REPLACEMENT' : 'AWAITING_RECORD',
                sourceReadStatus: 'CAPTURE_COMPLETE',
                unassignedFrameCount: 0,
                measurementCount: 2,
                unresolvedCount: 2,
                skippedCount: 0,
                recordScope: 'all',
                totalRecords: 2,
                offset: 0,
                limit: 100,
                nextOffset: null,
                databaseWrite: false,
                excludedFrames: [],
                records: [record, {...record, sourceKey: 'two'}],
                revision: 1,
                currentRecord: record,
                currentRecordIndex: 0,
                date: '2026-12-02',
                replacement,
                savedCount: 0,
            },
        },
    }
    const client = new QueryClient({defaultOptions: {queries: {retry: false}}})
    render(
        <QueryClientProvider client={client}>
            <Std510InteractiveDialog reception={reception} />
        </QueryClientProvider>,
    )
    return {edit, skip, skipName, replace, keep, close, dialog: within(screen.getByRole('dialog'))}
}

test('редактор принимает адрес по OK и возвращается без правки по «Без исправлений»', async () => {
    const {edit, skip, dialog} = setup()
    expect(dialog.queryByRole('table')).not.toBeInTheDocument()
    expect(dialog.getByRole('button', {name: 'Распаковать'})).toBeDisabled()
    await userEvent.click(dialog.getByRole('button', {name: 'Редактор'}))
    await userEvent.click(dialog.getByRole('button', {name: 'Без исправлений'}))
    expect(dialog.getByText('Запись: 1')).toBeVisible()
    expect(skip).not.toHaveBeenCalled()
    expect(edit).not.toHaveBeenCalled()
    await userEvent.click(dialog.getByRole('button', {name: 'Редактор'}))
    await userEvent.click(await screen.findByRole('button', {name: 'Агрегат'}))
    const search = await screen.findByRole('combobox', {name: 'Поиск агрегата'})
    await userEvent.type(search, 'vent')
    expect(await screen.findByRole('option', {name: /Вентилятор/})).toBeVisible()
    expect(screen.queryByRole('option', {name: /Насос/})).not.toBeInTheDocument()
    await userEvent.clear(search)
    await userEvent.type(search, 'насос')
    await userEvent.click(await screen.findByRole('option', {name: /Насос/}))
    await userEvent.type(screen.getByRole('spinbutton', {name: 'Опора'}), '2')
    await userEvent.click(screen.getByRole('combobox', {name: 'Направление измерения'}))
    await userEvent.click(screen.getByRole('option', {name: 'Осевое'}))
    await userEvent.click(screen.getByRole('button', {name: 'OK'}))
    expect(edit).toHaveBeenCalledWith({uid: 12, pointNo: 2, directionCode: 4})
})

test('редактор не отправляет адрес без агрегата или номера опоры', async () => {
    const {edit, dialog} = setup()
    await userEvent.click(dialog.getByRole('button', {name: 'Редактор'}))
    const point = dialog.getByRole('spinbutton', {name: 'Опора'})
    await userEvent.type(point, '2')
    await userEvent.click(dialog.getByRole('button', {name: 'OK'}))
    expect(edit).not.toHaveBeenCalled()

    await userEvent.click(await screen.findByRole('button', {name: 'Агрегат'}))
    await userEvent.click(await screen.findByRole('option', {name: /Насос/}))
    await userEvent.clear(point)
    await userEvent.click(dialog.getByRole('button', {name: 'OK'}))
    expect(edit).not.toHaveBeenCalled()
})

test('Enter при повторном открытии сохраняет выбранный агрегат', async () => {
    const {edit, dialog} = setup()
    await userEvent.click(dialog.getByRole('button', {name: 'Редактор'}))
    const aggregate = await screen.findByRole('button', {name: 'Агрегат'})
    await userEvent.click(aggregate)
    await userEvent.click(await screen.findByRole('option', {name: /Вентилятор/}))
    await userEvent.click(aggregate)
    const search = await screen.findByRole('combobox', {name: 'Поиск агрегата'})
    expect(search).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await userEvent.type(dialog.getByRole('spinbutton', {name: 'Опора'}), '2')
    await userEvent.click(dialog.getByRole('button', {name: 'OK'}))
    expect(edit).toHaveBeenCalledWith({uid: 13, pointNo: 2, directionCode: 1})
})

test('пропуск «Запись» и «Имя» отправляет разные действия', async () => {
    const {dialog, skip, skipName} = setup()
    await userEvent.click(dialog.getByRole('button', {name: 'Запись'}))
    expect(skip).toHaveBeenCalledOnce()
    expect(skipName).not.toHaveBeenCalled()
    await userEvent.click(dialog.getByRole('button', {name: 'Имя'}))
    expect(skipName).toHaveBeenCalledOnce()
})

test.each([
    ['Да', 'replace'],
    ['Нет', 'keep'],
    ['Отмена', 'close'],
] as const)(
    'при совпадении с архивом «%s» передаёт соответствующее решение',
    async (label, action) => {
        const result = setup({
            kind: 'aggregate',
            unitId: 'NASOS',
            date: '2026-12-02T10:00:00',
            measurementCount: 1,
            canReplace: true,
        })
        expect(result.dialog.getByText(/обнаружены спектры за 02.12.2026 10:00:00/)).toBeVisible()
        expect(result.replace).not.toHaveBeenCalled()
        await userEvent.click(result.dialog.getByRole('button', {name: label}))
        expect(result[action]).toHaveBeenCalledOnce()
    },
)

test('лимит обновления архива оставляет доступными «Нет» и «Отмена»', () => {
    const {dialog} = setup({
        kind: 'aggregate',
        unitId: 'NASOS',
        date: '2026-12-02T10:00:00',
        measurementCount: 501,
        canReplace: false,
    })
    expect(dialog.getByRole('button', {name: 'Да'})).toBeDisabled()
    expect(dialog.getByRole('button', {name: 'Нет'})).toBeEnabled()
    expect(dialog.getByRole('button', {name: 'Отмена'})).toBeEnabled()
})

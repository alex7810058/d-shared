import {act, renderHook, waitFor} from '@testing-library/react'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {apiMethods, diezApi, queryClient} from '@/shared/api'

import {useExchangeSelection} from '../hooks/useExchangeSelection'
import {useGroupEtalonUpdate} from '../hooks/useGroupEtalonUpdate'
import {useUpdateRecipients} from '../hooks/useUpdateRecipients'
import {readExchangeProfile, saveExchangeProfile} from '../utils/exchange-profile'
import {standardFixture, summary} from './fixtures/standard-transport'

const wrapper = AppProviders
const input = {id: 6, templateName: 'Моя связь', canApply: true, refreshProperties: async () => {}}
afterEach(() => {
    queryClient.clear()
    localStorage.removeItem('diez.exchange.73')
    vi.restoreAllMocks()
})

test('находит эталон только по полю связи, при временном выборе не меняет источник', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        expect(args.method).toBe(apiMethods.listEtalons)
        return parse({
            contractVersion: 1,
            databaseWritePerformed: false,
            items: [
                {...summary, name: 'Моя связь', templateName: 'Другой'},
                {...summary, etalonId: 8, name: 'Образец', templateName: 'Моя связь'},
            ],
        })
    })
    const {result} = renderHook(() => useExchangeSelection(input), {wrapper})
    await waitFor(() => expect(result.current.etalonId).toBe(8))
    expect(result.current.selection.expectedTemplateName).toBe('Моя связь')
    expect(result.current.mask).toBe(1)
    act(() => result.current.form.setValue('etalonId', '5'))
    expect(result.current.etalonId).toBe(5)
    expect(result.current.selection.expectedTemplateName).toBeUndefined()
    expect(input.templateName).toBe('Моя связь')
})

test('новый эталон создаётся только при согласии и перечитывается после записи', async () => {
    const source = {
        sourceId: 6,
        name: 'Насос',
        snapshotSha256: 'D'.repeat(64),
        graphSha256: null,
        configuration: {...standardFixture.configuration, possible_defects: []},
        pictures: standardFixture.images,
    }
    const card = {
        ...summary,
        contractVersion: 1,
        sourceUnitId: 6,
        revision: 1,
        snapshot: {
            ...standardFixture,
            properties: {...standardFixture.properties, templateName: input.templateName},
        },
    }
    let sent: unknown
    const seen: string[] = []
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        seen.push(args.method)
        switch (args.method) {
            case apiMethods.listEtalons:
                return parse({contractVersion: 1, databaseWritePerformed: false, items: []})
            case apiMethods.getAggregateCopySource:
                return parse(source)
            case apiMethods.createEtalonFromUnit:
                sent = args.data
                return parse({...card, databaseWritePerformed: true})
            case apiMethods.getEtalon:
                return parse({...card, databaseWritePerformed: false})
            default:
                throw Error(args.method)
        }
    })
    const {result} = renderHook(() => useExchangeSelection(input), {wrapper})
    await waitFor(() => expect(result.current.absent).toBe(true))
    act(() => result.current.form.setValue('direction', 'unit-to-etalon'))
    act(() => result.current.missing.setConfirm(true))
    act(() => result.current.missing.setConfirm(false))
    await act(async () => result.current.missing.create())
    expect(seen).toEqual([apiMethods.listEtalons])
    act(() => result.current.missing.setConfirm(true))
    await act(async () =>
        Promise.all([result.current.missing.create(), result.current.missing.create()]).then(
            () => {},
        ),
    )
    expect(result.current.missing.result).toContain('создан и перечитан')
    expect(seen.filter((method) => method === apiMethods.createEtalonFromUnit)).toHaveLength(1)
    expect(sent).toMatchObject({
        sourceUnitId: 6,
        missingTemplateName: input.templateName,
        snapshotSha256: source.snapshotSha256,
    })
    expect(seen).toContain(apiMethods.getEtalon)
})

test('для одной машины показывает агрегаты помещения независимо от текста связи', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.readIntegratedEtalonPlacementsR15I)
            return parse({
                levels: [
                    {id: 10, name: 'Завод'},
                    {id: 20, name: 'Цех'},
                ],
                placements: [
                    {id: 11, parent_id: null, level: 10, name: 'Завод 1'},
                    {id: 12, parent_id: 11, level: 20, name: 'Цех 2'},
                ],
            })
        if (args.method === apiMethods.getList)
            return parse([
                {id: 1, unitid: 'A', name: 'Насос', placement_id: 12, templateName: 'Другой'},
                {id: 2, unitid: 'B', name: 'Насос', placement_id: 13},
                {id: 3, unitid: 'C', name: 'Насос', placement_id: 12, deleted_at: '2026-01-01'},
            ])
        throw Error(args.method)
    })
    const {result} = renderHook(
        () => {
            const exchange = useGroupEtalonUpdate(summary, 1)
            return useUpdateRecipients(exchange.placements, exchange.clearSelection)
        },
        {wrapper},
    )
    await waitFor(() => expect(result.current.levels).toHaveLength(2))
    act(() => {
        result.current.select('enterpriseLevel', '10')
        result.current.select('roomLevel', '20')
        result.current.select('enterprise', '11')
        result.current.select('room', '12')
    })
    await waitFor(() => expect(result.current.candidates.map((item) => item.id)).toEqual([1]))
    act(() => result.current.select('unit', '1'))
    expect(result.current.target?.unitid).toBe('A')
    act(() => result.current.select('scope', 'room'))
    expect(result.current.target).toBeUndefined()
    expect(result.current.group).toEqual({
        scope: 'room',
        scopePlacementId: 12,
        placementLevelBinding: {enterpriseLevelId: 10, roomLevelId: 20},
    })
    act(() => result.current.select('scope', 'all-enterprises'))
    expect(result.current.group).not.toHaveProperty('scopePlacementId')
})

test('восстанавливает выбор по пользователю и отбрасывает испорченные настройки', () => {
    saveExchangeProfile(73, {mask: 15, direction: 'unit-to-etalon', room: '177'})
    expect(readExchangeProfile(73)).toMatchObject({
        mask: 15,
        direction: 'unit-to-etalon',
        room: '177',
    })
    localStorage.setItem('diez.exchange.73', '{"mask":16}')
    expect(readExchangeProfile(73)).toEqual({mask: 1, direction: 'etalon-to-unit'})
})

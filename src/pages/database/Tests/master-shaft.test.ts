import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {firstDraftMaster, MasterShaftSaveError, syncMasterShaft} from '../api/master-shaft'

const marker = {id: '__fp__'}
const a = {id: 'a', block: 'motor', number: '7'}
const b = {id: 'b', block: 'pump', number: '2'}
const c = {id: 'c', block: 'pump', number: '3'}

afterEach(() => {
    vi.restoreAllMocks()
})

function properties(saved: number | null, shafts: (typeof a)[], reject = false) {
    let masterShaftNo = saved
    const spy = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.updateProperties) {
            if (reject) throw Error('Нет ответа')
            masterShaftNo = (args.data as {properties: {masterShaftNo: number | null}}).properties
                .masterShaftNo
        }
        return parse({
            contractVersion: 3,
            id: 12,
            properties: {masterShaftNo},
            availableMasterShafts: shafts.map(({id, number}) => ({id, number: Number(number)})),
        })
    })
    return () =>
        spy.mock.calls
            .map(([args]) => args)
            .filter((args) => args.method === apiMethods.updateProperties)
}

test('задающим становится первый созданный вал всего агрегата даже при нумерации с 7', async () => {
    const writes = properties(null, [a, b])
    expect(firstDraftMaster([marker], [marker, a, b])).toBe(7)
    expect(firstDraftMaster([marker], [marker])).toBeUndefined()
    await syncMasterShaft(12, [marker], [marker, a, b])
    expect(writes()).toEqual([
        {
            iface: apiIfaces.unit,
            method: apiMethods.updateProperties,
            data: {id: 12, properties: {masterShaftNo: 7}},
        },
    ])
})

test('перестановка, добавление в другом блоке и удаление соседнего вала сохраняют ручной выбор', async () => {
    const writes = properties(2, [b, c])
    await syncMasterShaft(12, [a, b], [b, a, c])
    await syncMasterShaft(12, [b, a, c], [b, c])
    expect(writes()).toEqual([])
})

test('после удаления задающего вала выбирается первый оставшийся', async () => {
    const writes = properties(2, [a, c])
    await syncMasterShaft(12, [a, b, c], [marker, a, c])
    expect(writes()[0]?.data).toEqual({id: 12, properties: {masterShaftNo: 7}})
})

test('после удаления последнего вала выбор снят', async () => {
    const clear = properties(7, [])
    await syncMasterShaft(12, [a, marker], [marker])
    expect(clear()[0]?.data).toEqual({id: 12, properties: {masterShaftNo: null}})
})

test('при повторе сохранения сохраняет уже выбранный оператором вал', async () => {
    const writes = properties(2, [a, b])
    await syncMasterShaft(12, [], [a, b])
    expect(writes()).toEqual([])
})

test('повтор после обмена номерами не переключает уже записанный вал обратно', async () => {
    const changed = [
        {...a, number: '2'},
        {...b, number: '7'},
    ]
    const writes = properties(2, changed)
    await syncMasterShaft(12, [a, b], changed, changed)
    expect(writes()).toEqual([])
})

test('сбой записи свойства после записи состава требует перечитывания', async () => {
    properties(null, [a], true)
    await expect(syncMasterShaft(12, [], [a])).rejects.toBeInstanceOf(MasterShaftSaveError)
})

test('если номер выбранного вала изменился, сохраняет выбор по его ID', async () => {
    const changed = {...b, number: '8'}
    const writes = properties(2, [a, changed])
    await syncMasterShaft(12, [a, b], [a, changed])
    expect(writes()[0]?.data).toEqual({id: 12, properties: {masterShaftNo: 8}})
})

test('не подтверждает запись, когда после перечитывания номер принадлежит другому валу', async () => {
    const response = (id: string, masterShaftNo: number | null) => ({
        contractVersion: 3,
        id: 12,
        properties: {masterShaftNo},
        availableMasterShafts: [{id, number: 7}],
    })
    vi.spyOn(diezApi, 'request')
        .mockImplementationOnce(async (_, parse) => parse(response('a', null)))
        .mockImplementationOnce(async (_, parse) => parse(response('a', 7)))
        .mockImplementationOnce(async (_, parse) => parse(response('other', 7)))
    await expect(syncMasterShaft(12, [], [a])).rejects.toBeInstanceOf(MasterShaftSaveError)
})

test('не принимает неоднозначный номер за подтверждённый выбор', async () => {
    const duplicate = {...b, number: '7'}
    const writes = properties(7, [a, duplicate])
    await expect(syncMasterShaft(12, [], [a, duplicate])).rejects.toBeInstanceOf(
        MasterShaftSaveError,
    )
    expect(writes()).toEqual([])
})

test('не меняет задающий вал после смены сессии во время чтения свойств', async () => {
    const writes = properties(null, [a])
    let active = true
    const pending = syncMasterShaft(12, [], [a], [], () => active)
    active = false
    await expect(pending).rejects.toBeInstanceOf(MasterShaftSaveError)
    expect(writes()).toHaveLength(0)
})

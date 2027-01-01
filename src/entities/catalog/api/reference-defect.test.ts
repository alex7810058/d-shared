import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {referenceDefectError, referenceDefectRepository as repository} from '../index'

afterEach(() => {
    vi.restoreAllMocks()
})

const paths = {'167': 'Опора', '156': 'Подшипник/Подшипник качения'}
const referenceDefects = {
    serverWriteEnabled: true,
    createSupported: true,
    deleteSupported: true,
    ruleCreateSupported: true,
    ruleDeleteSupported: true,
    targetNumberBase: 0,
    createTargetCategoryPaths: paths,
}
const sha = 'A'.repeat(64)
const confirmation = {
    contractVersion: 1,
    previousSemanticSha256: sha,
    deviceWritePerformed: false,
    catalogItemId: 460,
    sourceId: 92,
}
const written = {
    ...confirmation,
    semanticSha256: 'B'.repeat(64),
    changed: true,
    databaseWritePerformed: true,
}
const result = {...written, refreshPublished: false}
const target = {name: 'Дефект/2', targetClassId: 156, targetNumber: 2, alternative: true}
const create = {...target, expectedSemanticSha256: sha, categoryId: 21}
const remove = {catalogItemId: 460, sourceId: 92, expectedSemanticSha256: sha}

function respond(data: unknown) {
    return vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) => parse(data))
}

test('определяет создание и удаление независимо по методу и возможности записи правила', async () => {
    const methods = {[apiMethods.createReferenceDefect]: true}
    const request = respond({methods, referenceDefects})
    expect(await repository.capabilities()).toEqual({
        updateMethod: false,
        editMethod: false,
        canCreate: true,
        canDelete: false,
        createTargetCategoryPaths: paths,
    })
    expect(request.mock.calls[0]?.[0]).toEqual({
        iface: apiIfaces.diaes,
        method: apiMethods.getCapabilities,
    })
    respond({
        methods: {...methods, [apiMethods.deleteReferenceDefect]: true},
        referenceDefects: {...referenceDefects, ruleCreateSupported: false},
    })
    expect(await repository.capabilities()).toMatchObject({canCreate: false, canDelete: true})
    respond({methods, referenceDefects: {...referenceDefects, targetNumberBase: 1}})
    expect(await repository.capabilities()).toMatchObject({canCreate: false})
    respond({methods})
    expect(await repository.capabilities()).toMatchObject({canCreate: false, canDelete: false})
})

test('принимает версию пустого графа и отклоняет неподтверждённую версию', async () => {
    const graph = {contractVersion: 1, semanticSha256: sha, states: [], shaParityVerified: true}
    const request = respond(graph)
    expect(await repository.graphSha()).toBe(sha)
    expect(request.mock.calls[0]?.[0].method).toBe(apiMethods.getReferenceDefects)
    respond({...graph, shaParityVerified: false})
    await expect(repository.graphSha()).rejects.toThrow(/проверить версию/)
    respond({...graph, semanticSha256: 'abc'})
    await expect(repository.graphSha()).rejects.toThrow(/проверить версию/)
})

test('отправляет цель с нуля и принимает запись при неудаче уведомления', async () => {
    const request = respond({...result, created: true, updatedState: {...target, sourceId: 92}})
    expect(await repository.create(create)).toMatchObject({
        catalogItemId: 460,
        sourceId: 92,
        refreshFailed: true,
        semanticSha256: result.semanticSha256,
    })
    expect(request).toHaveBeenCalledTimes(1)
    expect(request.mock.calls[0]?.[0]).toEqual({
        iface: apiIfaces.diaes,
        method: apiMethods.createReferenceDefect,
        data: create,
    })
})

test('не принимает подтверждение создания с другой целью', async () => {
    respond({...result, created: true, updatedState: {...target, sourceId: 92, targetNumber: 3}})
    await expect(repository.create(create)).rejects.toThrow(/не подтвердил изменение/)
})

test('удаляет по паре идентификаторов и версии графа, проверяет ответ', async () => {
    const request = respond({...result, deleted: true, refreshPublished: true})
    expect(await repository.remove(remove)).toMatchObject({refreshFailed: false})
    expect(request.mock.calls[0]?.[0]).toEqual({
        iface: apiIfaces.diaes,
        method: apiMethods.deleteReferenceDefect,
        data: remove,
    })
    for (const mismatch of [
        {sourceId: 93},
        {catalogItemId: 461},
        {deleted: false},
        {previousSemanticSha256: result.semanticSha256},
        {databaseWritePerformed: false},
    ]) {
        respond({...result, deleted: true, ...mismatch})
        await expect(repository.remove(remove)).rejects.toThrow(/не подтвердил изменение/)
    }
})

test('переводит ошибки с идентификатором параметра и конфликт версии без служебных данных', () => {
    const message = referenceDefectError(new Error('DIAG_DEFECT_PARAMETER_UNRESOLVED: 127'))
    expect(message).toContain('диагностический параметр с кодом 127')
    expect(message).not.toContain('DIAG_DEFECT')
    const conflict = referenceDefectError(new Error('DIAG_DEFECT_GRAPH_CONFLICT'))
    expect(conflict).toMatch(/измен/i)
    expect(referenceDefectError(new Error('DIAG_DEFECT_GRAPH_CONFLICT: expected=' + sha))).toBe(
        conflict,
    )
})

const edit = {...remove, name: target.name, targetClassId: 156, targetNumber: 2, categoryId: 21}
const updatedState = {...target, sourceId: 92}
const unchanged = {
    ...confirmation,
    updatedState,
    changed: false,
    databaseWritePerformed: false,
    semanticSha256: sha,
}

test('принимает ответ без refreshPublished, когда правка не изменила состояние', async () => {
    respond(unchanged)
    expect(await repository.edit(edit)).toEqual({
        changed: false,
        refreshFailed: false,
        semanticSha256: sha,
    })
})

test('при изменении требует новую версию, подтверждение записи и результат уведомления', async () => {
    respond({...result, updatedState})
    expect(await repository.edit(edit)).toMatchObject({changed: true, refreshFailed: true})
    respond({...written, updatedState})
    await expect(repository.edit(edit)).rejects.toThrow(/подтвердил/)
    for (const mismatch of [{semanticSha256: sha}, {databaseWritePerformed: false}]) {
        respond({...result, updatedState, ...mismatch})
        await expect(repository.edit(edit)).rejects.toThrow(/подтвердил/)
    }
})

test('отклоняет противоречивое подтверждение отсутствия изменений', async () => {
    for (const mismatch of [
        {refreshPublished: false},
        {refreshPublished: true},
        {refreshPublished: null},
        {databaseWritePerformed: true},
        {semanticSha256: result.semanticSha256},
    ]) {
        respond({...unchanged, ...mismatch})
        await expect(repository.edit(edit)).rejects.toThrow(/подтвердил/)
    }
})

test('для обоих исходов правки проверяет идентификаторы, версию и свойства состояния', async () => {
    for (const reply of [unchanged, {...result, updatedState}]) {
        for (const mismatch of [
            {contractVersion: 2},
            {catalogItemId: 461},
            {sourceId: 93},
            {previousSemanticSha256: result.semanticSha256},
            {deviceWritePerformed: true},
            {updatedState: {...updatedState, sourceId: 93}},
            {updatedState: {...updatedState, name: 'Другое имя'}},
            {updatedState: {...updatedState, targetClassId: 167}},
            {updatedState: {...updatedState, targetNumber: 3}},
        ]) {
            respond({...reply, ...mismatch})
            await expect(repository.edit(edit)).rejects.toThrow(/подтвердил/)
        }
    }
})

test('объясняет отказ при конфликте с сохранённой конфигурацией агрегата', () => {
    expect(referenceDefectError(new Error('DIAG_DEFECT_ASSIGNMENT_CONFLICT: DAT1 uid=42'))).toMatch(
        /конфигураци.*42/,
    )
    expect(referenceDefectError(new Error('DIAG_DEFECT_ASSIGNMENT_CONFLICT: uid=12'))).toMatch(
        /назначени.*12/,
    )
})

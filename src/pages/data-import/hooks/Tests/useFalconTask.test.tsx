import {act, renderHook} from '@testing-library/react'
import {expect, test} from 'vitest'

import type {DataImportPageModel} from '../useDataImport'
import {useRouteTask} from '../useRouteTask'

test('сохраняет порядок обычного маршрута и контуров разных агрегатов без фиктивного маршрута', () => {
    const model = {
        uid: 1,
        selectedName: 'Насос',
        route: {id: 42, name: 'Основной', functionCount: 1},
        routeTypes: [],
        routesLoading: false,
        routesError: false,
        routes: [],
    } as unknown as DataImportPageModel
    const {result, rerender} = renderHook(({value}) => useRouteTask(value), {
        initialProps: {value: model},
    })
    act(() => result.current.add())
    act(() => result.current.addContour(31, 2))
    rerender({value: {...model, uid: 2, selectedName: 'Вентилятор', route: null}})
    act(() => result.current.addContour(32, 1))
    const entries = result.current.getSnapshot().entries
    expect(entries).toHaveLength(3)
    expect(entries.map((entry) => entry.uid)).toEqual([1, 1, 2])
    expect(entries[0]).toMatchObject({measureRouteId: 42})
    expect(entries[1]).toMatchObject({kind: 'contour', mode: 31, pointNo: 2})
    expect(entries[2]).toMatchObject({kind: 'contour', mode: 32, pointNo: 1})
    expect(entries[1]).not.toHaveProperty('measureRouteId')
})

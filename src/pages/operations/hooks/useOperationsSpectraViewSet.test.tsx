import {act, renderHook} from '@testing-library/react'
import {useState} from 'react'
import {describe, expect, test} from 'vitest'

import {makeEntry, makeOperationsPeriod} from '../Tests/fixtures'
import {useOperationsSpectraViewSet} from './useOperationsSpectraViewSet'

describe('useOperationsSpectraViewSet', () => {
    test('ограничивает entries текущим uid и добавляет совместимые записи', () => {
        const first = makeEntry({key: 'first', uid: 1407})
        const second = makeEntry({key: 'second', uid: 1407, recordId: 996})
        const otherAggregate = makeEntry({key: 'other', uid: 999})
        const {result} = renderHook(() => {
            const [all, setAll] = useState([first, otherAggregate])
            const view = useOperationsSpectraViewSet(1407, all, setAll, [second])
            return {all, view}
        })

        expect(result.current.view.entries).toEqual([first])
        expect(result.current.view.canAdd).toBe(true)

        act(() => result.current.view.addSelected())
        expect(result.current.view.entries.map(({key}) => key)).toEqual(['first', 'second'])
        expect(result.current.all).toContain(otherAggregate)

        act(() => result.current.view.removeAll())
        expect(result.current.view.entries).toEqual([])
        expect(result.current.all).toEqual([otherAggregate])
    })

    test('не добавляет несовместимую запись', () => {
        const first = makeEntry({key: 'first', uid: 1407})
        const incompatible = makeEntry({key: 'incompatible', uid: 1407, acsType: 1})
        const {result} = renderHook(() => {
            const [all, setAll] = useState([first])
            const view = useOperationsSpectraViewSet(1407, all, setAll, [incompatible])
            return {all, view}
        })

        expect(result.current.view.canAdd).toBe(false)
        act(() => result.current.view.addSelected())
        expect(result.current.all).toEqual([first])
    })

    test('savedMeasurements совместимы только внутри одного unitId периода', () => {
        const period = makeOperationsPeriod({source: 'savedMeasurements', unitId: 'DV8'})
        const first = makeEntry({
            key: 'first',
            uid: 1407,
            source: 'savedMeasurements',
            period,
        })
        const sameUnit = makeEntry({
            key: 'same-unit',
            uid: 1407,
            source: 'savedMeasurements',
            period,
            recordId: 996,
        })
        const otherUnit = makeEntry({
            key: 'other-unit',
            uid: 1407,
            source: 'savedMeasurements',
            period: makeOperationsPeriod({source: 'savedMeasurements', unitId: 'DV9'}),
        })
        const {result} = renderHook(() => {
            const [all, setAll] = useState([first])
            const view = useOperationsSpectraViewSet(1407, all, setAll, [sameUnit, otherUnit])
            return {all, view}
        })

        expect(result.current.view.canAdd).toBe(false)
        act(() => result.current.view.addSelected())
        expect(result.current.all).toEqual([first])

        act(() => result.current.view.addEntries([sameUnit]))
        expect(result.current.view.entries.map(({key}) => key)).toEqual(['first', 'same-unit'])
    })

    test('savedMeasurements без unitId можно добавить в пустой набор', () => {
        const first = makeEntry({
            key: 'first-without-unit',
            uid: 1407,
            source: 'savedMeasurements',
            period: makeOperationsPeriod({source: 'savedMeasurements'}),
        })
        const second = makeEntry({
            key: 'second-without-unit',
            uid: 1407,
            source: 'savedMeasurements',
            period: makeOperationsPeriod({source: 'savedMeasurements'}),
            recordId: 996,
        })
        const otherAggregate = makeEntry({key: 'other', uid: 999})
        const {result} = renderHook(() => {
            const [all, setAll] = useState([otherAggregate])
            const view = useOperationsSpectraViewSet(1407, all, setAll, [first, second])
            return {all, view}
        })

        expect(result.current.view.entries).toEqual([])
        expect(result.current.view.canAdd).toBe(true)

        act(() => result.current.view.addSelected())
        expect(result.current.view.entries.map(({key}) => key)).toEqual([
            'first-without-unit',
            'second-without-unit',
        ])
        expect(result.current.all).toContain(otherAggregate)
    })
})

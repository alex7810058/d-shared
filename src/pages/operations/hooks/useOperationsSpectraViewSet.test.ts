import {act, renderHook} from '@testing-library/react'
import {useState} from 'react'
import {expect, test} from 'vitest'

import type {AcousticSource, SpectraEntry} from '@/features/measurement-selection'

import {useOperationsSpectraViewSet} from './useOperationsSpectraViewSet'

function record(source: AcousticSource, uid: number, acsType: number): SpectraEntry {
    const unitId = 'unit-' + uid
    const time = {ts: '2026-10-10T00:00:00.000000Z', objectIdKnown: false, objectId: null}
    return {
        uid,
        source,
        acsType,
        key: JSON.stringify([uid, source, 'vector', 7]),
        aggregateName: unitId,
        period:
            source === 'archive'
                ? {...time, source}
                : {...time, source, unitId, acsTypes: [acsType]},
        recordKind: 'vector',
        recordId: 7,
        pointNo: 1,
        sourcePointNo: 1,
        direction: 2,
        devType: 7,
        acsMode: 1,
        units: 2,
        scale: 0,
        upperFreq: 100,
        lowHigh: 0,
        sourceComment: '',
        value: null,
    }
}

test.each(['archive', 'savedMeasurements'] as const)(
    'выбор, совместимость и очистка ограничены агрегатом и источником %s',
    (source) => {
        const first = record(source, 1, 2)
        const second = record(source, 2, 1)
        const other = record(source === 'archive' ? 'savedMeasurements' : 'archive', 2, 2)
        const {result, rerender} = renderHook(
            (uid: number) => {
                const [all, setAll] = useState([first, other])
                const view = useOperationsSpectraViewSet(
                    {source, uid, unitId: 'unit-' + uid},
                    all,
                    setAll,
                    [second],
                )
                return {all, view}
            },
            {initialProps: 1},
        )

        expect(result.current.view.entries).toEqual([first])
        rerender(2)
        expect(result.current.view.entries).toEqual([])
        expect(result.current.view.canAdd).toBe(true)
        act(() => result.current.view.addSelected())
        expect(result.current.view.entries).toEqual([second])
        act(() => result.current.view.removeAll())
        expect(result.current.all).toEqual([first, other])
        rerender(1)
        expect(result.current.view.entries).toEqual([first])
    },
)

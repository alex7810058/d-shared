import {useContext, useState} from 'react'

import type {DiagnosisParameter} from '../model/diagnosis'
import {sortParametersByName} from '../utils/parameter-rows'
import {ParameterActivityContext} from './useParameterActivity'
import {useTemporaryParameterValues} from './useTemporaryParameterValues'

/** У каждого окна своё выделение. Значение одного параметра общее для окон и раскрытых дефектов. */
export function useParameterRows(parameters: DiagnosisParameter[]) {
    const activity = useContext(ParameterActivityContext)
    const temporary = useTemporaryParameterValues()
    const [selected, setSelected] = useState<string>()
    return sortParametersByName(parameters).map((original, index) => {
        const control = activity?.(original)
        const address = control?.valueAddress
        const key = JSON.stringify([temporary?.revision, address, original.name, index])
        const value = address && temporary ? temporary.values.get(address) : undefined
        return {
            key,
            control,
            parameter: value === undefined ? original : {...original, value},
            selected: selected === key,
            select: address && temporary ? () => setSelected(key) : undefined,
            change:
                address && temporary
                    ? (value: number) => temporary.change(address, value)
                    : undefined,
        }
    })
}

import {useForm, useWatch} from 'react-hook-form'

import type {Std500Direction} from '../../../model/editor-mutation'
import type {MeasureRoute} from '../../../model/types'
import {routeItemDirection, routeItemFulcrum} from '../../../utils/route-tree-actions'
import {directionLabel} from '../../../utils/utils'
import {useStd500Fulcrums} from '../../std500/hooks/useStd500Fulcrums'
import type {ManualStandardGroup} from '../api/manual-standard-repository'

export type StandardGroupParent = {kind: 'route'} | {kind: 'fulcrum'; fulcrumNo: number}
type Fields = {fulcrumNo: number; direction: Std500Direction | ''}
const directions = ['Vert', 'Horz', 'Axial'] as const
const maxFulcrumNo = 1000

/** Ведёт форму штатной группы и исключает занятые опоры и направления. */
export function useManualStandardGroupForm(
    route: MeasureRoute,
    parent: StandardGroupParent,
    submit: (group: ManualStandardGroup) => void,
) {
    const wholeFulcrum = parent.kind === 'route'
    const {numbers} = useStd500Fulcrums(route.uid, wholeFulcrum)
    const {control, handleSubmit} = useForm<Fields>({
        defaultValues: {fulcrumNo: 0, direction: ''},
    })
    const fulcrumNo = useWatch({control, name: 'fulcrumNo'})
    const direction = useWatch({control, name: 'direction'})
    const occupiedFulcrums = new Set(route.items.map((item) => routeItemFulcrum(item)?.fulcrumNo))
    const occupiedDirections = new Set(
        route.items
            .map(routeItemDirection)
            .filter((target) => !wholeFulcrum && target?.fulcrumNo === parent.fulcrumNo)
            .map((target) => target?.direction),
    )
    const fulcrums = numbers.filter((number) => !occupiedFulcrums.has(number))
    const directionOptions = directions
        .filter((value) => !occupiedDirections.has(value))
        .map((value) => ({value, label: directionLabel(value)}))
    const validateFulcrum = (value: number) =>
        Number.isInteger(value) &&
        value > 0 &&
        value <= maxFulcrumNo &&
        !occupiedFulcrums.has(value)
    const validateDirection = (value: Fields['direction']) =>
        directionOptions.some((option) => option.value === value)

    return {
        control,
        wholeFulcrum,
        fulcrums,
        directionOptions,
        maxFulcrumNo,
        fulcrumOccupied: occupiedFulcrums.has(fulcrumNo),
        validateFulcrum,
        validateDirection,
        canSubmit: wholeFulcrum ? validateFulcrum(fulcrumNo) : validateDirection(direction),
        submit: handleSubmit(({fulcrumNo, direction}) => {
            if (wholeFulcrum) submit({fulcrumNo})
            else if (direction) submit({fulcrumNo: parent.fulcrumNo, direction})
        }),
    }
}

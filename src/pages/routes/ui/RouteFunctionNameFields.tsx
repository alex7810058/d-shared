import {type ComponentProps, useId} from 'react'

import {Input} from '@/shared/ui/input'

import {routeFunctionDisplayNameLimit} from '../model/route-function-display-name'

type RouteNameInput = Omit<ComponentProps<typeof Input>, 'id' | 'maxLength'>

/** Показывает имя функции рядом с именем точки, которое получает прибор. */
export function RouteFunctionNameFields({
    routeName,
    analyzerName,
    rowClassName,
    analyzerClassName,
    showAnalyzer = true,
}: {
    routeName: RouteNameInput
    analyzerName: string | null | undefined
    rowClassName: string
    analyzerClassName?: string
    showAnalyzer?: boolean
}) {
    const id = useId()
    return (
        <>
            <label htmlFor={`${id}-route`} className={rowClassName}>
                Имя в маршруте
                <Input
                    {...routeName}
                    id={`${id}-route`}
                    maxLength={routeFunctionDisplayNameLimit}
                />
            </label>
            {showAnalyzer && (
                <label htmlFor={`${id}-analyzer`} className={rowClassName}>
                    Имя в анализаторе
                    <Input
                        id={`${id}-analyzer`}
                        readOnly
                        className={analyzerClassName}
                        value={analyzerName ?? '—'}
                    />
                </label>
            )}
        </>
    )
}

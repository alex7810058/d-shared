import {routeFunctionPanel} from '../../../ui/route-function-layout'
import type {useStd510CalculationEditor} from '../hooks/useStd510CalculationEditor'
import type {CalculationSignal} from '../model/std510-calculation'
import {Std510CalculationFields} from './Std510CalculationFields'

type Editor = ReturnType<typeof useStd510CalculationEditor>

/** Показывает свойства черновика и выбранной расчётной функции в правой панели. */
export function Std510CalculationForm({
    id,
    editor,
    signal,
    requestSave,
}: {
    id: string
    editor: Editor
    signal?: CalculationSignal
    requestSave: () => void
}) {
    const {current} = editor
    return (
        <form
            id={id}
            aria-label="Расчётный маршрут"
            className={routeFunctionPanel}
            onSubmit={(event) => {
                event.preventDefault()
                requestSave()
            }}
        >
            {signal && (
                <Std510CalculationFields
                    signal={signal}
                    disabled={!current || editor.busy || editor.unconfirmed}
                    onChange={editor.changeSignal}
                />
            )}
        </form>
    )
}

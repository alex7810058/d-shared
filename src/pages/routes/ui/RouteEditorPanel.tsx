import type {ReactNode} from 'react'

import {DataState} from '@/shared/ui/data-state'
import {ScrollArea} from '@/shared/ui/scroll-area'

import {useStd500Fulcrums} from '../devices/std500/hooks/useStd500Fulcrums'
import {Std500EditorForm} from '../devices/std500/ui/Std500EditorForm'
import type {useRouteEditor} from '../hooks/useRouteEditor'
import type {UnitChannel} from '../model/types'
import {FunctionEditor} from './FunctionEditor'

export function RouteEditorPanel({
    model,
    groupPrompt,
    functionId,
    channels,
}: {
    model: ReturnType<typeof useRouteEditor>
    groupPrompt?: ReactNode
    functionId: number | null
    channels: UnitChannel[]
}) {
    const item = model.item
    const form = model.serverEditor.form
    const pending = model.serverEditor.pendingForm
    const showPending = model.serverEditor.pendingFormVisible
    const fulcrums = useStd500Fulcrums(
        model.draft.uid,
        model.std500 && pending?.action === 'add-fulcrum-standard',
    )
    const disabled =
        (!!model.reason && !model.localEditOnly) ||
        model.saving ||
        model.applyingStandard ||
        model.mutating
    return (
        <ScrollArea className="min-h-0 min-w-0" aria-busy={model.mutating}>
            {model.std500 && pending && (
                <div hidden={!showPending}>
                    <Std500EditorForm
                        key={'pending:' + model.serverEditor.formRevision}
                        initial={pending}
                        disabled={disabled}
                        busy={model.mutating}
                        capabilities={model.capabilities}
                        fulcrums={fulcrums.numbers}
                        fulcrumsMessage={fulcrums.message}
                        setDirty={model.setFormDirty}
                        submit={model.serverEditor.submit}
                        cancel={model.serverEditor.cancelForm}
                        edit={model.serverEditor.edit}
                        editName={model.serverEditor.editName}
                    />
                </div>
            )}
            {!showPending && model.std500 && form && (
                <Std500EditorForm
                    key={
                        (item?.id ?? 'empty') +
                        ':' +
                        model.revision +
                        ':' +
                        model.serverEditor.formRevision
                    }
                    initial={form}
                    item={item}
                    disabled={disabled}
                    busy={model.mutating}
                    capabilities={model.capabilities}
                    fulcrums={fulcrums.numbers}
                    fulcrumsMessage={fulcrums.message}
                    setDirty={pending ? () => {} : model.setFormDirty}
                    submit={model.serverEditor.submit}
                    cancel={model.serverEditor.cancelForm}
                    edit={model.serverEditor.edit}
                    editName={model.serverEditor.editName}
                />
            )}
            {showPending || (form && model.std500) ? null : item ? (
                <FunctionEditor
                    key={item.id + ':' + model.revision}
                    item={item}
                    disabled={disabled || model.std500}
                    std500={model.std500}
                    diagnostic={false}
                    channels={channels}
                    onChange={model.updateItem}
                    setFormDirty={model.setFormDirty}
                />
            ) : (
                <div className="p-4">
                    {functionId === null && groupPrompt ? (
                        groupPrompt
                    ) : (
                        <DataState
                            title={
                                functionId !== null
                                    ? 'Функция из ссылки не найдена'
                                    : model.draft.items.length
                                      ? 'Выберите функцию'
                                      : 'В маршруте нет функций'
                            }
                        />
                    )}
                </div>
            )}
        </ScrollArea>
    )
}

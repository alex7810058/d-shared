import {FolderOpen, RefreshCw} from 'lucide-react'
import {useId, type ReactNode} from 'react'

import {EquipmentSelect} from '@/features/equipment-tree'
import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {DataState} from '@/shared/ui/data-state'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import {SelectField} from '@/shared/ui/select-field'

import type {useRouteEditor} from '../../../hooks/useRouteEditor'
import {RouteActionButton} from '../../../ui/UnavailableRouteAction'
import {measurementRouteOptions} from '../../../utils/route-selection'
import {useStd500Operations} from '../hooks/useStd500Operations'

const labels = {
    'working-base-replace': 'Загрузить маршрут из рабочей базы',
    'correct-device-type': 'Привести маршрут к выбранному прибору',
    'clean-by-freq': 'Очистить маршрут по частоте',
}

/** Подтверждает операции и объясняет момент записи маршрута. */
export function Std500Operations({
    model,
    selectedAnalyzer,
    conversionAction,
    etalonLoad,
}: {
    model: ReturnType<typeof useRouteEditor>
    selectedAnalyzer: string
    conversionAction?: ReactNode
    etalonLoad?: ReactNode
}) {
    const id = useId()
    const {
        operation,
        plan,
        recovery,
        loading,
        workingBaseDisabled,
        operationDisabled,
        correctionDisabled,
        units,
        sources,
        types,
        values,
        uid,
        routeId,
        confirmed,
        errors,
        open,
        selectUnit,
        close,
        prepare,
        apply,
    } = useStd500Operations(model, selectedAnalyzer)
    if (!model.std500) return null
    return (
        <>
            <RouteActionButton
                variant="ghost"
                size="icon-sm"
                disabled={workingBaseDisabled}
                aria-label={labels['working-base-replace']}
                title={labels['working-base-replace']}
                onClick={() => open('working-base-replace')}
            >
                <FolderOpen />
            </RouteActionButton>
            {etalonLoad}
            {conversionAction || (
                <RouteActionButton
                    variant="ghost"
                    size="icon-sm"
                    disabled={
                        correctionDisabled ||
                        (selectedAnalyzer !== 'STD500' && selectedAnalyzer !== 'СТД500')
                    }
                    aria-label={labels['correct-device-type']}
                    title={labels['correct-device-type']}
                    onClick={() => open('correct-device-type')}
                >
                    <RefreshCw />
                </RouteActionButton>
            )}
            <Dialog open={!!operation} onOpenChange={(open) => !open && close()}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{operation && labels[operation]}</DialogTitle>
                        <DialogDescription>
                            {operation === 'working-base-replace' ||
                            operation === 'correct-device-type'
                                ? 'Операция заменит состав маршрута. Маршрут будет сохранён сразу после подтверждения.'
                                : 'Операция изменит состав маршрута. Для сохранения изменений нажмите «Сохранить» в редакторе.'}
                        </DialogDescription>
                    </DialogHeader>
                    {recovery && (
                        <DataState tone="partial" title="Результат замены требует проверки" />
                    )}
                    {operation === 'working-base-replace' && !plan && !recovery && (
                        <>
                            {(units.isError || sources.isError) && (
                                <DataState
                                    tone="error"
                                    title="Не удалось загрузить рабочую базу"
                                    action={
                                        <Button
                                            variant="outline"
                                            onClick={() =>
                                                void (units.isError ? units : sources).refetch()
                                            }
                                        >
                                            Повторить загрузку
                                        </Button>
                                    }
                                />
                            )}
                            <label htmlFor={id + 'unit'} className="grid gap-2">
                                Агрегат источника
                                <EquipmentSelect
                                    kind="aggregate"
                                    id={id + 'unit'}
                                    label="Агрегат источника"
                                    value={uid.value}
                                    disabled={loading || units.isPending}
                                    options={(units.data ?? [])
                                        .filter((row) => row.kind === 'unit')
                                        .map(({sourceId, name, unitId}) => ({
                                            value: sourceId,
                                            label: name,
                                            identifier: unitId,
                                        }))}
                                    onValueChange={selectUnit}
                                />
                            </label>
                            <label htmlFor={id + 'route'} className="grid gap-2">
                                Тип маршрута источника
                                <SelectField
                                    id={id + 'route'}
                                    aria-label="Маршрут источника"
                                    className="w-full min-w-0"
                                    placeholder="Выберите маршрут"
                                    value={routeId.value}
                                    disabled={loading || !uid.value || sources.isFetching}
                                    options={measurementRouteOptions(
                                        (sources.data ?? []).filter(
                                            (row) =>
                                                row.items.length > 0 &&
                                                row.id !== model.draft.id &&
                                                row.routeTypeId === model.draft.routeTypeId,
                                        ),
                                        types.data ?? [],
                                    )}
                                    onValueChange={routeId.onChange}
                                />
                            </label>
                        </>
                    )}
                    {plan && !recovery && (
                        <>
                            <p>Текущий состав будет заменён. Функций в источнике — {plan.count}.</p>
                            {plan.outside.length > 0 && (
                                <label className="flex gap-2">
                                    <Checkbox
                                        checked={confirmed.value}
                                        disabled={loading}
                                        onCheckedChange={(value) =>
                                            confirmed.onChange(value === true)
                                        }
                                    />
                                    Продолжить загрузку функций опор {plan.outside.join(', ')},
                                    выходящих за диапазон текущего агрегата
                                </label>
                            )}
                        </>
                    )}
                    {Object.values(errors).map((error) => (
                        <p key={error.message} role="alert" className="text-critical-text text-sm">
                            {error.message}
                        </p>
                    ))}
                    <DialogFooter>
                        <Button variant="outline" disabled={loading || recovery} onClick={close}>
                            Отмена
                        </Button>
                        <Button
                            disabled={
                                loading ||
                                (!recovery &&
                                    (operationDisabled ||
                                        (operation === 'working-base-replace' &&
                                            (!values.routeId ||
                                                (!!plan?.outside.length && !values.confirmed)))))
                            }
                            onClick={() =>
                                void (!recovery && operation === 'working-base-replace' && !plan
                                    ? prepare()
                                    : apply())
                            }
                        >
                            {loading
                                ? 'Обработка…'
                                : recovery
                                  ? 'Проверить сохранение'
                                  : operation === 'working-base-replace' && !plan
                                    ? 'Загрузить маршрут'
                                    : 'Применить'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}

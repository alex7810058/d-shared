import {FolderOpen} from 'lucide-react'

import {EquipmentSelect} from '@/features/equipment-tree'
import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import {SegmentedControl} from '@/shared/ui/segmented-control'

import {RouteActionButton} from '../../../ui/UnavailableRouteAction'
import type {useCalculationRouteLoad} from '../hooks/useCalculationRouteLoad'

const label = 'Загрузить расчётный маршрут'

/** Открывает выбор базы и подтверждает загрузку состава в черновик. */
export function CalculationRouteLoadAction({
    model,
    showAction,
}: {
    model: ReturnType<typeof useCalculationRouteLoad>
    showAction: boolean
}) {
    const confirmation = model.confirmation
    const outside = confirmation?.phase === 'outside'
    const title = outside
        ? 'Опоры отсутствуют у агрегата'
        : confirmation
          ? 'Заменить расчётный маршрут?'
          : label
    const sourceLabel = model.kind === 'etalon' ? 'Эталон' : 'Агрегат источника'
    return (
        <>
            {showAction && model.available && (
                <RouteActionButton
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={label}
                    title={label}
                    disabled={!model.enabled || model.busy}
                    onClick={() => model.setOpen(true)}
                >
                    <FolderOpen />
                </RouteActionButton>
            )}
            <Dialog open={model.open} onOpenChange={model.setOpen}>
                <DialogContent
                    showCloseButton={!model.busy}
                    {...(!confirmation && {'aria-describedby': undefined})}
                >
                    <DialogHeader>
                        <DialogTitle>{title}</DialogTitle>
                        {confirmation && (
                            <DialogDescription>
                                {outside
                                    ? `В исходном маршруте есть опоры ${confirmation.plan.outOfRangeFulcrums.join(', ')}. Продолжить загрузку?`
                                    : `Заменить состав расчётным маршрутом из «${confirmation.name}»?`}
                            </DialogDescription>
                        )}
                    </DialogHeader>
                    {!confirmation && (
                        <>
                            <SegmentedControl
                                aria-label="Источник расчётного маршрута"
                                value={model.kind}
                                onValueChange={model.selectKind}
                                options={[
                                    {value: 'working', label: 'Рабочая база', disabled: model.busy},
                                    {value: 'etalon', label: 'База эталонов', disabled: model.busy},
                                ]}
                            />
                            {model.query.isError ? (
                                <DataState
                                    tone="error"
                                    title="Не удалось загрузить список источников"
                                    action={
                                        <Button
                                            variant="outline"
                                            onClick={() => void model.query.refetch()}
                                        >
                                            Повторить
                                        </Button>
                                    }
                                />
                            ) : model.query.isSuccess && !model.options.length ? (
                                <DataState title="В выбранной базе нет доступных источников" />
                            ) : (
                                <EquipmentSelect
                                    kind={model.kind === 'etalon' ? 'etalon' : 'aggregate'}
                                    label={sourceLabel}
                                    value={model.sourceId}
                                    disabled={model.busy || model.query.isFetching}
                                    options={model.options}
                                    onValueChange={model.selectSource}
                                />
                            )}
                        </>
                    )}
                    <DialogFooter>
                        {confirmation ? (
                            <>
                                <Button
                                    onClick={model.confirm}
                                    disabled={!model.enabled || model.busy}
                                >
                                    Да
                                </Button>
                                <Button variant="outline" onClick={model.decline}>
                                    Нет
                                </Button>
                            </>
                        ) : (
                            <>
                                <Button
                                    variant="outline"
                                    onClick={() => model.setOpen(false)}
                                    disabled={model.busy}
                                >
                                    Отмена
                                </Button>
                                <Button
                                    onClick={() => void model.preview()}
                                    disabled={!model.canPreview}
                                >
                                    Загрузить
                                </Button>
                            </>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}

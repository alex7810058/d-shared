import {useId} from 'react'
import {Controller} from 'react-hook-form'

import {displayMachineId} from '@/entities/machine-properties'
import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogTitle,
} from '@/shared/ui/dialog'
import {RadioGroup, RadioGroupItem} from '@/shared/ui/radio-group'
import {ScrollArea} from '@/shared/ui/scroll-area'

import {useExchangeSelection} from '../../hooks/useExchangeSelection'
import {etalonUpdateCategories} from '../../model/etalon-update'
import {AggregateEtalonRouteSlots} from './AggregateEtalonRouteSlots'
import {UpdateOutcome, UpdatePlan} from './AggregateEtalonUpdateSummary'
import {EtalonSelectField} from './EtalonSelectField'
import {FullEtalonAssignmentSummary} from './FullEtalonAssignmentSummary'

/** Показывает выборочный обмен с эталоном для открытого рабочего агрегата. */
export function AggregateEtalonUpdateDialog({
    id,
    unitid: storedId,
    templateName = null,
    fixed,
    name,
    canApply,
    close,
    refreshProperties,
}: {
    id: number
    unitid: string
    templateName?: string | null
    fixed?: {etalonId: number; revision: number}
    name: string
    canApply: boolean
    close: () => void
    refreshProperties: () => Promise<void>
}) {
    const controlId = useId()
    const unitid = displayMachineId(storedId)

    const {
        update,
        missing,
        form,
        mask,
        reverse,
        absent,
        etalonId,
        selection,
        unavailable,
        busy,
        outcomeVisible,
        routesSelected,
        etalonRoutes,
        workingRoutes,
        routeSlots,
        resetRoutes,
        remember,
        preview,
        routesLoading,
        routesError,
    } = useExchangeSelection({id, templateName, fixed, canApply, refreshProperties})
    function dismiss() {
        if (busy) return
        remember()
        close()
    }
    const clearsRoute = update.plan?.preview.preliminary.some(
        (stage) =>
            stage.stage === 'Route' &&
            stage.modeOperations.some(
                (operation) =>
                    operation.action === 'archive' ||
                    (operation.action === 'empty' &&
                        update.plan?.routes?.etalon.modes.some(
                            (mode) => mode.slot === operation.slot && mode.routeId !== null,
                        )),
            ),
    )
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) dismiss()
            }}
        >
            <DialogContent
                className="flex max-h-[calc(100svh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
                showCloseButton={!busy}
            >
                <DialogTitle className="m-0">
                    {reverse ? 'Обновить эталон из агрегата' : 'Обновить из эталона'}
                </DialogTitle>
                <ScrollArea
                    orientation="vertical"
                    className="min-h-0"
                    viewportClassName="max-h-[calc(100svh-6rem)]"
                    contentClassName="grid gap-4 p-6"
                >
                    <DialogDescription>
                        {reverse ? 'Источник — рабочий агрегат' : 'Рабочий агрегат'} {unitid} ·{' '}
                        {name}
                    </DialogDescription>
                    {!fixed && (
                        <>
                            <Controller
                                control={form.control}
                                name="direction"
                                render={({field}) => (
                                    <RadioGroup
                                        aria-label="Направление обмена"
                                        value={field.value}
                                        onValueChange={(value) => {
                                            field.onChange(value)
                                            resetRoutes()
                                        }}
                                        disabled={unavailable}
                                        className="flex flex-wrap gap-x-6 gap-y-2"
                                    >
                                        <label
                                            htmlFor={`${controlId}-forward`}
                                            className="flex items-center gap-2"
                                        >
                                            <RadioGroupItem
                                                id={`${controlId}-forward`}
                                                value="etalon-to-unit"
                                            />
                                            Из эталона в агрегат
                                        </label>
                                        <label
                                            htmlFor={`${controlId}-reverse`}
                                            className="flex items-center gap-2"
                                        >
                                            <RadioGroupItem
                                                id={`${controlId}-reverse`}
                                                value="unit-to-etalon"
                                            />
                                            Из агрегата в эталон
                                        </label>
                                    </RadioGroup>
                                )}
                            />
                            <div className="grid gap-2">
                                <EtalonSelectField
                                    label={reverse ? 'Эталон для обновления' : 'Эталон'}
                                    value={etalonId ? String(etalonId) : ''}
                                    options={(update.catalog.data ?? []).map((etalon) => ({
                                        value: String(etalon.etalonId),
                                        label: etalon.templateName || etalon.name,
                                    }))}
                                    onChange={(value) => {
                                        form.setValue('etalonId', value)
                                        resetRoutes()
                                    }}
                                    disabled={
                                        unavailable ||
                                        update.catalog.isFetching ||
                                        update.catalog.isError
                                    }
                                />
                                {absent && !missing.result && !missing.busy && (
                                    <p>Эталон «{templateName}» не найден.</p>
                                )}
                                {update.catalog.isPending && <output>Загрузка эталонов…</output>}
                                {update.catalog.data?.length === 0 && (
                                    <p>В каталоге нет доступных эталонов.</p>
                                )}
                                {update.catalog.isError && (
                                    <div className="grid justify-items-start gap-2">
                                        <p role="alert">Не удалось загрузить эталоны.</p>
                                        <Button
                                            variant="outline"
                                            onClick={() => void update.catalog.refetch()}
                                        >
                                            Повторить загрузку
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                    <fieldset className="grid gap-2" disabled={unavailable}>
                        <legend className="mb-2 font-medium">Что обновить</legend>
                        <Controller
                            control={form.control}
                            name="mask"
                            render={({field}) => (
                                <>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        className="justify-self-start"
                                        disabled={unavailable}
                                        onClick={() => {
                                            field.onChange(15)
                                            update.clear()
                                        }}
                                    >
                                        Все
                                    </Button>
                                    {etalonUpdateCategories.map(({bit, label}) => (
                                        <label key={bit} className="flex items-center gap-2">
                                            <Checkbox
                                                checked={Boolean(field.value & bit)}
                                                onCheckedChange={(value) => {
                                                    field.onChange(
                                                        value === true
                                                            ? field.value | bit
                                                            : field.value & ~bit,
                                                    )
                                                    update.clear()
                                                }}
                                            />
                                            {label}
                                        </label>
                                    ))}
                                </>
                            )}
                        />
                    </fieldset>
                    {routesSelected && !!etalonId && !outcomeVisible && !update.fullPlan && (
                        <>
                            <AggregateEtalonRouteSlots
                                reverse={reverse}
                                picks={routeSlots}
                                etalon={etalonRoutes.data}
                                working={workingRoutes.data}
                                busy={routesLoading}
                                disabled={unavailable}
                                error={
                                    routesError
                                        ? 'Не удалось прочитать маршруты для обмена.'
                                        : undefined
                                }
                                onChange={(picks) => {
                                    form.setValue('routeSlots', picks)
                                    update.clear()
                                }}
                            />
                            {(routesError || update.routeNeedsRefresh) && (
                                <Button
                                    variant="outline"
                                    disabled={routesLoading || unavailable}
                                    onClick={() => {
                                        resetRoutes()
                                        void Promise.all([
                                            etalonRoutes.refetch(),
                                            workingRoutes.refetch(),
                                        ])
                                    }}
                                >
                                    Перечитать маршруты
                                </Button>
                            )}
                        </>
                    )}
                    {missing.confirm && absent && reverse && (
                        <Dialog open onOpenChange={missing.setConfirm}>
                            <DialogContent>
                                <DialogTitle>Создать новый эталон?</DialogTitle>
                                <DialogDescription>
                                    Эталон «{templateName}» не найден. Создать новый эталон по всем
                                    данным агрегата {unitid}?
                                </DialogDescription>
                                <DialogFooter>
                                    <Button
                                        variant="outline"
                                        onClick={() => missing.setConfirm(false)}
                                    >
                                        Нет
                                    </Button>
                                    <Button
                                        disabled={unavailable}
                                        onClick={() => void missing.create()}
                                    >
                                        Да
                                    </Button>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                    )}
                    {missing.busy && <output>Создание эталона…</output>}
                    {missing.result && <output>{missing.result}</output>}
                    {update.notice && <output>{update.notice}</output>}
                    {update.busy && <output>{update.busy}</output>}
                    {update.blockMismatch && (
                        <section className="grid gap-2" aria-label="Разное число блоков">
                            <p>
                                Число блоков различается. В эталоне:{' '}
                                {update.blockMismatch.etalonCount}, в агрегате:{' '}
                                {update.blockMismatch.unitCount}.
                            </p>
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    variant="outline"
                                    disabled={unavailable}
                                    onClick={() => void update.chooseBlocks('IDYES')}
                                >
                                    Обновить совпадающие блоки
                                </Button>
                                <Button
                                    variant="outline"
                                    disabled={unavailable}
                                    onClick={() => void update.chooseBlocks('IDCANCEL')}
                                >
                                    Остановить обновление блоков
                                </Button>
                                <Button
                                    variant="outline"
                                    disabled={unavailable}
                                    onClick={() => void update.previewFull()}
                                >
                                    Полное присваивание
                                </Button>
                            </div>
                        </section>
                    )}
                    {update.difference && (
                        <section className="grid gap-2" aria-label="Различие в составе блока">
                            <p className="font-medium">{update.difference.title}</p>
                            {update.difference.counts.map((count) => (
                                <p key={count}>{count}</p>
                            ))}
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    variant="outline"
                                    disabled={unavailable}
                                    onClick={() => void update.choose(selection, 'IDNO')}
                                >
                                    {reverse
                                        ? 'Сохранить набор эталона'
                                        : 'Сохранить рабочий набор'}
                                </Button>
                                {update.difference.canReplace && (
                                    <Button
                                        variant="outline"
                                        disabled={unavailable}
                                        onClick={() => void update.choose(selection, 'IDYES')}
                                    >
                                        Заменить вложенный набор
                                    </Button>
                                )}
                            </div>
                        </section>
                    )}
                    {update.plan && <UpdatePlan plan={update.plan} />}
                    {update.outcome && <UpdateOutcome outcome={update.outcome} />}
                    {update.fullPlan && <FullEtalonAssignmentSummary plan={update.fullPlan} />}
                    {update.fullOutcome && <output>{update.fullOutcome.message}</output>}
                    <DialogFooter>
                        <Button variant="outline" disabled={busy} onClick={dismiss}>
                            {outcomeVisible ? 'Закрыть' : 'Отмена'}
                        </Button>
                        {!outcomeVisible &&
                            !update.difference &&
                            !update.blockMismatch &&
                            !update.fullPlan && (
                                <Button
                                    variant={update.plan ? 'outline' : 'default'}
                                    disabled={
                                        unavailable ||
                                        (!etalonId && !absent) ||
                                        !mask ||
                                        (!absent &&
                                            routesSelected &&
                                            (!selection.routes || routesLoading || routesError))
                                    }
                                    onClick={preview}
                                >
                                    Предпросмотр
                                </Button>
                            )}
                        {update.plan?.preview.preliminary.some(
                            (stage) => stage.wouldChangeCount,
                        ) && (
                            <Button disabled={unavailable} onClick={() => void update.apply()}>
                                {clearsRoute
                                    ? 'Применить и очистить позиции'
                                    : 'Применить обновление'}
                            </Button>
                        )}
                        {update.fullPlan && (
                            <Button
                                disabled={unavailable || Boolean(update.fullPlan.unavailableReason)}
                                onClick={() => void update.applyFull()}
                            >
                                Подтвердить полное присваивание
                            </Button>
                        )}
                        {(update.outcome?.needsReread || update.fullOutcome?.needsReread) && (
                            <Button
                                variant="outline"
                                disabled={!!update.busy}
                                onClick={() => void update.readAgain()}
                            >
                                Повторить чтение
                            </Button>
                        )}
                    </DialogFooter>
                </ScrollArea>
            </DialogContent>
        </Dialog>
    )
}

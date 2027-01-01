import {useId, useLayoutEffect, useMemo, useState} from 'react'
import {createPortal} from 'react-dom'

import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {Input} from '@/shared/ui/input'
import {ScrollArea} from '@/shared/ui/scroll-area'
import {SelectField} from '@/shared/ui/select-field'

import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {MeasureRoute, RouteItem} from '../../../model/types'
import {FunctionEditor} from '../../../ui/FunctionEditor'
import {RouteFunctionNameFields} from '../../../ui/RouteFunctionNameFields'
import {RouteNavigationGuard} from '../../../ui/RouteNavigationGuard'
import {RouteSaveActions} from '../../../ui/RouteSaveActions'
import {functionLabel, std3300RouteName, unwrap} from '../../../utils/utils'
import type {Std3300NativeScalar} from '../api/std3300-native-editor'
import type {Std3300KindChange} from '../hooks/useStd3300KindChange'
import {useStd3300NativeName} from '../hooks/useStd3300NativeName'
import {useStd3300NativeScalarEditor} from '../hooks/useStd3300NativeScalarEditor'
import {std3300FrequencyComment} from '../model/std3300-form'
import {
    std3300AnalyzerName,
    std3300RouteUsedChannels,
    std3300SnapshotAnalyzerName,
} from '../model/std3300-names'
import {Std3300FunctionPanel} from './Std3300FunctionPanel'
import {Std3300NativeScalarForm} from './Std3300NativeScalarForm'
import {Std3300NativeTopology} from './Std3300NativeTopology'

const readNotices = {
    failed: 'Не удалось загрузить параметры СТД-3300.',
    unsupported: 'Редактирование параметров СТД-3300 пока недоступно.',
    unavailable: 'Параметры этой функции доступны только для просмотра.',
}
const modes: Record<Std3300NativeScalar['mode'], string> = {
    WaveRms: 'СКЗ волны',
    WavePeak: 'Пик волны',
    WavePeakToPeak: 'Размах волны',
    AbsoluteRms: 'Абсолютное СКЗ',
    AbsolutePeak: 'Абсолютный пик',
    AbsolutePeakToPeak: 'Абсолютный размах',
    PeakFactor: 'Пик-фактор',
    Excess: 'Эксцесс',
    Asymmetry: 'Асимметрия',
    Frequency: 'Частота',
    Phase: 'Фаза',
}

/** Показывает распознанные приборные параметры и сохраняет разрешённые поля через V11. */
export function Std3300NativePanel({
    route,
    item,
    page,
    reason,
    allowLocalEdit = false,
    navigationSuspended = false,
    onPendingChange,
    formActions,
    toolbarSlot,
    kindChange,
}: {
    route: MeasureRoute
    item: RouteItem | null
    page: Pick<RoutesPageModel, 'routeNavigation'>
    reason: string
    allowLocalEdit?: boolean
    navigationSuspended?: boolean
    onPendingChange?: (pending: boolean) => void
    formActions: HTMLDivElement | null
    toolbarSlot?: HTMLDivElement | null
    kindChange?: Std3300KindChange
}) {
    const formId = useId()
    const editor = useStd3300NativeScalarEditor({
        route,
        item,
        routeNavigation: page.routeNavigation,
        reason,
        allowLocalEdit,
        navigationSuspended: navigationSuspended || !!kindChange?.active,
    })
    const {busy, busyReading, dirty, topologyActive, scalar, projections, formDisabled} = editor
    const [scalarDraft, setScalarDraft] = useState<{
        itemId: number
        hash: string
        scalar: Std3300NativeScalar
    } | null>(null)
    const selectedScalar =
        item && scalar && editor.blockHash
            ? {itemId: item.id, hash: editor.blockHash, scalar}
            : null
    if (
        !dirty &&
        (selectedScalar?.itemId !== scalarDraft?.itemId ||
            selectedScalar?.hash !== scalarDraft?.hash ||
            selectedScalar?.scalar.ordinal !== scalarDraft?.scalar.ordinal)
    )
        setScalarDraft(selectedScalar)
    const currentScalar = dirty ? scalarDraft : selectedScalar
    const scalarVisible =
        !!currentScalar &&
        item?.id === currentScalar.itemId &&
        scalar?.ordinal === currentScalar.scalar.ordinal
    const scalarCurrent = scalarVisible && editor.blockHash === currentScalar?.hash
    const naming = useStd3300NativeName(
        route,
        item,
        page.routeNavigation,
        !!reason || busy || dirty || topologyActive || editor.hasRecovery || !!kindChange?.active,
    )
    const pending =
        busy || dirty || topologyActive || editor.hasRecovery || naming.dirty || naming.busy
    useLayoutEffect(() => {
        onPendingChange?.(pending)
        return () => onPendingChange?.(false)
    }, [onPendingChange, pending])
    const showKindForm = !!item && !!(kindChange?.available || kindChange?.active)
    const notice = reason || (editor.readStatus ? readNotices[editor.readStatus] : '')
    const body = item && (unwrap(item.measurementConfig)?.body ?? item.measurementConfig)
    const usedChannels = std3300RouteUsedChannels(route)
    const targetKind = kindChange?.target?.kind
    const analyzerName = useMemo(() => {
        if (route.raw.deviceSnapshot) return item && std3300SnapshotAnalyzerName(route, item)
        return typeof body?.fulcrumNo === 'number' &&
            typeof body.direction === 'string' &&
            (body.direction !== 'Vert' || usedChannels !== undefined)
            ? std3300AnalyzerName(
                  {
                      id: item?.id,
                      fulcrumNo: body.fulcrumNo,
                      direction: body.direction,
                      inputKind: targetKind ?? body.inputKind,
                      legacyDirectionField: body.legacyDirectionField,
                  },
                  usedChannels,
                  route.items,
              )
            : undefined
    }, [body, item, route, targetKind, usedChannels])

    return (
        <ScrollArea className="min-h-0 min-w-0" aria-busy={busyReading || busy || kindChange?.busy}>
            {formActions &&
                !kindChange?.active &&
                createPortal(
                    <RouteSaveActions
                        canSave={naming.dirty ? naming.canSave : editor.canSave && scalarCurrent}
                        canCancel={naming.dirty ? !naming.busy : dirty && !formDisabled}
                        formId={naming.dirty ? undefined : formId}
                        save={naming.dirty ? () => void naming.save() : undefined}
                        saveLabel={naming.saveLabel}
                        cancel={naming.dirty ? naming.cancel : undefined}
                    />,
                    formActions,
                )}
            <div className="space-y-3 p-4">
                {item && !reason && (
                    <Std3300NativeTopology
                        key={item.id}
                        route={route}
                        itemId={item.id}
                        ordinal={scalar?.ordinal}
                        toolbarSlot={toolbarSlot}
                        disabled={
                            editor.topologyBlocked ||
                            naming.dirty ||
                            naming.busy ||
                            !!kindChange?.active
                        }
                        onActiveChange={editor.setTopologyActive}
                        onChanged={editor.reloadAfterTopologyChange}
                    />
                )}
                <p className="text-ink-muted text-sm">
                    Изменение состава маршрута и заполнение по шаблону в этой панели недоступны.
                </p>
                {notice && (
                    <DataState
                        tone="partial"
                        title={notice}
                        action={
                            !reason && editor.readStatus === 'failed' ? (
                                <Button variant="outline" onClick={() => void editor.retryRead()}>
                                    Повторить загрузку
                                </Button>
                            ) : undefined
                        }
                    />
                )}
                {busyReading && <DataState title="Загружаем параметры СТД-3300…" />}
                {editor.hasRecovery && !busy && (
                    <DataState
                        tone="partial"
                        title="Результат записи параметров ещё не подтверждён"
                        action={
                            <Button
                                variant="outline"
                                disabled={busy}
                                onClick={() => void editor.verify()}
                            >
                                Проверить сохранение
                            </Button>
                        }
                    />
                )}
                {dirty && scalarVisible && !scalarCurrent && (
                    <DataState
                        tone="partial"
                        title="Данные функции изменились. Отмените черновик и проверьте актуальные параметры."
                    />
                )}
                {body && !kindChange?.active && (
                    <div className="grid max-w-150 gap-2">
                        <RouteFunctionNameFields
                            rowClassName="grid gap-1 text-sm"
                            analyzerName={analyzerName}
                            routeName={{
                                ...naming.field,
                                readOnly: naming.readOnly,
                                disabled: naming.busy,
                                'aria-invalid': naming.invalid || undefined,
                                value: naming.field.value ?? std3300RouteName(body) ?? '',
                                onChange: (event) => naming.field.onChange(event.target.value),
                            }}
                        />
                        <label className="grid gap-1 text-sm" htmlFor={formId + 'comment'}>
                            Комментарий
                            <Input
                                id={formId + 'comment'}
                                readOnly
                                value={std3300FrequencyComment(body)}
                            />
                        </label>
                    </div>
                )}
                {showKindForm && (
                    <Std3300FunctionPanel
                        item={item}
                        mode="view"
                        busy={busy}
                        fulcrums={[]}
                        onSubmit={() => {}}
                        kindChange={
                            kindChange && {
                                ...kindChange,
                                blocked: kindChange.blocked || naming.dirty || naming.busy,
                            }
                        }
                        usedChannels={usedChannels}
                        storedAnalyzerName={analyzerName ?? '—'}
                        hideNames={!kindChange?.active}
                        showKindOnly={
                            !!scalar && !kindChange?.active && (!notice || allowLocalEdit)
                        }
                    />
                )}
                {!item ? (
                    <DataState title="Выберите функцию" />
                ) : kindChange?.active ? null : !scalar ||
                  (notice && !allowLocalEdit) ||
                  (dirty && !scalarVisible) ? (
                    !showKindForm && (
                        <FunctionEditor
                            item={item}
                            disabled
                            diagnostic={false}
                            std500={false}
                            channels={[]}
                            onChange={() => {}}
                            setFormDirty={() => {}}
                        />
                    )
                ) : (
                    <>
                        <h2 className="text-base font-semibold">{functionLabel(item)}</h2>
                        <SelectField
                            aria-label="Параметр СТД-3300"
                            value={String(scalar.ordinal)}
                            options={projections.map((row) => ({
                                value: String(row.ordinal),
                                label: row.ordinal + 1 + '. ' + modes[row.mode],
                            }))}
                            disabled={
                                busy ||
                                dirty ||
                                naming.dirty ||
                                naming.busy ||
                                topologyActive ||
                                projections.length < 2
                            }
                            onValueChange={(value) => editor.selectOrdinal(Number(value))}
                        />
                    </>
                )}
                {currentScalar && (
                    <div hidden={!scalarVisible || !!kindChange?.active}>
                        <Std3300NativeScalarForm
                            formId={formId}
                            key={
                                currentScalar.hash +
                                ':' +
                                currentScalar.itemId +
                                ':' +
                                currentScalar.scalar.ordinal
                            }
                            scalar={currentScalar.scalar}
                            disabled={!scalarCurrent || formDisabled || naming.dirty || naming.busy}
                            onDirty={editor.setDirty}
                            onSubmit={(change) => {
                                if (scalarCurrent) void editor.save(change)
                            }}
                        />
                    </div>
                )}
            </div>
            {!navigationSuspended && (
                <RouteNavigationGuard
                    blocker={page.routeNavigation.blocker}
                    saving={busy || naming.busy || topologyActive || !!kindChange?.busy}
                    busy={busy || naming.busy || topologyActive || !!kindChange?.busy}
                />
            )}
        </ScrollArea>
    )
}

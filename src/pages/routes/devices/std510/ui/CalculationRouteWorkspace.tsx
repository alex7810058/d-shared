import {Plus, Trash2} from 'lucide-react'
import {useId, useState} from 'react'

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
import {ScrollArea} from '@/shared/ui/scroll-area'

import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {RouteTreeView} from '../../../model/tree-view'
import {FunctionEditor} from '../../../ui/FunctionEditor'
import {RouteFunctions} from '../../../ui/RouteFunctions'
import {RouteHeaderFrame} from '../../../ui/RouteHeaderFrame'
import {RouteNavigationGuard} from '../../../ui/RouteNavigationGuard'
import {RoutePurpose} from '../../../ui/RoutePurpose'
import {RouteSaveActions} from '../../../ui/RouteSaveActions'
import {StandardRouteLabel} from '../../../ui/StandardRouteLabel'
import {RouteActionButton} from '../../../ui/UnavailableRouteAction'
import {fingerprint} from '../../../utils/utils'
import {useCalculationGroupClipboard} from '../../std500/hooks/useCalculationGroupClipboard'
import {
    calculationStandardDeviceLabel,
    hasDeviceCalculationProfile,
} from '../../std500/model/calculation-standard-family'
import {
    calculationDirectionAddLabel,
    CalculationDirectionForm,
} from '../../std500/ui/CalculationDirectionForm'
import {CalculationFulcrumDialogs} from '../../std500/ui/CalculationFulcrumDialogs'
import {
    CalculationFulcrumPicker,
    calculationFulcrumAddLabel,
} from '../../std500/ui/CalculationFulcrumPicker'
import {CalculationManualFunctionDialogs} from '../../std500/ui/CalculationManualFunctionDialogs'
import {CalculationManualFunctionForm} from '../../std500/ui/CalculationManualFunctionForm'
import {CalculationRouteLoadAction} from '../../std500/ui/CalculationRouteLoadAction'
import {CalculationStandardCreateDialog} from '../../std500/ui/CalculationStandardCreateDialog'
import {Std500CalculationFields} from '../../std500/ui/Std500CalculationFields'
import {Std500CoverageDialog} from '../../std500/ui/Std500CoverageDialog'
import type {CalculationFulcrumDraft} from '../../std500/utils/calculation-fulcrum-draft'
import {useCalculationRouteWorkspace} from '../hooks/useCalculationRouteWorkspace'
import {Std510CalculationAddition} from './Std510CalculationAddition'
import {Std510CalculationForm} from './Std510CalculationForm'

const ignoreChange = () => undefined
const deleteLabel = 'Удалить функцию'

/** Показывает расчётный маршрут и его редактор в контексте выбранного агрегата. */
export function CalculationRouteWorkspace({page, uid}: {page: RoutesPageModel; uid: number}) {
    const clipboard = useCalculationGroupClipboard(page.sessionId, uid, page.route?.id ?? null)
    const [removedSource, setRemovedSource] = useState<number | null>(null)
    const [fulcrumDraft, setFulcrumDraft] = useState<CalculationFulcrumDraft | null>(null)
    const [savedTree, setSavedTree] = useState<RouteTreeView>()
    if (removedSource !== null && page.route && page.route.raw.measureRouteId !== removedSource)
        setRemovedSource(null)
    return (
        <CalculationEditorWorkspace
            key={page.route?.id ?? 'empty'}
            page={page}
            uid={uid}
            clipboard={clipboard}
            removedSource={removedSource}
            onLastRemoved={setRemovedSource}
            fulcrumDraft={fulcrumDraft}
            setFulcrumDraft={setFulcrumDraft}
            savedTree={savedTree?.routeId === page.route?.id ? savedTree : undefined}
            setSavedTree={setSavedTree}
        />
    )
}

function CalculationEditorWorkspace({
    page,
    uid,
    clipboard,
    removedSource,
    onLastRemoved,
    fulcrumDraft,
    setFulcrumDraft,
    savedTree,
    setSavedTree,
}: {
    page: RoutesPageModel
    uid: number
    clipboard: ReturnType<typeof useCalculationGroupClipboard>
    removedSource: number | null
    onLastRemoved: (id: number) => void
    fulcrumDraft: CalculationFulcrumDraft | null
    setFulcrumDraft: (draft: CalculationFulcrumDraft | null) => void
    savedTree?: RouteTreeView
    setSavedTree: (tree: RouteTreeView) => void
}) {
    const formId = useId()
    const additionId = useId()
    const directionId = useId()
    const {
        addLabel,
        batch,
        busy,
        creation,
        current,
        defaultSignal,
        directionFulcrum,
        editor,
        fulcrum,
        fulcrumEditing,
        fulcrumOptions,
        item,
        itemLabel,
        items,
        manual,
        manualDirection,
        manualDraftId,
        message,
        replacement,
        rootLabel,
        rootSelected,
        requestDirectSave,
        route,
        routeDevice,
        routeLoad,
        routes,
        saveActions,
        saveConfirmation,
        selectFunction,
        selectStandardGroup,
        selection,
        signal,
        standard,
        standardAction,
        std500,
        treeActions,
        treeGroup,
        discard,
    } = useCalculationRouteWorkspace({
        page,
        uid,
        clipboard,
        removedSource,
        onLastRemoved,
        fulcrumDraft,
        setFulcrumDraft,
        savedTree,
        setSavedTree,
    })
    const directionDisabled = busy || !fulcrum.enabled || manual.locked || standardAction.confirming

    return (
        <div className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
            <RouteHeaderFrame
                page={page}
                selection={selection}
                title="Расчётный маршрут"
                routeDevice={routeDevice}
                actions={
                    <div
                        role="toolbar"
                        aria-label="Действия маршрута"
                        className="ml-auto flex flex-wrap gap-2"
                    >
                        {standardAction.available && (
                            <RouteActionButton
                                type="button"
                                variant="outline"
                                size="sm"
                                className="rounded-sm"
                                aria-label="Стандартный маршрут"
                                title="Стандартный маршрут"
                                disabled={
                                    !standardAction.enabled ||
                                    busy ||
                                    fulcrumEditing ||
                                    manual.locked ||
                                    manual.formDirty
                                }
                                aria-busy={standardAction.busy}
                                onClick={standardAction.open}
                            >
                                <StandardRouteLabel busy={standardAction.busy} />
                            </RouteActionButton>
                        )}
                        <RouteSaveActions
                            {...saveActions}
                            formId={current ? formId : undefined}
                            save={current ? undefined : saveActions.save}
                        />
                    </div>
                }
            >
                <div className="min-h-5" aria-hidden="true" />
            </RouteHeaderFrame>
            <div className="border-gray-10 bg-surface grid min-h-187.75 min-w-0 overflow-hidden rounded-sm border lg:min-h-60 lg:flex-1 lg:grid-cols-[minmax(15rem,28%)_minmax(0,1fr)]">
                <div className="border-gray-10 flex max-h-90 min-h-0 min-w-0 flex-col border-b lg:max-h-none lg:border-r lg:border-b-0">
                    {(current || standard.standard || fulcrum.available) && (
                        <div
                            role="toolbar"
                            aria-label="Действия расчётного маршрута"
                            className="flex h-13 shrink-0 items-center gap-1 px-3"
                        >
                            {current && (
                                <RouteActionButton
                                    type="submit"
                                    form={additionId}
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={addLabel}
                                    title={addLabel}
                                    disabled={busy || editor.unconfirmed || !defaultSignal}
                                >
                                    <Plus />
                                </RouteActionButton>
                            )}
                            {!current &&
                                manual.available &&
                                (manualDirection || page.functionId !== null) && (
                                    <RouteActionButton
                                        type="submit"
                                        form={additionId}
                                        variant="ghost"
                                        size="icon-sm"
                                        aria-label="Добавить функцию расчета"
                                        title="Добавить функцию расчета"
                                        disabled={
                                            busy ||
                                            !manual.enabled ||
                                            !manualDirection ||
                                            manual.locked ||
                                            standardAction.confirming
                                        }
                                    >
                                        <Plus />
                                    </RouteActionButton>
                                )}
                            {!current && fulcrum.available && rootSelected && !fulcrum.picker && (
                                <RouteActionButton
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={calculationFulcrumAddLabel}
                                    title={calculationFulcrumAddLabel}
                                    disabled={busy || !fulcrum.enabled || manual.locked}
                                    onClick={fulcrum.open}
                                >
                                    <Plus />
                                </RouteActionButton>
                            )}
                            <CalculationRouteLoadAction
                                model={routeLoad}
                                showAction={!current && rootSelected && !fulcrum.picker}
                            />
                            {!current && directionFulcrum !== undefined && (
                                <RouteActionButton
                                    type="submit"
                                    form={directionId}
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={calculationDirectionAddLabel}
                                    title={calculationDirectionAddLabel}
                                    disabled={directionDisabled}
                                >
                                    <Plus />
                                </RouteActionButton>
                            )}
                            <RouteActionButton
                                variant="ghost"
                                size="icon-sm"
                                aria-label={deleteLabel}
                                title={deleteLabel}
                                disabled={
                                    busy ||
                                    fulcrumEditing ||
                                    manual.locked ||
                                    (standard.standard
                                        ? !standard.editable || standard.removed
                                        : !editor.canRemove)
                                }
                                onClick={
                                    standard.standard ? () => standard.change(null) : editor.remove
                                }
                            >
                                <Trash2 />
                            </RouteActionButton>
                        </div>
                    )}
                    <RoutePurpose
                        model={page}
                        count={
                            current?.value.items.length ??
                            (route || fulcrum.dirty ? items.length : undefined) ??
                            (rootLabel ? 0 : undefined)
                        }
                    >
                        {(rootLabel || route) && (
                            <RouteFunctions
                                items={items}
                                selectedId={manualDraftId ?? (treeGroup ? null : editor.selected)}
                                selectedGroup={manualDraftId === undefined ? treeGroup : undefined}
                                rootLabel={rootLabel}
                                selectRoot={
                                    current
                                        ? () => editor.selectTarget({kind: 'route'})
                                        : fulcrum.available || manual.available
                                          ? () => selectStandardGroup()
                                          : undefined
                                }
                                selectGroup={
                                    current
                                        ? editor.selectTarget
                                        : fulcrum.available || manual.available
                                          ? selectStandardGroup
                                          : undefined
                                }
                                revealGroup
                                calculationGroups={
                                    fulcrum.groupPasteAvailable
                                        ? {actions: treeActions, selectGroup: selectStandardGroup}
                                        : undefined
                                }
                                restoredTree={savedTree ?? page.restoredTree}
                                context={{
                                    uid,
                                    routeId: route?.id ?? -1,
                                    diagnostic: true,
                                }}
                                sessionId={page.sessionId}
                                revealFunction={page.revealFunction}
                                shouldRemember={
                                    manualDraftId === undefined &&
                                    (page.functionId === null || !!item)
                                }
                                orderFulcrums={standard.standard || fulcrum.dirty}
                                disableFunctionSelection={fulcrumEditing || manual.locked}
                                disableGroupSelection={manual.locked}
                                draftItemId={manualDraftId}
                                actions={treeActions}
                                select={selectFunction}
                                itemLabel={itemLabel}
                            />
                        )}
                    </RoutePurpose>
                </div>
                <ScrollArea className="min-h-0 min-w-0" aria-busy={busy}>
                    <CalculationStandardCreateDialog model={creation} />
                    {message && (
                        <div className="p-4 pb-0">
                            <DataState
                                tone={message.tone}
                                title={message.title}
                                action={
                                    message.retry && (
                                        <Button variant="outline" size="sm" onClick={message.retry}>
                                            Повторить загрузку
                                        </Button>
                                    )
                                }
                            />
                        </div>
                    )}
                    {batch.checkingCapabilities && (
                        <DataState tone="loading" title="Проверка доступности редактирования…" />
                    )}
                    {batch.unavailableOnServer && (
                        <DataState
                            tone="partial"
                            title={`Редактирование расчётного маршрута ${calculationStandardDeviceLabel(batch.family)} недоступно на сервере`}
                        />
                    )}
                    {fulcrum.picker ? (
                        <CalculationFulcrumPicker
                            {...fulcrumOptions}
                            disabled={busy || !fulcrum.enabled}
                            busy={busy}
                            choose={fulcrum.choose}
                            close={fulcrum.closePicker}
                        />
                    ) : !current && directionFulcrum !== undefined ? (
                        <CalculationDirectionForm
                            id={directionId}
                            fulcrumNo={directionFulcrum}
                            disabled={directionDisabled}
                            choose={fulcrum.chooseDirection}
                        />
                    ) : manualDirection && manual.available && manual.family ? (
                        <CalculationManualFunctionForm
                            key={`${manualDirection.fulcrumNo}:${manualDirection.direction}:${manual.formVersion}`}
                            id={additionId}
                            direction={manualDirection}
                            family={manual.family}
                            disabled={
                                busy ||
                                manual.locked ||
                                !manual.enabled ||
                                standardAction.confirming
                            }
                            preview={manual.prepared?.preview.diagnosisConfig.standard}
                            add={manual.add}
                            onDirtyChange={manual.setFormDirty}
                        />
                    ) : standard.removed ? (
                        <DataState
                            title={
                                items.length
                                    ? 'Функция будет удалена при сохранении.'
                                    : 'При сохранении будет удалена последняя функция и расчётный маршрут.'
                            }
                        />
                    ) : standard.body ? (
                        <Std500CalculationFields
                            key={
                                hasDeviceCalculationProfile(standard.family)
                                    ? page.functionId
                                    : undefined
                            }
                            body={standard.body}
                            family={standard.family}
                            disabled={!standard.editable || busy || fulcrumEditing}
                            onChange={standard.change}
                        />
                    ) : current || signal ? (
                        <>
                            <Std510CalculationForm
                                id={formId}
                                editor={editor}
                                signal={signal}
                                requestSave={requestDirectSave}
                            />
                            {defaultSignal && (
                                <Std510CalculationAddition
                                    key={`${defaultSignal.fulcrumNo}:${defaultSignal.direction}`}
                                    id={additionId}
                                    initial={defaultSignal}
                                    disabled={busy || editor.unconfirmed}
                                    add={editor.add}
                                    onDirtyChange={editor.setAdditionDirty}
                                />
                            )}
                        </>
                    ) : item ? (
                        <FunctionEditor
                            key={`${route?.id}:${item.id}:${fingerprint(item.measurementConfig)}`}
                            item={item}
                            disabled
                            std500={false}
                            diagnostic
                            channels={[]}
                            onChange={ignoreChange}
                            setFormDirty={ignoreChange}
                        />
                    ) : (!route && page.measurementId === null) || page.functionId !== null ? (
                        <div className="p-4">
                            {page.routes.isPending || (!route && page.calculationSourcePending) ? (
                                <DataState tone="loading" title="Загрузка маршрутов…" />
                            ) : page.routes.isError || page.unavailable ? (
                                <DataState
                                    tone="error"
                                    title="Не удалось загрузить маршрут"
                                    action={
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => void page.routes.refetch()}
                                        >
                                            Обновить список
                                        </Button>
                                    }
                                />
                            ) : !route && page.calculationSourceError ? (
                                <DataState
                                    tone="error"
                                    title="Не удалось проверить основной измерительный маршрут"
                                    action={
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={page.retryCalculationSource}
                                        >
                                            Повторить загрузку
                                        </Button>
                                    }
                                />
                            ) : (
                                <DataState
                                    title={
                                        route
                                            ? 'Функция из ссылки не найдена'
                                            : (page.calculationSourceMessage ??
                                              (routes.length
                                                  ? 'Выберите расчётный маршрут'
                                                  : 'Расчётных маршрутов пока нет'))
                                    }
                                ></DataState>
                            )}
                        </div>
                    ) : null}
                </ScrollArea>
            </div>
            <CalculationFulcrumDialogs model={fulcrum} />
            <CalculationManualFunctionDialogs model={manual} />
            {replacement.confirming && (
                <Dialog
                    open
                    onOpenChange={(open) => {
                        if (!open) replacement.close()
                    }}
                >
                    <DialogContent aria-describedby={undefined}>
                        <DialogHeader>
                            <DialogTitle>Заменить расчётный маршрут стандартным?</DialogTitle>
                        </DialogHeader>
                        <DialogFooter>
                            <Button
                                disabled={!replacement.enabled}
                                onClick={() => void replacement.apply()}
                            >
                                Да
                            </Button>
                            <Button variant="outline" onClick={replacement.close}>
                                Нет
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}
            {saveConfirmation.open && (
                <Dialog
                    open
                    onOpenChange={(open) => {
                        if (!open) saveConfirmation.dismiss()
                    }}
                >
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Сохранить изменения в базе?</DialogTitle>
                            <DialogDescription>
                                Изменения расчётного маршрута будут записаны в базу.
                            </DialogDescription>
                        </DialogHeader>
                        <DialogFooter>
                            <Button onClick={saveConfirmation.confirm}>Да</Button>
                            <Button variant="outline" onClick={saveConfirmation.dismiss}>
                                Нет
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}
            {standard.coverage && (
                <Std500CoverageDialog
                    coverage={standard.coverage}
                    family={standard.family}
                    cancel={standard.closeCoverage}
                    staging={batch.stagingCoverage}
                    save={
                        batch.standard
                            ? batch.answerCoverage
                            : (decision) => void std500.save(decision)
                    }
                />
            )}
            {(current || standard.standard || fulcrum.available) && (
                <RouteNavigationGuard
                    blocker={page.routeNavigation.blocker}
                    saving={busy}
                    onDiscard={discard}
                />
            )}
        </div>
    )
}

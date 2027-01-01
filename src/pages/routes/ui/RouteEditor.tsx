import {RefreshCw} from 'lucide-react'
import {useEffectEvent, useLayoutEffect, useState} from 'react'

import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'

import {useManualStandardGroupPicker} from '../devices/manual/hooks/useManualStandardGroupPicker'
import {useManualStandardRoute} from '../devices/manual/hooks/useManualStandardRoute'
import {useManualWorkingBase} from '../devices/manual/hooks/useManualWorkingBase'
import {ManualDeviceRouteEditor} from '../devices/manual/ui/ManualDeviceRouteEditor'
import {ManualStandardGroupDialog} from '../devices/manual/ui/ManualStandardGroupDialog'
import {ManualWorkingBaseAction} from '../devices/manual/ui/ManualWorkingBaseAction'
import {RouteFulcrumReplacementDialog} from '../devices/std500/ui/RouteFulcrumReplacementDialog'
import {RoutePasteDialog} from '../devices/std500/ui/RoutePasteDialog'
import {RoutePasteTargetDialog} from '../devices/std500/ui/RoutePasteTargetDialog'
import {Std3300PasteDialogs} from '../devices/std3300/ui/Std3300PasteDialogs'
import {Std3300RouteEditor} from '../devices/std3300/ui/Std3300RouteEditor'
import {Std3300RouteToolbar} from '../devices/std3300/ui/Std3300RouteToolbar'
import {useEtalonRoute} from '../hooks/useEtalonRoute'
import {useRouteEditorController} from '../hooks/useRouteEditorController'
import type {RoutesPageModel} from '../hooks/useRoutes'
import {emptyRouteDevices, manualRouteDevices} from '../model/creation'
import type {MeasureRoute, UnitChannel} from '../model/types'
import {creationTemplate, standardRouteKinds} from '../utils/creation-template'
import {
    analyzerRouteFamily,
    routeCreationFamily,
    standardRouteServerMessage,
} from '../utils/route-legacy-actions'
import {
    existingRouteGroup,
    measurementRouteGroup,
    routeItemDirection,
} from '../utils/route-tree-actions'
import {AnalyzerMismatchDialogs} from './AnalyzerMismatchDialogs'
import {EtalonRouteAction} from './EtalonRouteAction'
import {FullRouteDeleteDialog} from './FullRouteDeleteDialog'
import {routeTreeToolbar} from './route-tree-toolbar'
import {RouteEditorMessages} from './RouteEditorMessages'
import {RouteEditorPanel} from './RouteEditorPanel'
import {RouteFunctions} from './RouteFunctions'
import {RouteHeader} from './RouteHeader'
import {RouteNavigationGuard} from './RouteNavigationGuard'
import {RoutePurpose} from './RoutePurpose'
import {RouteReloadDialog} from './RouteReloadDialog'
import {RouteTools} from './RouteTools'
import {StandardRouteDialog} from './StandardRouteDialog'
import {RouteActionBar, RouteActionButton} from './UnavailableRouteAction'

export function RouteEditor({
    route,
    page,
    functionId,
    onFirstFunctionOpened,
    selectFunction,
    channels,
}: {
    route: MeasureRoute
    page: RoutesPageModel
    functionId: number | null
    onFirstFunctionOpened?: () => void
    selectFunction: (id: number | null) => void
    channels: UnitChannel[]
}) {
    const {
        manualReason,
        treeActions,
        contextRequest,
        onContextRequestConsumed,
        conversionRevision,
        setConversionRevision,
        setConversionActive,
        setNativePending,
        manualNamePreviews,
        manualStatus,
        setManualStatus,
        analyzer,
        analyzerType,
        manualSession,
        manualScopeKey,
        family,
        selectedStd3300,
        conversionTarget,
        conversionNeeded,
        editingMismatch,
        openingScope,
        acceptWorkingBase,
        openedWorkingBase,
        openForEditing,
        undefinedSource,
        std3300,
        std3300Native,
        savedAnalyzerLabels,
        fullDelete,
        operationOwnsNavigation,
        operationReason,
        std3300Context,
        hasUnsavedChanges,
        conversionBlocked,
        formActions,
        setFormActions,
        toolbarSlot,
        setToolbarSlot,
        dedicatedEditor,
        model,
        wholeRouteDelete,
        removeStd500Function,
        selectManualRoot,
        item,
    } = useRouteEditorController({
        route,
        page,
        functionId,
        onFirstFunctionOpened,
        selectFunction,
    })
    const allowLocalEdit = editingMismatch && !operationReason
    const {clipboard, kindChange, draftActions, namePreview, std3300Editor} = std3300Context
    const selectedTemplate = family || (std3300 && !std3300Native) ? item : null
    const [lastFunction, setLastFunction] = useState(selectedTemplate)
    if (selectedTemplate && selectedTemplate !== lastFunction) setLastFunction(selectedTemplate)
    const conversionAction = (blocked = false) => (
        <RouteActionButton
            key="convert"
            variant="ghost"
            size="icon-sm"
            aria-label="Привести маршрут к выбранному прибору"
            title={
                route.raw.deviceSnapshot && !route.items.length
                    ? 'Пересчёт маршрута с приборным снимком пока недоступен'
                    : conversionTarget === null && analyzer
                      ? 'Преобразование этого маршрута для выбранного прибора пока недоступно'
                      : 'Привести маршрут к выбранному прибору'
            }
            disabled={
                blocked ||
                workingBase.active ||
                standardBusy ||
                page.unavailable ||
                operationOwnsNavigation ||
                kindChange.active ||
                !conversionNeeded ||
                conversionTarget === null ||
                (!!route.raw.deviceSnapshot && !route.items.length) ||
                model.dirty ||
                model.formDirty ||
                model.saving ||
                model.mutating
            }
            onClick={() => setConversionRevision((value) => value + 1)}
        >
            <RefreshCw />
        </RouteActionButton>
    )
    const selectedGroup = !item
        ? measurementRouteGroup(model.serverEditor.selectedGroup)
        : undefined
    const treeItems = std3300Editor.standardPreview ?? model.draft.items
    const group = existingRouteGroup(treeItems, selectedGroup)
    const activeDirection = item ? routeItemDirection(item) : group
    const addContext = std3300Context.std3300Editor.addContext
    const std3300AddVisible =
        std3300Context.std3300Editor.mode === 'add' &&
        !!addContext &&
        activeDirection?.kind === 'direction' &&
        activeDirection.fulcrumNo === addContext.fulcrumNo &&
        activeDirection.direction === addContext.direction
    const namePreviews = namePreview ? new Map([namePreview]) : manualNamePreviews
    const addTarget = !family && item ? routeItemDirection(item) : group
    const canRetryCapabilities = model.canRetryCapabilities
    const creationFamily = routeCreationFamily(route)
    const matchingTypes = page.types.data?.filter((entry) => entry.id === route.routeTypeId) ?? []
    const template = matchingTypes.length === 1 ? creationTemplate(matchingTypes[0]!.name) : null
    const routeKind = template ? standardRouteKinds[template] : undefined
    // После отказа от пересчёта ручная правка остаётся в исходном редакторе.
    // Команда полной замены использует выбранный анализатор.
    const standardFamily =
        (route.id > 0 && conversionTarget !== null && analyzerRouteFamily(analyzerType)) ||
        creationFamily
    const use3300Standard = standardFamily === 'STD3300' && route.id > 0
    const replacementFamily =
        standardFamily === 'STD3300' ||
        (standardFamily === 'STD500' &&
            creationFamily === 'STD500' &&
            !route.raw.deviceSnapshot &&
            !route.raw.deviceExtension)
            ? null
            : standardFamily
    const replacementEnabled =
        !!replacementFamily &&
        !!routeKind &&
        route.id > 0 &&
        !editingMismatch &&
        !operationOwnsNavigation &&
        !page.unavailable &&
        !manualStatus.pending &&
        !hasUnsavedChanges &&
        !operationReason &&
        !conversionBlocked
    const standardEnabled =
        !!family &&
        route.id > 0 &&
        route.raw.targetDeviceTypeCode === manualRouteDevices[family].code &&
        !!routeKind &&
        !manualReason &&
        !hasUnsavedChanges &&
        !manualStatus.pending &&
        !operationOwnsNavigation &&
        !page.unavailable
    const manualStandard = useManualStandardRoute(
        route,
        page,
        replacementFamily,
        replacementEnabled || standardEnabled,
        routeKind,
        standardEnabled ? family : null,
    )
    // Открытое подтверждение относится только к прежней паре маршрута и прибора.
    const closeStandardConfirmation = useEffectEvent(() => {
        if (manualStandard.confirm) manualStandard.setConfirm(false)
        if (std3300Editor.confirmStandard) std3300Editor.setConfirmStandard(false)
        if (model.confirmStandard) model.setConfirmStandard(false)
    })
    useLayoutEffect(() => {
        closeStandardConfirmation()
    }, [openingScope, conversionTarget])
    const external3300Recovery = (!std3300 || std3300Native) && !!std3300Editor.recovery
    const standardBusy =
        manualStandard.busy ||
        !!manualStandard.pending ||
        std3300Editor.applyingStandard ||
        external3300Recovery
    const groupPicker = useManualStandardGroupPicker(openingScope, standardEnabled)
    const etalonAvailable =
        route.id > 0 &&
        !!creationFamily &&
        !!template &&
        !std3300Native &&
        !route.raw.deviceSnapshot
    const etalonEnabled =
        etalonAvailable &&
        !editingMismatch &&
        !page.unavailable &&
        !operationOwnsNavigation &&
        !conversionBlocked &&
        !hasUnsavedChanges &&
        !manualStatus.pending &&
        !standardBusy &&
        !model.uncertain &&
        !model.confirmStandard
    const etalon = useEtalonRoute(route, page, etalonEnabled, openingScope)
    const workingBaseAvailable =
        !!family &&
        route.id > 0 &&
        (route.raw.targetDeviceTypeCode == null ||
            route.raw.targetDeviceTypeCode === manualRouteDevices[family].code) &&
        !!routeKind &&
        !route.raw.deviceSnapshot
    const workingBaseEnabled =
        workingBaseAvailable && etalonEnabled && !etalon.open && !groupPicker.parent
    const workingBase = useManualWorkingBase(
        route,
        page,
        workingBaseEnabled,
        openingScope,
        acceptWorkingBase,
    )
    const effectiveTreeActions =
        family && treeActions
            ? groupPicker.withTreeActions(
                  treeActions,
                  standardBusy || etalon.open || workingBase.active,
              )
            : treeActions
    const {contextAdd, groupActions, groupPrompt} = routeTreeToolbar(
        effectiveTreeActions,
        addTarget,
        group,
    )
    const addFulcrum =
        family && functionId === null && !group
            ? routeTreeToolbar(effectiveTreeActions, {kind: 'route'}, undefined).contextAdd
            : undefined
    const headerModel = replacementFamily
        ? {
              ...model,
              reason: operationReason,
              canApplyStandard: !!routeKind,
              applyingStandard: manualStandard.busy,
              uncertain: model.uncertain || !!manualStandard.pending,
              confirmStandard: manualStandard.confirm,
              setConfirmStandard: manualStandard.setConfirm,
              applyStandardConfirmed: manualStandard.apply,
          }
        : use3300Standard
          ? {
                ...model,
                reason: operationReason,
                canApplyStandard: std3300Editor.standardAvailable,
                applyingStandard: std3300Editor.applyingStandard,
                uncertain: model.uncertain || !!std3300Editor.recovery,
                confirmStandard: std3300Editor.confirmStandard,
                setConfirmStandard: std3300Editor.setConfirmStandard,
                applyStandardConfirmed: std3300Editor.applyStandardConfirmed,
            }
          : model
    const etalonLoad = (etalonAvailable || etalon.open) && (
        <EtalonRouteAction
            model={etalon}
            navigation={page.routeNavigation}
            routeTypeName={matchingTypes[0]?.name}
            disabled={!etalonEnabled || workingBase.active}
        />
    )
    const manualProps = {
        contextRequest,
        onContextRequestConsumed,
        route,
        item: item ?? null,
        templateItem: lastFunction ?? null,
        selectedGroup: group,
        page,
        formActions,
        toolbarSlot,
        contextAdd,
        groupPrompt,
        addFulcrum,
        groupActions,
        conversionAction,
        scopeKey: manualScopeKey,
        conversionActive:
            operationOwnsNavigation || standardBusy || etalon.open || workingBase.active,
        onStatusChange: setManualStatus,
        allowLocalEdit,
        reason: manualReason,
        channels,
        etalonLoad,
        load:
            workingBaseAvailable || workingBase.active ? (
                <ManualWorkingBaseAction
                    model={workingBase}
                    navigation={page.routeNavigation}
                    routeTypeName={matchingTypes[0]?.name}
                    disabled={!workingBaseEnabled}
                />
            ) : undefined,
    }
    return (
        <div className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
            <RouteHeader
                page={page}
                editor={standardBusy ? {...headerModel, canSave: false} : headerModel}
                functionEditing={dedicatedEditor}
                hasUnsavedChanges={hasUnsavedChanges}
                formActionsRef={
                    family || (std3300Native && !kindChange.active) ? setFormActions : undefined
                }
                draftActions={
                    draftActions && std3300Editor.mode === 'add'
                        ? {
                              ...draftActions,
                              canSave: std3300AddVisible && draftActions.canSave,
                              saveLabel: std3300AddVisible ? 'Добавить' : undefined,
                          }
                        : draftActions
                }
                standardForDevice={!!replacementFamily || use3300Standard}
                standardDisabled={
                    standardBusy ||
                    editingMismatch ||
                    (!!analyzer && conversionTarget === null && route.id > 0) ||
                    !!operationReason ||
                    kindChange.active ||
                    workingBase.active ||
                    (use3300Standard &&
                        (hasUnsavedChanges || std3300Context.blocksRouteOperations)) ||
                    manualStatus.pending ||
                    (!!replacementFamily && !replacementEnabled) ||
                    (use3300Standard && (std3300Editor.standardBlocked || !!manualStandard.pending))
                }
                standardReason={
                    use3300Standard &&
                    creationFamily === 'STD3300' &&
                    !std3300Editor.standardAvailable
                        ? standardRouteServerMessage(route)
                        : ''
                }
            />
            {groupPicker.parent && !standardBusy && !workingBase.active && (
                <ManualStandardGroupDialog
                    route={route}
                    parent={groupPicker.parent}
                    close={groupPicker.close}
                    submit={(target) => {
                        groupPicker.close()
                        void manualStandard.addGroup(target)
                    }}
                />
            )}
            {(manualStandard.pending?.phase === 'verify' || external3300Recovery) && (
                <div className="mb-4 space-y-2">
                    <DataState
                        tone="partial"
                        title="Результат формирования не подтверждён. Проверьте сохранённый маршрут."
                    />
                    <Button
                        variant="outline"
                        size="sm"
                        disabled={manualStandard.busy || std3300Editor.busy}
                        onClick={() =>
                            void (external3300Recovery
                                ? std3300Editor.verify()
                                : manualStandard.verify())
                        }
                    >
                        Проверить сохранение
                    </Button>
                </div>
            )}
            {workingBase.pending && !workingBase.open && (
                <DataState
                    tone="partial"
                    title="Результат замены из рабочей базы требует проверки"
                    action={
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={!workingBase.recovery || workingBase.busy}
                            onClick={() => void workingBase.verify()}
                        >
                            Проверить сохранение
                        </Button>
                    }
                />
            )}
            <div className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
                {!dedicatedEditor &&
                    (canRetryCapabilities || model.unavailableCapabilitiesReason) && (
                        <div className="mb-4 space-y-2">
                            {model.unavailableCapabilitiesReason && (
                                <DataState
                                    tone="partial"
                                    title={model.unavailableCapabilitiesReason}
                                />
                            )}
                            {canRetryCapabilities && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={model.retryCapabilities}
                                >
                                    Повторить проверку возможностей
                                </Button>
                            )}
                        </div>
                    )}
                <fieldset
                    disabled={standardBusy}
                    inert={standardBusy}
                    className="border-gray-10 bg-surface grid min-h-187.75 min-w-0 overflow-hidden rounded-sm border lg:min-h-60 lg:flex-1 lg:grid-cols-[minmax(15rem,28%)_minmax(0,1fr)]"
                >
                    <div className="border-gray-10 flex max-h-90 min-h-0 min-w-0 flex-col border-b lg:max-h-none lg:border-r lg:border-b-0">
                        {!dedicatedEditor && (
                            <RouteTools
                                model={model}
                                contextAdd={contextAdd}
                                groupActions={groupActions}
                                selectedAnalyzer={analyzerType}
                                conversionAction={conversionAction()}
                                etalonLoad={etalonLoad}
                                removeStd500Function={removeStd500Function}
                            />
                        )}
                        {std3300Native && (
                            <RouteActionBar
                                label="Действия редактора"
                                hideEdit
                                convert={conversionAction()}
                            />
                        )}
                        {(family || std3300Native) && <div ref={setToolbarSlot} />}
                        {!std3300Native && std3300 && (
                            <Std3300RouteToolbar
                                route={route}
                                page={page}
                                context={std3300Context}
                                selectedStd3300={selectedStd3300}
                                etalonLoad={etalonLoad}
                                conversionAction={conversionAction}
                                contextAdd={contextAdd}
                                groupActions={groupActions}
                            />
                        )}
                        <RoutePurpose model={page} count={treeItems.length}>
                            <RouteFunctions
                                key={model.treeRevision}
                                items={treeItems}
                                namePreviews={namePreviews}
                                selectedId={
                                    item && treeItems.some(({id}) => id === item.id)
                                        ? item.id
                                        : null
                                }
                                selectedGroup={group}
                                revealGroup={model.serverEditor.revealGroup}
                                restoredTree={
                                    model.treeRevision === 0 ? page.restoredTree : undefined
                                }
                                context={{
                                    uid: route.uid,
                                    routeId: model.draft.id,
                                    diagnostic: false,
                                }}
                                sessionId={page.sessionId}
                                rootLabel={
                                    family && treeItems.length
                                        ? route.name || 'Маршрут агрегата'
                                        : undefined
                                }
                                selectRoot={family ? selectManualRoot : undefined}
                                revealFunction={page.revealFunction}
                                shouldRemember={functionId === null || !!item}
                                disableFunctionSelection={!!std3300Editor.standardPreview}
                                select={(id) => {
                                    model.serverEditor.clearGroup()
                                    selectFunction(id)
                                }}
                                selectGroup={model.serverEditor.selectGroup}
                                wholeRouteDelete={
                                    wholeRouteDelete && (standardBusy || workingBase.active)
                                        ? {...wholeRouteDelete, disabled: true}
                                        : wholeRouteDelete
                                }
                                actions={effectiveTreeActions}
                            />
                        </RoutePurpose>
                    </div>
                    {std3300 ? (
                        <Std3300RouteEditor
                            route={route}
                            page={page}
                            context={std3300Context}
                            native={std3300Native}
                            formActions={formActions}
                            toolbarSlot={toolbarSlot}
                            onNativePendingChange={setNativePending}
                            allowLocalEdit={allowLocalEdit}
                            navigationSuspended={operationOwnsNavigation || etalon.open}
                            templateItem={lastFunction ?? null}
                            addVisible={std3300AddVisible}
                            groupPrompt={groupPrompt}
                        />
                    ) : family ? (
                        <ManualDeviceRouteEditor
                            key={`${family}:${route.id}:${manualSession.revision}`}
                            {...manualProps}
                            family={family}
                        />
                    ) : (
                        <RouteEditorPanel
                            model={model}
                            groupPrompt={groupPrompt}
                            functionId={functionId}
                            channels={channels}
                        />
                    )}
                </fieldset>
                <RouteEditorMessages model={model} />
            </div>
            {!etalon.open &&
                !workingBase.active &&
                ((!dedicatedEditor && !operationOwnsNavigation) ||
                    manualStandard.busy ||
                    ((!std3300 || std3300Native) && std3300Editor.applyingStandard) ||
                    (external3300Recovery && std3300Editor.busy)) && (
                    <RouteNavigationGuard
                        blocker={page.routeNavigation.blocker}
                        busy={
                            model.saving || model.applyingStandard || model.mutating || standardBusy
                        }
                        saving={model.saving || standardBusy}
                        canSave={!page.unavailable && model.canSave}
                        save={model.saveSelected}
                    />
                )}
            {route.id > 0 && (
                <AnalyzerMismatchDialogs
                    key={`${route.id}:${conversionRevision}:${manualSession.revision}`}
                    openingScope={openingScope}
                    onOpenRoute={openForEditing}
                    current={analyzer?.model ?? ''}
                    route={route}
                    page={page}
                    target={conversionTarget}
                    undefinedSource={undefinedSource}
                    recoveryOnly={
                        !conversionNeeded ||
                        (!route.items.length && conversionRevision === 0) ||
                        openedWorkingBase ||
                        workingBase.active
                    }
                    conversionBlocked={conversionBlocked || standardBusy || workingBase.active}
                    onActiveChange={setConversionActive}
                    saved={savedAnalyzerLabels.join(', ')}
                />
            )}
            <FullRouteDeleteDialog
                editor={fullDelete}
                navigation={page.routeNavigation}
                routeTypeName={matchingTypes[0]?.name}
            />
            <Std3300PasteDialogs editor={clipboard} />
            <RoutePasteTargetDialog editor={model.serverEditor} />
            <RoutePasteDialog editor={model.serverEditor} />
            <RouteFulcrumReplacementDialog editor={model.serverEditor} />
            <RouteReloadDialog model={model} />
            <StandardRouteDialog
                model={headerModel}
                device={
                    replacementFamily
                        ? emptyRouteDevices[replacementFamily].label
                        : use3300Standard
                          ? 'СТД-3300'
                          : 'СТД-500'
                }
            />
        </div>
    )
}

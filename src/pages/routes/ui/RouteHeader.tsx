import {Info} from 'lucide-react'
import {useId} from 'react'

import {Button} from '@/shared/ui/button'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/shared/ui/tooltip'

import type {useRouteEditor} from '../hooks/useRouteEditor'
import {useRouteHeaderSelection} from '../hooks/useRouteHeaderSelection'
import type {RoutesPageModel} from '../hooks/useRoutes'
import {RouteHeaderFrame} from './RouteHeaderFrame'
import {RouteSaveActions} from './RouteSaveActions'
import {StandardRouteLabel} from './StandardRouteLabel'

export function RouteHeader({
    page,
    editor,
    functionEditing = false,
    standardDisabled = false,
    standardReason = '',
    standardForDevice = false,
    draftActions,
    formActionsRef,
    hasUnsavedChanges = false,
}: {
    page: RoutesPageModel
    editor: ReturnType<typeof useRouteEditor>
    functionEditing?: boolean
    standardDisabled?: boolean
    standardReason?: string
    standardForDevice?: boolean
    hasUnsavedChanges?: boolean
    draftActions?: {
        canSave: boolean
        canCancel: boolean
        save?: () => Promise<void>
        formId?: string
        saveLabel?: string
        cancel: () => void
    }
    formActionsRef?: (node: HTMLDivElement | null) => void
}) {
    const route = editor.draft
    const selection = useRouteHeaderSelection(page, route)
    const busy = editor.saving || editor.applyingStandard || editor.mutating
    const validation = editor.dirty ? editor.validation : ''
    const validationId = useId()
    const standardReasonId = useId()
    return (
        <RouteHeaderFrame
            page={page}
            selection={selection}
            actions={
                <div
                    role="toolbar"
                    aria-label="Действия маршрута"
                    className="ml-auto flex flex-wrap gap-2"
                >
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <span>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="rounded-sm"
                                        aria-describedby={
                                            standardReason ? standardReasonId : undefined
                                        }
                                        disabled={
                                            busy ||
                                            !!standardReason ||
                                            editor.formDirty ||
                                            standardDisabled ||
                                            !editor.canApplyStandard ||
                                            (functionEditing && !standardForDevice) ||
                                            !!editor.reason ||
                                            page.unavailable ||
                                            editor.uncertain
                                        }
                                        aria-busy={editor.applyingStandard}
                                        onClick={() => editor.setConfirmStandard(true)}
                                    >
                                        <StandardRouteLabel busy={editor.applyingStandard} />
                                    </Button>
                                </span>
                            </TooltipTrigger>
                            {standardReason && (
                                <TooltipContent side="top" className="max-w-sm">
                                    {standardReason}
                                </TooltipContent>
                            )}
                        </Tooltip>
                    </TooltipProvider>
                    {formActionsRef ? (
                        <div className="contents" ref={formActionsRef} />
                    ) : (
                        <RouteSaveActions
                            canCancel={
                                !busy &&
                                (draftActions?.canCancel ?? (editor.dirty || editor.formDirty))
                            }
                            canSave={
                                !busy &&
                                !page.unavailable &&
                                (draftActions?.canSave ?? editor.canSave)
                            }
                            formId={draftActions?.formId}
                            cancel={draftActions?.cancel ?? editor.cancel}
                            save={
                                draftActions?.formId
                                    ? undefined
                                    : () => void (draftActions?.save ?? editor.saveSelected)()
                            }
                            saveLabel={draftActions?.saveLabel}
                            validationId={validation ? validationId : undefined}
                        />
                    )}
                </div>
            }
        >
            <p className="text-ink-muted min-h-5 text-right text-sm" aria-live="polite">
                {hasUnsavedChanges && (
                    <>
                        <Info aria-hidden="true" className="text-icon mr-2 inline-block size-4" />
                        Есть несохранённые изменения
                    </>
                )}
            </p>
            {standardReason && (
                <span id={standardReasonId} className="sr-only">
                    {standardReason}
                </span>
            )}
            {validation && (
                <p
                    id={validationId}
                    role="alert"
                    className="text-critical-text mt-2 ml-auto max-w-xl text-right text-sm"
                >
                    {validation}
                </p>
            )}
        </RouteHeaderFrame>
    )
}

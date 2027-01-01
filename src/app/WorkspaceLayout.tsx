import {useEffect, useSyncExternalStore, type ComponentProps} from 'react'
import {Outlet, useLocation, useMatch} from 'react-router'

import {useSessionStore} from '@/entities/session'
import {ActiveAnalyzerProvider} from '@/features/active-analyzer'
import {
    EquipmentTreeProvider,
    EquipmentSidebar,
    StandardUpdateContext,
} from '@/features/equipment-tree'
import {
    AggregateToolbar,
    GroupEtalonUpdateDialog,
    AggregateEditorActivityProvider,
    AggregateContextActions,
    AggregateClipboardProvider,
    AggregatePlacementActions,
    useAggregateEditorActivity,
} from '@/pages/database'
import {paths} from '@/shared/config/routes'
import {saveWorkspacePosition} from '@/shared/lib/workspace-position'
import {ResizableHandle, ResizablePanel, ResizablePanelGroup} from '@/shared/ui/resizable'
import {ScrollArea} from '@/shared/ui/scroll-area'
import {WorkspaceNavigation} from '@/widgets/workspace-navigation'

import {CatalogPreload} from './CatalogPreload'
import {useWorkspaceAppearance} from './useWorkspaceAppearance'

const splitWorkspace = '(min-width: 40rem)'

function subscribeToSplitWorkspace(onChange: () => void) {
    const media = window.matchMedia?.(splitWorkspace)
    media?.addEventListener('change', onChange)
    return () => media?.removeEventListener('change', onChange)
}

function isSplitWorkspace() {
    return window.matchMedia?.(splitWorkspace).matches ?? false
}

export function WorkspaceLayout() {
    const location = useLocation()
    const catalogs = useMatch(paths.catalogs)
    const settings = useMatch(paths.settings)
    const reports = useMatch(paths.reports)
    const showEquipment = !catalogs && !settings && !reports
    const split = useSyncExternalStore(subscribeToSplitWorkspace, isSplitWorkspace)
    const userId = useSessionStore((state) => state.user?.id)
    useWorkspaceAppearance(userId)
    useEffect(() => {
        if (userId !== undefined) saveWorkspacePosition(userId, location.pathname + location.search)
    }, [userId, location.pathname, location.search])
    return (
        <AggregateEditorActivityProvider>
            <EquipmentTreeProvider>
                <AggregateClipboardProvider>
                    <div className="flex h-svh overflow-hidden bg-[var(--workspace-window,var(--surface))]">
                        <WorkspaceNavigation />
                        <div className="flex min-w-0 flex-1 flex-col">
                            <ScrollArea
                                viewportClassName="[&>div]:block! [&>div]:h-full"
                                className="min-h-0 flex-1"
                                orientation="vertical"
                                contentClassName="flex min-h-full flex-col sm:h-full sm:flex-row"
                            >
                                <ResizablePanelGroup
                                    orientation="horizontal"
                                    disabled={!split}
                                    className="max-sm:contents! max-sm:*:data-panel:contents!"
                                >
                                    {showEquipment && (
                                        <>
                                            <ResizablePanel
                                                id="workspace-equipment"
                                                defaultSize={260}
                                                minSize={260}
                                                maxSize={500}
                                                groupResizeBehavior="preserve-pixel-size"
                                                className="max-sm:contents!"
                                                style={{overflow: 'hidden'}}
                                            >
                                                <WorkspaceSidebar
                                                    showToolbar={
                                                        location.pathname === paths.database
                                                    }
                                                />
                                            </ResizablePanel>
                                            <ResizableHandle
                                                aria-label="Ширина дерева оборудования"
                                                className="max-sm:hidden!"
                                                withHandle
                                            />
                                        </>
                                    )}
                                    <ResizablePanel
                                        id="workspace-page"
                                        minSize="35%"
                                        className="max-sm:contents!"
                                        style={{overflow: 'hidden'}}
                                    >
                                        <main
                                            id="workspace-content"
                                            className="min-h-0 min-w-0 flex-1 sm:h-full"
                                        >
                                            <ScrollArea
                                                className="h-full"
                                                viewportClassName="[&>div]:block! [&>div]:h-full"
                                            >
                                                <ActiveAnalyzerProvider
                                                    key={userId}
                                                    userId={userId}
                                                >
                                                    <Outlet />
                                                </ActiveAnalyzerProvider>
                                            </ScrollArea>
                                        </main>
                                    </ResizablePanel>
                                </ResizablePanelGroup>
                            </ScrollArea>
                        </div>
                    </div>
                </AggregateClipboardProvider>
                {userId !== undefined && <CatalogPreload />}
            </EquipmentTreeProvider>
        </AggregateEditorActivityProvider>
    )
}

function renderStandardUpdate(props: ComponentProps<typeof GroupEtalonUpdateDialog>) {
    return <GroupEtalonUpdateDialog {...props} />
}

function WorkspaceSidebar({showToolbar}: {showToolbar: boolean}) {
    const activity = useAggregateEditorActivity()
    return (
        <StandardUpdateContext.Provider value={renderStandardUpdate}>
            <EquipmentSidebar
                protectedDraft={activity.protected}
                renderPlacementActions={(id) => <AggregatePlacementActions id={id} />}
                renderUnitActions={(id, parentId) => (
                    <AggregateContextActions id={id} parentId={parentId} />
                )}
                toolbar={showToolbar ? <AggregateToolbar /> : undefined}
            />
        </StandardUpdateContext.Provider>
    )
}

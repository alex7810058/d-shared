import {
    Plus,
    Pen,
    Copy,
    Trash,
    SquareFunction,
    EllipsisVertical,
    type LucideIcon,
} from 'lucide-react'

import {useOperationsAssemblies} from '@/pages/operations/hooks/useOperationsAssemblies.ts'
import {useOperationsProcessors} from '@/pages/operations/hooks/useOperationsProcessors.ts'
import type {AssemblyRecord} from '@/pages/operations/model/assembly.ts'
import type {ProcessorRecord} from '@/pages/operations/model/processor.ts'
import {DialogAssembly} from '@/pages/operations/ui/tabs/processors/dialogs/DialogAssembly.tsx'
import {operationIcons} from '@/pages/operations/ui/tabs/processors/processor-icons.ts'
import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button.tsx'
import {
    ContextMenu,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuSeparator,
    ContextMenuTrigger,
} from '@/shared/ui/context-menu'
import {DataState} from '@/shared/ui/data-state.tsx'
import {TabsContent} from '@/shared/ui/tabs'

import {AssemblyStepsView} from './AssemblyStepsView.tsx'
import {processorIcons} from './processor-icons.ts'

const ProcessorNames: Record<number, string> = {
    0: 'Общие',
    1: 'Обычные',
    2: 'Фаза',
    3: 'Округление',
    4: 'Скалярные',
    5: 'Полные',
}

export function ProcessorItem({
    processor,
    onAdd,
    addDisabled,
}: {
    processor: ProcessorRecord
    onAdd: (processor: ProcessorRecord) => void
    addDisabled: boolean
}) {
    const ProcessorIcon = processorIcons[processor.processorId] || SquareFunction
    return (
        <li className="group hover:bg-gray-5 flex flex-1/2 cursor-default flex-nowrap items-center rounded-lg px-2 py-0.5 text-sm leading-tight">
            <div>
                <ProcessorIcon aria-hidden="true" className="text-icon size-6" />
            </div>
            <div className="flex-1 px-5 pl-3">{processor.name}</div>
            <div>
                <Button
                    type="button"
                    variant="ghost"
                    className="text-icon hidden size-6 group-hover:inline-flex hover:text-black"
                    aria-label={`Добавить обработчик «${processor.name}» в сборку`}
                    title={addDisabled ? 'Сначала выберите сборку' : 'Добавить в сборку'}
                    disabled={addDisabled}
                    onClick={() => onAdd(processor)}
                >
                    <Plus />
                </Button>
            </div>
        </li>
    )
}

interface ProcessorsListProps {
    processorsList: ProcessorRecord[]
    onAdd: (processor: ProcessorRecord) => void
    addDisabled: boolean
}

export function ProcessorsList({processorsList, onAdd, addDisabled}: ProcessorsListProps) {
    const groupedProcessors = processorsList.reduce<Record<number, ProcessorRecord[]>>(
        (acc, processor) => {
            const code = processor.typeCode
            if (!acc[code]) {
                acc[code] = []
            }
            acc[code].push(processor)
            return acc
        },
        {},
    )

    const sortedTypeCodes = Object.keys(groupedProcessors)
        .map(Number)
        .sort((a, b) => a - b)

    return (
        <div className="mt-2 max-w-165 space-y-4 select-none">
            {sortedTypeCodes.map((typeCode) => {
                const items = [...(groupedProcessors[typeCode] ?? [])].sort((a, b) =>
                    a.name.localeCompare(b.name),
                )

                return (
                    <section key={typeCode}>
                        <h3 className="mb-1 px-2 text-xs font-semibold tracking-wider uppercase">
                            {ProcessorNames[typeCode] ?? `Тип ${typeCode}`}
                        </h3>
                        <ul className="grid grid-cols-2 gap-x-6">
                            {items.map((processor) => (
                                <ProcessorItem
                                    key={processor.processorId}
                                    processor={processor}
                                    onAdd={onAdd}
                                    addDisabled={addDisabled}
                                />
                            ))}
                        </ul>
                    </section>
                )
            })}
        </div>
    )
}

const contextMenuItemClassName = cn(
    'flex flex-nowrap py-1.75 px-2 rounded-lg relative',
    "before:content-[''] before:absolute before:w-0.75 before:-left-px before:top-2 before:bottom-2 before:bg-[#0066CC] before:rounded-lg before:opacity-0 hover:before:opacity-100",
)

interface AssemblyItemProps {
    assembly: AssemblyRecord
    contextActive: boolean
    active: boolean
    onContext: (id: number) => void
    onContextClose: () => void
    onSelect: (id: number) => void
    onEdit: (assembly: AssemblyRecord) => void
    onCopy: (assembly: AssemblyRecord) => void
    onDelete: (assembly: AssemblyRecord) => void
}

export function AssemblyItem({
    assembly,
    contextActive,
    active,
    onContext,
    onContextClose,
    onSelect,
    onEdit,
    onCopy,
    onDelete,
}: AssemblyItemProps) {
    const Icon: LucideIcon = operationIcons[assembly.imageIndex] ?? SquareFunction

    const handleOpenContextMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
        e.stopPropagation()

        const triggerTarget = e.currentTarget.closest('li') ?? e.currentTarget
        triggerTarget.dispatchEvent(
            new MouseEvent('contextmenu', {
                bubbles: true,
                cancelable: true,
                clientX: e.clientX,
                clientY: e.clientY,
            }),
        )
    }

    return (
        <ContextMenu onOpenChange={(state) => (!state ? onContextClose() : null)}>
            <ContextMenuTrigger asChild onContextMenu={() => onContext(assembly.id)}>
                <li
                    className={cn(
                        'group hover:bg-gray-5 flex flex-1/2 flex-nowrap items-center rounded-lg px-2 py-0.5 text-sm leading-tight',
                        contextActive && 'bg-gray-5',
                        active && 'bg-blue-20 hover:bg-blue-20',
                    )}
                >
                    <button
                        type="button"
                        className="flex min-w-0 flex-1 items-center text-left outline-none"
                        aria-pressed={active}
                        onClick={() => onSelect(assembly.id)}
                    >
                        <Icon aria-hidden="true" className="text-icon size-6 shrink-0" />
                        <span className="flex-1 truncate px-5 pl-3">{assembly.name}</span>
                    </button>

                    <button
                        type="button"
                        aria-label={`Действия со сборкой «${assembly.name}»`}
                        className={cn(
                            'text-icon hover:text-black shrink-0 rounded p-0.5 opacity-0 transition-opacity group-hover:opacity-100',
                            contextActive && 'opacity-100',
                        )}
                        onClick={handleOpenContextMenu}
                    >
                        <EllipsisVertical className="size-5" />
                    </button>
                </li>
            </ContextMenuTrigger>
            <ContextMenuContent className="border-gray-10">
                <div className="p-2 text-sm font-semibold">{assembly.name}</div>
                <ContextMenuSeparator />
                <ContextMenuItem
                    className={contextMenuItemClassName}
                    onSelect={() => onEdit(assembly)}
                >
                    <Pen className="mr-2 size-5" />
                    Редактировать
                </ContextMenuItem>
                <ContextMenuItem
                    className={contextMenuItemClassName}
                    onSelect={() => onCopy(assembly)}
                >
                    <Copy className="mr-2 size-5" />
                    Копировать
                </ContextMenuItem>
                <ContextMenuItem
                    className={cn(contextMenuItemClassName, 'text-red-600')}
                    onSelect={() => onDelete(assembly)}
                >
                    <Trash className="mr-2 size-5" />
                    Удалить
                </ContextMenuItem>
            </ContextMenuContent>
        </ContextMenu>
    )
}

interface AssembliesListProps {
    assembliesList: AssemblyRecord[]
    contextActiveId: number | null
    selectedId: number | null
    onContext: (id: number) => void
    onContextClose: () => void
    onSelect: (id: number) => void
    onEdit: (assembly: AssemblyRecord) => void
    onCopy: (assembly: AssemblyRecord) => void
    onDelete: (assembly: AssemblyRecord) => void
}

export function AssembliesList({
    assembliesList,
    contextActiveId,
    selectedId,
    onContext,
    onContextClose,
    onSelect,
    onEdit,
    onCopy,
    onDelete,
}: AssembliesListProps) {
    return (
        <ul className="mt-2 grid max-w-165 grid-cols-2 gap-x-6">
            {[...assembliesList]
                .sort((a, b) => a.typeCode - b.typeCode || a.name.localeCompare(b.name))
                .map((assembly) => (
                    <AssemblyItem
                        key={assembly.id}
                        assembly={assembly}
                        contextActive={contextActiveId === assembly.id}
                        active={selectedId === assembly.id}
                        onContext={onContext}
                        onContextClose={onContextClose}
                        onSelect={onSelect}
                        onEdit={onEdit}
                        onCopy={onCopy}
                        onDelete={onDelete}
                    />
                ))}
        </ul>
    )
}

export function OperationsProcessorsTab() {
    const processorsData = useOperationsProcessors()
    const assembliesData = useOperationsAssemblies()

    const handleCreate = () => {
        assembliesData.setSelectedId(null)
        assembliesData.setDialogMode('create')
        assembliesData.setDialogAssemblyOpen(true)
    }

    const handleEdit = (assembly: AssemblyRecord) => {
        assembliesData.setSelectedId(assembly.id)
        assembliesData.setDialogMode('edit')
        assembliesData.setDialogAssemblyOpen(true)
    }

    const handleCopy = (assembly: AssemblyRecord) => {
        assembliesData.setSelectedId(assembly.id)
        assembliesData.setDialogMode('copy')
        assembliesData.setDialogAssemblyOpen(true)
    }

    const handleDelete = (assembly: AssemblyRecord) => {
        if (window.confirm(`Вы уверены, что хотите удалить сборку "${assembly.name}"?`)) {
            assembliesData.deleteMutation.mutate({
                id: assembly.id,
                expectedRevision: assembly.revision,
            })
        }
    }

    const canAddStep = assembliesData.selectedAssembly !== null

    return (
        <TabsContent value="processors" className="flex min-h-0 select-none">
            <div className="flex flex-1 flex-col rounded-xl bg-white px-3 pt-2 pb-3 shadow-[0_1px_2px_rgb(0_0_0/0.1)]">
                <div className="flex flex-1 gap-6">
                    <div className="flex min-h-0 flex-1 flex-col">
                        <div className="bg-blue-20 flex items-center justify-between rounded-tl-lg rounded-tr-lg px-2">
                            <div className="py-1.5 text-sm font-semibold">
                                Доступные обработчики
                            </div>
                        </div>
                        <div className="max-h-[calc(100vh-260px)] overflow-y-auto">
                            {processorsData.processorsQuery.isPending && (
                                <DataState tone="loading" title="Загрузка обработчиков…" />
                            )}
                            {processorsData.processorsQuery.isError && (
                                <DataState
                                    tone="error"
                                    title="Не удалось загрузить обработчики"
                                    action={
                                        <Button
                                            size="xs"
                                            variant="outline"
                                            onClick={() =>
                                                void processorsData.processorsQuery.refetch()
                                            }
                                        >
                                            Повторить
                                        </Button>
                                    }
                                />
                            )}
                            {processorsData.processorsQuery.isSuccess && (
                                <ProcessorsList
                                    processorsList={processorsData.processorsList}
                                    onAdd={assembliesData.addStep}
                                    addDisabled={!canAddStep}
                                />
                            )}
                        </div>
                    </div>

                    <div className="flex min-h-0 flex-1 flex-col">
                        <div className="bg-blue-20 flex items-center justify-between rounded-tl-lg rounded-tr-lg px-2">
                            <div className="py-1.5 text-sm font-semibold">Доступные сборки</div>
                            <div className="flex gap-1">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    className="size-6"
                                    aria-label="Создать сборку"
                                    title="Создать сборку"
                                    onClick={handleCreate}
                                >
                                    <Plus />
                                </Button>
                            </div>
                        </div>
                        <div className="h-[calc(100vh-650px)] overflow-y-auto">
                            {assembliesData.assembliesQuery.isPending && (
                                <DataState tone="loading" title="Загрузка сборок…" />
                            )}
                            {assembliesData.assembliesQuery.isError && (
                                <DataState
                                    tone="error"
                                    title="Не удалось загрузить сборки"
                                    action={
                                        <Button
                                            size="xs"
                                            variant="outline"
                                            onClick={() =>
                                                void assembliesData.assembliesQuery.refetch()
                                            }
                                        >
                                            Повторить
                                        </Button>
                                    }
                                />
                            )}
                            {assembliesData.assembliesQuery.isSuccess && (
                                <AssembliesList
                                    assembliesList={assembliesData.assembliesList}
                                    contextActiveId={assembliesData.contextActiveId}
                                    selectedId={assembliesData.selectedId}
                                    onContext={assembliesData.setContextActiveId}
                                    onContextClose={() => assembliesData.setContextActiveId(null)}
                                    onSelect={assembliesData.setSelectedId}
                                    onEdit={handleEdit}
                                    onCopy={handleCopy}
                                    onDelete={handleDelete}
                                />
                            )}
                        </div>
                        <div className="bg-gray-5 mt-4 max-h-[calc(100vh-526px)] flex-1 overflow-y-auto rounded-lg p-2">
                            {assembliesData.selectedAssembly ? (
                                <AssemblyStepsView
                                    processors={processorsData.processorsList}
                                    steps={assembliesData.draftSteps}
                                    dirty={assembliesData.stepsDirty}
                                    saving={assembliesData.savingSteps}
                                    onRemoveStep={assembliesData.removeStep}
                                    onMoveStep={assembliesData.moveStep}
                                    onUpdateStep={assembliesData.updateStep}
                                    onRevert={assembliesData.revertSteps}
                                    onSave={assembliesData.saveSteps}
                                />
                            ) : (
                                <div className="pt-2 pl-3 text-sm text-gray-500 italic">
                                    Выберите сборку, чтобы настроить её шаги
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            <DialogAssembly
                open={assembliesData.dialogAssemblyOpen}
                onOpenChange={assembliesData.setDialogAssemblyOpen}
                mode={assembliesData.dialogMode}
                assembly={assembliesData.selectedAssembly}
                operations={assembliesData}
            />
        </TabsContent>
    )
}

import type {AssemblyRecord} from '@/pages/operations/model/assembly'
import {cn} from '@/shared/lib/utils'
import {DataState} from '@/shared/ui/data-state'

interface CalculationsAssembliesPanelProps {
    assemblies: AssemblyRecord[]
    isPending: boolean
    isError: boolean
    onRetry: () => void
    selectedId: number | null
    onSelect: (id: number | null) => void
}

/** Правая панель «Сборки»: список сборок, одна выбрана или «без сборки». */
export function CalculationsAssembliesPanel({
    assemblies,
    isPending,
    isError,
    onRetry,
    selectedId,
    onSelect,
}: CalculationsAssembliesPanelProps) {
    return (
        <div>
            <div className="flex items-center justify-between rounded-tl-lg rounded-tr-lg bg-blue-20 px-4">
                <div className="py-1.5 text-sm font-semibold">Сборки</div>
            </div>
            <div className="rounded-bl-lg rounded-br-lg bg-gray-5 p-2">
                {isPending && <DataState tone="loading" title="Загрузка сборок…" />}
                {isError && (
                    <DataState
                        tone="error"
                        title="Не удалось загрузить сборки"
                        action={
                            <button
                                type="button"
                                onClick={onRetry}
                                className="text-sm text-blue-600 hover:underline"
                            >
                                Повторить
                            </button>
                        }
                    />
                )}
                {!isPending && !isError && (
                    <ul className="space-y-1">
                        <li>
                            <button
                                type="button"
                                onClick={() => onSelect(null)}
                                className={cn(
                                    'w-full rounded-lg px-3 py-2 text-left text-sm transition-colors',
                                    selectedId === null ? 'bg-blue-20' : 'hover:bg-gray-10',
                                )}
                            >
                                Без сборки
                            </button>
                        </li>
                        {assemblies.map((assembly) => {
                            const active = assembly.id === selectedId
                            return (
                                <li key={assembly.id}>
                                    <button
                                        type="button"
                                        onClick={() => onSelect(assembly.id)}
                                        className={cn(
                                            'w-full rounded-lg px-3 py-2 text-left text-sm transition-colors',
                                            active ? 'bg-blue-20' : 'hover:bg-gray-10',
                                        )}
                                    >
                                        {assembly.name}
                                    </button>
                                </li>
                            )
                        })}
                    </ul>
                )}
            </div>
        </div>
    )
}

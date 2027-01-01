import type {AssemblyRecord} from '@/pages/operations/model/assembly'
import {cn} from '@/shared/lib/utils'
import {Checkbox} from '@/shared/ui/checkbox'
import {DataState} from '@/shared/ui/data-state'

interface CalculationsAssembliesPanelProps {
    assemblies: AssemblyRecord[]
    isPending: boolean
    isError: boolean
    onRetry: () => void
    selectedId: number | null
    onSelect: (id: number | null) => void
}

/** Правая панель «Сборки»: список с чекбоксами, всегда выбрана не более одной. */
export function CalculationsAssembliesPanel({
    assemblies,
    isPending,
    isError,
    onRetry,
    selectedId,
    onSelect,
}: CalculationsAssembliesPanelProps) {
    function handleToggle(assembly: AssemblyRecord, checked: boolean) {
        if (!assembly.configurationSupported) return
        if (checked) {
            onSelect(assembly.id)
        } else if (selectedId === assembly.id) {
            onSelect(null)
        }
    }

    return (
        <div
            aria-label="Сборки"
            className="flex min-h-0 flex-col rounded-xl bg-white shadow-[0_1px_2px_rgb(0_0_0/0.1)]"
        >
            <div className="bg-blue-20 flex items-center justify-between rounded-tl-lg rounded-tr-lg px-4">
                <div className="py-1.5 text-sm font-semibold">Сборки</div>
            </div>
            <div className="my-1 max-h-40 min-h-40 overflow-y-auto rounded-br-lg rounded-bl-lg px-2 py-1">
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
                    <ul className="space-y-0.5">
                        {assemblies.length === 0 && (
                            <li className="p-2 text-sm text-gray-500 italic">
                                Нет доступных сборок
                            </li>
                        )}
                        {assemblies.map((assembly) => {
                            const checked = assembly.id === selectedId
                            return (
                                <li key={assembly.id}>
                                    <label
                                        className={cn(
                                            'flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 cursor-default',
                                            checked ? 'bg-blue-20' : 'hover:bg-gray-5',
                                        )}
                                    >
                                        <Checkbox
                                            checked={checked}
                                            disabled={!assembly.configurationSupported}
                                            onCheckedChange={(v) =>
                                                handleToggle(assembly, v === true)
                                            }
                                            aria-label={`Выбрать сборку ${assembly.name}`}
                                        />
                                        <span className="text-sm">{assembly.name}</span>
                                    </label>
                                </li>
                            )
                        })}
                    </ul>
                )}
            </div>
        </div>
    )
}

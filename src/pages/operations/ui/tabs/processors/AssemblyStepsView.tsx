import {
    ChevronDown,
    ChevronUp,
    Settings2,
    SquareFunction,
    Trash,
    type LucideIcon,
} from 'lucide-react'
import {useState} from 'react'

import type {AssemblyStep, ConfigurationBlocker} from '@/pages/operations/model/assembly.ts'
import type {ProcessorRecord} from '@/pages/operations/model/processor.ts'
import {
    computeBlockers,
    normalizeStepParameters,
    readParameterValue,
} from '@/pages/operations/utils/step-parameters.ts'
import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button.tsx'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/shared/ui/tooltip.tsx'

import {DialogStepParameters} from './dialogs/DialogStepParameters.tsx'
import {processorIcons} from './processor-icons.ts'

interface AssemblyStepsViewProps {
    processors: ProcessorRecord[]
    steps: AssemblyStep[]
    dirty: boolean
    saving: boolean
    onRemoveStep: (index: number) => void
    onMoveStep: (index: number, direction: -1 | 1) => void
    onUpdateStep: (index: number, parameters: Record<string, unknown>) => void
    onRevert: () => void
    onSave: () => void
}

const reasonText: Record<string, string> = {
    DSP_FILTER_TYPE_UNSUPPORTED: 'Неподдерживаемый тип фильтра',
    DSP_FILTER_MODE_UNSUPPORTED: 'Неподдерживаемый режим фильтра',
    DSP_ASSEMBLY_PARAMETER_RULE_VIOLATION: 'Нарушено правило параметров',
    DSP_ASSEMBLY_INVALID_PARAMETER_OPTION: 'Недопустимое значение параметра',
    DSP_ASSEMBLY_PARAMETER_NOT_CHOSEN: 'Значение не выбрано',
}

function formatParameterValue(value: unknown): string {
    if (value === null || value === undefined) return '—'
    if (typeof value === 'boolean') return value ? 'Да' : 'Нет'
    if (typeof value === 'object') return JSON.stringify(value)
    if (typeof value === 'string' || typeof value === 'number') return String(value)
    return '—'
}

/** Панель шагов выбранной сборки: состав, порядок, параметры и сохранение. */
export function AssemblyStepsView({
    processors,
    steps,
    dirty,
    saving,
    onRemoveStep,
    onMoveStep,
    onUpdateStep,
    onRevert,
    onSave,
}: AssemblyStepsViewProps) {
    const [editingIndex, setEditingIndex] = useState<number | null>(null)

    const processorById = new Map(processors.map((processor) => [processor.processorId, processor]))
    const blockers: ConfigurationBlocker[] = computeBlockers(steps, processors)
    const hasAnyBlockers = blockers.length > 0
    const editingProcessor =
        editingIndex === null
            ? null
            : (processorById.get(steps[editingIndex]?.processorId ?? '') ?? null)
    const editingStep = editingIndex === null ? null : (steps[editingIndex] ?? null)

    return (
        <div className="flex h-full flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2 h-8">
                <span className="text-sm font-semibold">Шаги сборки</span>
                {dirty && (
                    <span className="text-xs font-medium text-amber-600 mt-0.5">
                        Есть несохранённые изменения
                    </span>
                )}
                <div className="ml-auto flex items-center gap-2">
                    {hasAnyBlockers && (
                        <span className="text-xs font-medium text-red-600 mt-0.5">
                            Нельзя сохранить: есть недопустимые параметры
                        </span>
                    )}
                    {dirty &&
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={!dirty || saving}
                            onClick={onRevert}
                        >
                            Отменить
                        </Button>
                    }
                    {dirty &&
                        <Button
                            type="button"
                            size="sm"
                            disabled={!dirty || saving || hasAnyBlockers}
                            onClick={onSave}
                        >
                            Сохранить
                        </Button>
                    }
                </div>
            </div>

            {steps.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-300 p-4 text-sm text-gray-500 italic">
                    Сборка не содержит шагов. Добавьте обработчик из списка слева.
                </div>
            ) : (
                <ol className="space-y-3">
                    {steps.map((step, stepIndex) => {
                        const processor = processorById.get(step.processorId)
                        const processorName = processor?.name ?? step.processorId
                        const Icon: LucideIcon = processorIcons[step.processorId] ?? SquareFunction
                        const stepBlockers = blockers.filter(
                            (blocker) => blocker.stepIndex === stepIndex,
                        )
                        const hasBlockers = stepBlockers.length > 0
                        return (
                            <li
                                key={`${step.processorId}-${stepIndex}`}
                                className={cn(
                                    'rounded-lg border p-3',
                                    hasBlockers
                                        ? 'border-red-300 bg-red-50'
                                        : 'border-gray-200 bg-white',
                                )}
                            >
                                <div className="mb-2 flex items-center gap-2">
                                    <span className="text-sm font-semibold text-gray-500 w-4">
                                        {stepIndex + 1}
                                    </span>
                                    <Icon aria-hidden="true" className="text-icon size-6 mr-0.5" />
                                    <span className="text-sm font-medium">{processorName}</span>
                                    {hasBlockers && (
                                        <span className="text-xs font-medium text-red-600">
                                            ⚠ Конфигурация заблокирована
                                        </span>
                                    )}
                                    <TooltipProvider>
                                        <div className="ml-auto flex items-center gap-1">
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <Button
                                                        type="button"
                                                        className="size-6"
                                                        variant="ghost"
                                                        aria-label="Поднять шаг"
                                                        disabled={stepIndex === 0}
                                                        onClick={() => onMoveStep(stepIndex, -1)}
                                                    >
                                                        <ChevronUp />
                                                    </Button>
                                                </TooltipTrigger>
                                                <TooltipContent>Поднять шаг</TooltipContent>
                                            </Tooltip>
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <Button
                                                        type="button"
                                                        className="size-6"
                                                        variant="ghost"
                                                        aria-label="Опустить шаг"
                                                        disabled={stepIndex === steps.length - 1}
                                                        onClick={() => onMoveStep(stepIndex, 1)}
                                                    >
                                                        <ChevronDown />
                                                    </Button>
                                                </TooltipTrigger>
                                                <TooltipContent>Опустить шаг</TooltipContent>
                                            </Tooltip>
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <Button
                                                        type="button"
                                                        className="size-6"
                                                        variant="ghost"
                                                        aria-label="Настроить параметры"
                                                        disabled={
                                                            !processor ||
                                                            !processor.hasParametersDlg
                                                        }
                                                        onClick={() => setEditingIndex(stepIndex)}
                                                    >
                                                        <Settings2 />
                                                    </Button>
                                                </TooltipTrigger>
                                                <TooltipContent>Настроить параметры</TooltipContent>
                                            </Tooltip>
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <Button
                                                        type="button"
                                                        className="size-6"
                                                        variant="ghost"
                                                        aria-label="Удалить шаг"
                                                        onClick={() => onRemoveStep(stepIndex)}
                                                    >
                                                        <Trash className="text-red-600" />
                                                    </Button>
                                                </TooltipTrigger>
                                                <TooltipContent>Удалить шаг</TooltipContent>
                                            </Tooltip>
                                        </div>
                                    </TooltipProvider>
                                </div>

                                {processor && processor.parameters.length > 0 ? (
                                    <div className="ml-7 space-y-1.5">
                                        {processor.parameters.map((param) => {
                                            const value = readParameterValue(
                                                step.parameters,
                                                param.key,
                                            )
                                            const blocker = stepBlockers.find(
                                                (entry) => entry.key === param.key,
                                            )
                                            return (
                                                <div
                                                    key={param.key}
                                                    className={cn(
                                                        'flex items-start gap-2 text-xs',
                                                        blocker && 'text-red-700',
                                                    )}
                                                >
                                                    <span className="min-w-[140px] font-medium">
                                                        {param.label}:
                                                    </span>
                                                    <span className="flex-1">
                                                        {formatParameterValue(value)}
                                                    </span>
                                                    {blocker && (
                                                        <span className="text-xs text-red-600">
                                                            (
                                                            {reasonText[blocker.reasonCode] ??
                                                                blocker.reasonCode}
                                                            )
                                                        </span>
                                                    )}
                                                </div>
                                            )
                                        })}
                                    </div>
                                ) : (
                                    <div className="ml-7 text-xs text-gray-500">
                                        Нет параметров
                                    </div>
                                )}
                            </li>
                        )
                    })}
                </ol>
            )}

            <DialogStepParameters
                open={editingIndex !== null}
                onOpenChange={(open) => {
                    if (!open) setEditingIndex(null)
                }}
                processor={editingProcessor}
                parameters={editingStep?.parameters ?? {}}
                onSubmit={(next) => {
                    if (editingIndex !== null && editingProcessor) {
                        onUpdateStep(editingIndex, normalizeStepParameters(editingProcessor, next))
                    }
                    setEditingIndex(null)
                }}
            />
        </div>
    )
}

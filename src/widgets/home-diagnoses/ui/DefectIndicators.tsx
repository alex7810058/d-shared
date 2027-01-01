import {Button} from '@/shared/ui/button'
import {DefectProbabilityIcon, DefectStrengthIcon} from '@/shared/ui/diagnostic-icons'
import {Popover, PopoverContent, PopoverTrigger} from '@/shared/ui/popover'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/shared/ui/tooltip'

import type {DiagnosisDefect} from '../model/diagnosis'

const format = (value: number | null) =>
    value === null ? '—' : new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 3}).format(value)

export function DefectIndicators({defect}: {defect: DiagnosisDefect}) {
    const probability = defect.probabilityLevel
    const missingData = defect.missingData ?? []
    const incomplete = defect.hasEnoughData === false
    const questionOnly = incomplete && !probability
    return (
        <TooltipProvider>
            <Tooltip>
                <Popover>
                    <TooltipTrigger asChild>
                        <PopoverTrigger asChild>
                            <Button
                                variant="ghost"
                                aria-label={`Показать вероятность и силу дефекта ${defect.name}${incomplete ? ', недостаточно данных для оценки дефекта' : ''}`}
                                className="h-8 shrink-0 gap-1 px-1"
                            >
                                <span className="relative">
                                    <DefectProbabilityIcon
                                        level={probability}
                                        insufficientData={questionOnly}
                                    />
                                    {incomplete && !questionOnly && (
                                        <sup
                                            aria-hidden="true"
                                            className="text-primary absolute -top-1 -right-1 text-xs leading-none"
                                        >
                                            ?
                                        </sup>
                                    )}
                                </span>
                                <DefectStrengthIcon
                                    level={defect.strengthLevel}
                                    name={defect.name}
                                />
                            </Button>
                        </PopoverTrigger>
                    </TooltipTrigger>
                    {(incomplete || missingData.length > 0) && (
                        <TooltipContent
                            side="bottom"
                            align="start"
                            className="max-h-80 max-w-md space-y-1 overflow-y-auto text-left whitespace-normal"
                        >
                            <p>
                                {incomplete
                                    ? 'Недостаточно данных для оценки дефекта.'
                                    : 'Есть нерассчитанные параметры.'}
                            </p>
                            {missingData.map((line) => (
                                <p key={line}>{line}</p>
                            ))}
                        </TooltipContent>
                    )}
                    <PopoverContent
                        side="bottom"
                        align="start"
                        className="max-h-80 w-auto max-w-md min-w-40 space-y-1 overflow-y-auto p-2 text-sm"
                    >
                        <div className="flex justify-between gap-4">
                            <span>Вероятность</span>
                            <span>
                                {defect.probability === null
                                    ? '—'
                                    : `${format(defect.probability)}%`}
                            </span>
                        </div>
                        <div className="flex justify-between gap-4">
                            <span>Сила</span>
                            <span>{format(defect.strength)}</span>
                        </div>
                        {incomplete && (
                            <>
                                <p className="font-medium">
                                    Недостаточно данных для оценки дефекта.
                                </p>
                                {missingData.map((line) => (
                                    <p key={line}>{line}</p>
                                ))}
                            </>
                        )}
                    </PopoverContent>
                </Popover>
            </Tooltip>
        </TooltipProvider>
    )
}

import {CheckCircle2, CircleHelp} from 'lucide-react'
import {useId, useRef, useState, type ComponentProps, type KeyboardEvent} from 'react'

import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'
import {SchemeDefectIcon, schemeDefectLabel} from '@/shared/ui/scheme-defect-icon'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/shared/ui/tooltip'

import {useEquipmentDiagnosticLevels} from '../hooks/useEquipmentDiagnosticLevels'

const number = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 3})
const date = new Intl.DateTimeFormat('ru-RU', {dateStyle: 'short', timeStyle: 'medium'})

type ButtonProps = ComponentProps<'button'>

/** Строка дерева с подсказкой для рабочего агрегата. */
export function EquipmentRowButton({
    diagnosticSourceId,
    ...props
}: ButtonProps & {diagnosticSourceId?: string}) {
    return diagnosticSourceId === undefined ? (
        <Button
            {...props}
            variant={null}
            size={null}
            className={cn(
                'justify-start rounded-none text-[length:inherit] font-normal whitespace-normal focus-visible:ring-0',
                props.className,
            )}
        />
    ) : (
        <EquipmentDiagnosticLevels {...props} sourceId={diagnosticSourceId} />
    )
}

function EquipmentDiagnosticLevels({
    sourceId,
    children,
    ...button
}: ButtonProps & {sourceId: string}) {
    const descriptionId = useId()
    const list = useRef<HTMLUListElement>(null)
    const [open, setOpen] = useState(false)
    const levels = useEquipmentDiagnosticLevels(sourceId)
    const hasWarning = levels && levels.probabilityLevel >= 2 && levels.strengthLevel > 0
    const StatusIcon = levels === null ? CircleHelp : CheckCircle2
    const label = hasWarning
        ? schemeDefectLabel(levels.probabilityLevel, levels.strengthLevel)
        : levels === null
          ? 'Нет данных о состоянии агрегата'
          : 'Нет предупреждения по последнему диагнозу'
    function scrollDetails(event: KeyboardEvent<HTMLButtonElement>) {
        button.onKeyDown?.(event)
        const el = list.current
        if (
            !open ||
            !el ||
            el.scrollHeight <= el.clientHeight ||
            event.defaultPrevented ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey ||
            (event.key !== 'PageDown' && event.key !== 'PageUp')
        )
            return
        event.preventDefault()
        el.scrollTop += event.key === 'PageDown' ? el.clientHeight : -el.clientHeight
    }
    return (
        <TooltipProvider delayDuration={250}>
            <Tooltip
                open={open}
                onOpenChange={setOpen}
                disableHoverableContent={levels === undefined}
            >
                <TooltipTrigger
                    {...button}
                    onKeyDown={scrollDetails}
                    aria-describedby={open ? undefined : descriptionId}
                >
                    <span id={descriptionId} className="sr-only">
                        {levels !== undefined && label}
                    </span>
                    <span className="size-6 shrink-0">
                        {levels === undefined ? null : hasWarning ? (
                            <SchemeDefectIcon
                                probability={levels.probabilityLevel}
                                strength={levels.strengthLevel}
                                showTitle={false}
                            />
                        ) : (
                            <StatusIcon
                                className={
                                    levels === null
                                        ? 'text-gray-40 size-6'
                                        : 'text-notify-icon size-6'
                                }
                                aria-label={label}
                            />
                        )}
                    </span>
                    {children}
                </TooltipTrigger>
                <TooltipContent
                    side="right"
                    sideOffset={6}
                    className="max-w-sm text-left text-pretty"
                >
                    {levels && (
                        <p className="font-medium">
                            Последний диагноз —{' '}
                            {date
                                .format(new Date(levels.latestPersistedDiagnosisTimestamp))
                                .replace(',', '')}
                        </p>
                    )}
                    <p>{levels === undefined ? 'Загрузка состояния…' : label}</p>
                    {levels && !hasWarning && (
                        <p>{schemeDefectLabel(levels.probabilityLevel, levels.strengthLevel)}</p>
                    )}
                    {levels && levels.contributingDefects.length > 0 && (
                        <ul
                            ref={list}
                            key={levels.diagnosisRunId}
                            className="mt-2 max-h-64 space-y-2 overflow-y-auto"
                        >
                            {levels.contributingDefects.map((defect, index) => (
                                <li key={index} className="wrap-anywhere">
                                    <p className="font-medium">{defect.name}</p>
                                    <p>
                                        Вероятность {number.format(defect.probabilityPercent)} %
                                        {defect.isMaxProbability && ' (макс.)'} · Сила{' '}
                                        {number.format(defect.strength)}
                                        {defect.isMaxStrength && ' (макс.)'}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    )}
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    )
}

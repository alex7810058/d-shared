import {CircleHelp} from 'lucide-react'

import {Button} from '@/shared/ui/button'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/shared/ui/tooltip'

import type {DiagnosisParameter} from '../model/diagnosis'
import {parameterIndicator} from '../utils/parameter-indicator'

export function DiagnosisParameterState({
    parameter,
    compact,
}: {
    parameter: DiagnosisParameter
    compact: boolean
}) {
    const {status, progress, label} = parameterIndicator(parameter)
    const color =
        status === 'exceeded'
            ? 'text-critical-icon'
            : status === 'within'
              ? 'text-notify-icon'
              : 'text-gray-400'
    const size = compact ? 'size-5' : 'size-6'
    const check = status === 'within' || (status === 'disabled' && parameter.state === 'normal')
    const description =
        progress === null || status !== 'within'
            ? label
            : `${label}; ${Math.round(progress * 100)}% от верхней уставки`
    return (
        <TooltipProvider>
            <Tooltip>
                <TooltipTrigger asChild>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className={`flex ${size}`}
                        aria-label={`Показать: ${label}`}
                    >
                        {status === 'unknown' ? (
                            <CircleHelp className={`${size} text-gray-400`} aria-label={label} />
                        ) : (
                            <svg
                                viewBox="0 0 24 24"
                                className={`block ${size} ${color}`}
                                aria-label={label}
                                data-progress={progress ?? undefined}
                                fill="none"
                            >
                                <circle
                                    cx="12"
                                    cy="12"
                                    r="10.5"
                                    stroke="currentColor"
                                    strokeWidth="1.5"
                                />
                                {progress !== null && (
                                    <>
                                        <circle
                                            cx="12"
                                            cy="12"
                                            r="9"
                                            stroke="currentColor"
                                            strokeWidth="3"
                                            opacity="0.12"
                                        />
                                        <circle
                                            cx="12"
                                            cy="12"
                                            r="9"
                                            pathLength="100"
                                            stroke="currentColor"
                                            strokeWidth="3"
                                            strokeDasharray={
                                                progress < 1 ? `${progress * 100} 100` : undefined
                                            }
                                            transform="translate(24 0) scale(-1 1) rotate(-90 12 12)"
                                        />
                                    </>
                                )}
                                <path
                                    d={check ? 'M7.5 12 10.5 15 16.5 9' : 'm8.5 8.5 7 7m0-7-7 7'}
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                />
                            </svg>
                        )}
                    </Button>
                </TooltipTrigger>
                <TooltipContent>{description}</TooltipContent>
            </Tooltip>
        </TooltipProvider>
    )
}

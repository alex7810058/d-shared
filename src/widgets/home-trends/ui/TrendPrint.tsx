import {FileSearch, Printer, Settings2} from 'lucide-react'
import {createPortal} from 'react-dom'

import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '@/shared/ui/dialog'
import {Tooltip, TooltipTrigger, TooltipProvider, TooltipContent} from '@/shared/ui/tooltip'

import {useTrendPrint, type Line, type TrendSnapshot} from '../hooks/useTrendPrint'
import {sheetArea} from '../model/trend-page'
import {TrendPageDialog} from './TrendPageDialog'

/** Печатает только график с легендой выбранных линий, без панелей приложения. */
export function TrendPrint({
    plot,
    rows,
    active,
}: {
    plot: HTMLElement | null
    rows: Line[]
    active: Line
}) {
    const controls = useTrendPrint(plot, rows, active)
    const {page, preview, printing} = controls
    const {width, height, innerHeight} = sheetArea(page)
    const margin = [page.top, page.right, page.bottom, page.left]
        .map((value) => value + 'mm')
        .join(' ')
    const actions = [
        ['Предварительный просмотр печати', FileSearch, controls.showPreview],
        ['Печать', Printer, controls.print],
        ['Настроить печать', Settings2, controls.showSetup],
    ] as const
    function content({image, rows, active}: TrendSnapshot, print: boolean) {
        return (
            <>
                <h2 className="mb-1 text-base font-semibold">Тренды</h2>
                <p className="mb-2 text-sm wrap-anywhere">
                    {active.label}
                    {active.unit && ' · ' + active.unit}
                    {active.upperLimit != null &&
                        ' · Верхняя уставка — ' +
                            active.upperLimit.toLocaleString('ru-RU', {
                                maximumSignificantDigits: 7,
                            })}
                </p>
                <img
                    className="mx-auto w-full object-contain"
                    style={{maxHeight: innerHeight * 0.68 + 'mm'}}
                    src={image}
                    alt="График трендов"
                    onLoad={print ? controls.printReady : undefined}
                    onError={print ? controls.failed : undefined}
                />
                <ul className="mt-2 grid gap-1 text-xs">
                    {rows.map((row) => (
                        <li
                            key={row.key}
                            className="flex break-inside-avoid items-center gap-2 wrap-anywhere"
                        >
                            <svg aria-hidden="true" width="36" height="4" className="shrink-0">
                                <line
                                    x2="36"
                                    y1="2"
                                    y2="2"
                                    strokeWidth="2"
                                    stroke={row.source.color}
                                    strokeDasharray={
                                        row.smoothed ||
                                        row.forecast ||
                                        row.source.stroke === 'dashed'
                                            ? '6 3'
                                            : row.source.stroke === 'dotted'
                                              ? '2 3'
                                              : Array.isArray(row.source.stroke)
                                                ? row.source.stroke.join(' ')
                                                : undefined
                                    }
                                />
                            </svg>
                            {row.label}
                            {row.unit && ' · ' + row.unit}
                        </li>
                    ))}
                </ul>
            </>
        )
    }
    return (
        <div className="flex items-start gap-1">
            <TooltipProvider>
                {actions.map(([label, Icon, action]) => (
                    <Tooltip key={label}>
                        <TooltipTrigger asChild>
                            <Button
                                type="button"
                                variant="outline"
                                size="icon-sm"
                                aria-label={label}
                                onClick={action}
                            >
                                <Icon aria-hidden="true" />
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent>{label}</TooltipContent>
                    </Tooltip>
                ))}
            </TooltipProvider>
            {controls.setup && (
                <TrendPageDialog
                    page={page}
                    onSave={controls.savePage}
                    onClose={controls.closeSetup}
                />
            )}
            {preview && (
                <Dialog
                    open
                    onOpenChange={(open) => {
                        if (!open) controls.closePreview()
                    }}
                >
                    <DialogContent className="max-h-[95vh] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-[95vw]">
                        <DialogHeader>
                            <DialogTitle>Предварительный просмотр печати</DialogTitle>
                            <DialogDescription>
                                {page.size} · {width} × {height} мм
                            </DialogDescription>
                        </DialogHeader>
                        <div className="bg-gray-10 min-h-0 overflow-auto rounded p-3">
                            <article
                                className="mx-auto bg-white text-black shadow-sm"
                                style={{
                                    width: width + 'mm',
                                    minHeight: height + 'mm',
                                    padding: margin,
                                }}
                            >
                                {content(preview, false)}
                            </article>
                        </div>
                        <DialogFooter>
                            <Button type="button" onClick={controls.print}>
                                <Printer />
                                Печать
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}
            {printing &&
                createPortal(
                    <article data-trend-print="" className="hidden bg-white text-black print:block">
                        <style>{`@page {size: ${width}mm ${height}mm; margin: ${margin}}`}</style>
                        {content(printing, true)}
                    </article>,
                    document.body,
                )}
        </div>
    )
}

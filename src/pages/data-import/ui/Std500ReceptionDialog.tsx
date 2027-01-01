import {z} from 'zod'

import {defaultHierarchy, useHierarchyNames} from '@/entities/application-settings'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'

import type {acquireStd500Route} from '../api/std500-route-acquisition'

type Report = Awaited<ReturnType<typeof acquireStd500Route>>

const pointSchema = z.object({
    aggregateName: z.string().nullish(),
    pointName: z.string().nullish(),
    fulcrumNo: z.number().nullish(),
    direction: z.string().nullish(),
    timestamp: z.string().nullish(),
    rms: z.number().nullish(),
    plannedMode: z.string().nullish(),
    mode: z.string().nullish(),
    modeMatchesPlan: z.boolean().nullish(),
    plannedUnits: z.string().nullish(),
    actualUnits: z.string().nullish(),
    unitsMatchPlan: z.boolean().nullish(),
})

const directions: Record<string, string> = {
    Vert: 'Вертикальное',
    Horz: 'Горизонтальное',
    Axial: 'Осевое',
}
const modes: Record<string, string> = {Ordinary: 'Обычный', Rounded: 'Огибающая'}
const quantities: Record<string, string> = {Speed: 'Скорость', Accel: 'Ускорение'}

function label(value: string | null | undefined, names: Record<string, string>) {
    return value ? (names[value] ?? value) : 'Не указано'
}

function Comparison({
    planned,
    actual,
    matches,
    names,
}: {
    planned?: string | null
    actual?: string | null
    matches?: boolean | null
    names: Record<string, string>
}) {
    return (
        <>
            <div>План: {label(planned, names)}</div>
            <div>Факт: {label(actual, names)}</div>
            {matches === false && <strong className="text-destructive">Не совпадает</strong>}
        </>
    )
}

export function Std500ReceptionDialog({
    report,
    onClose,
    onCloseAutoFocus,
}: {
    report: Report | null
    onClose: () => void
    onCloseAutoFocus: (event: Event) => void
}) {
    const {unit} = useHierarchyNames()
    const points = report?.deviceReport?.points?.map((point) => {
        const parsed = pointSchema.safeParse(point)
        return parsed.success ? parsed.data : {}
    })
    return (
        <Dialog
            open={!!report}
            onOpenChange={(open) => {
                if (!open) onClose()
            }}
        >
            <DialogContent
                className="max-h-[90vh] grid-rows-[auto_minmax(0,1fr)] sm:max-w-6xl"
                onCloseAutoFocus={onCloseAutoFocus}
            >
                <DialogHeader>
                    <DialogTitle>Полученные данные СТД-500</DialogTitle>
                    <DialogDescription>Измерения, полученные при чтении СТД-500.</DialogDescription>
                </DialogHeader>
                <div className="min-h-0 min-w-0 overflow-auto">
                    {points?.length ? (
                        <table className="w-full text-left text-sm">
                            <thead>
                                <tr>
                                    <th
                                        className="p-2"
                                        aria-label={unit.trim() ? undefined : defaultHierarchy.unit}
                                    >
                                        {unit}
                                    </th>
                                    <th className="p-2">Точка</th>
                                    <th className="p-2">Опора</th>
                                    <th className="p-2">Направление</th>
                                    <th className="p-2">Время</th>
                                    <th className="p-2">RMS</th>
                                    <th className="p-2">Режим</th>
                                    <th className="p-2">Величина</th>
                                </tr>
                            </thead>
                            <tbody>
                                {points.map((point, index) => (
                                    <tr key={index} className="border-t align-top">
                                        <td className="p-2">
                                            {point.aggregateName ?? 'Не указано'}
                                        </td>
                                        <td className="p-2">{point.pointName ?? 'Не указана'}</td>
                                        <td className="p-2">{point.fulcrumNo ?? 'Не указана'}</td>
                                        <td className="p-2">
                                            {label(point.direction, directions)}
                                        </td>
                                        <td className="p-2">{point.timestamp ?? 'Не указано'}</td>
                                        <td className="p-2">{point.rms ?? 'Не указано'}</td>
                                        <td className="p-2">
                                            <Comparison
                                                planned={point.plannedMode}
                                                actual={point.mode}
                                                matches={point.modeMatchesPlan}
                                                names={modes}
                                            />
                                        </td>
                                        <td className="p-2">
                                            <Comparison
                                                planned={point.plannedUnits}
                                                actual={point.actualUnits}
                                                matches={point.unitsMatchPlan}
                                                names={quantities}
                                            />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : (
                        <p>Список измерений недоступен.</p>
                    )}
                    <h3 className="mt-6 mb-2 font-medium">Технический отчёт (JSON)</h3>
                    <pre className="bg-muted overflow-auto rounded-md p-3 text-xs">
                        {JSON.stringify(report?.rawResponse, null, 2)}
                    </pre>
                </div>
            </DialogContent>
        </Dialog>
    )
}

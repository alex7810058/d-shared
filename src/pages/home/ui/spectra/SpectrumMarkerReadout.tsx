import {useSpectrumLabelStyles} from '../../hooks/useSpectrumAppearance'

export function SpectrumMarkerReadout({
    label,
    side,
    point,
    active,
}: {
    label: string
    side: string
    point: {x: string; y?: string; detail?: string}
    active: boolean
}) {
    const styles = useSpectrumLabelStyles()
    const style = active ? styles?.active : styles?.inactive
    const labelClass = style ? undefined : 'font-medium'
    const fieldClass = `border-gray-10 flex items-center gap-2 rounded border px-2 ${style ? '' : 'bg-white'}`
    return (
        <output
            aria-label={label}
            aria-live="off"
            data-active={active}
            style={style}
            className="data-[active=true]:border-blue-80 data-[active=true]:bg-blue-10 flex flex-wrap items-center gap-2 rounded border px-2 py-1"
        >
            <span className="flex items-center gap-2">
                <span className={labelClass} style={styles?.inactive}>
                    {side}
                </span>
                {active && <span className={style ? undefined : 'text-blue-80'}>Активный</span>}
            </span>
            <span className={fieldClass}>
                <span className={labelClass}>X</span> {point.x}
            </span>
            {point.y !== undefined && (
                <span className={fieldClass}>
                    <span className={labelClass}>Y</span> {point.y}
                </span>
            )}
            {point.detail && (
                <span className={style ? undefined : 'text-ink-muted'}>{point.detail}</span>
            )}
        </output>
    )
}

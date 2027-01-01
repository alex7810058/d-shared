import {
    type SpectraEntry,
    describeAcousticDirection,
    getSpectrumRotationFrequencyHz,
} from '@/features/measurement-selection'

import {useSpectrumLabelStyles} from '../../hooks/useSpectrumAppearance'

const frequencyNumber = new Intl.NumberFormat('ru-RU', {
    maximumSignificantDigits: 12,
    useGrouping: false,
})

/** Показывает сведения об активной записи над акустическим графиком. */
export function SpectrumHeading({entry}: {entry: SpectraEntry}) {
    const frequency = getSpectrumRotationFrequencyHz(entry)
    const labelStyle = useSpectrumLabelStyles()?.heading
    return (
        <figcaption className="font-ui text-ink flex flex-wrap items-center gap-x-3 gap-y-1 px-1">
            <span className="text-xl leading-6 font-semibold">
                {entry.acsType === 2 ? 'Сигнал' : 'Спектр'}
            </span>
            <span
                className="bg-blue-10 text-blue-80 rounded px-2 py-0.5 text-xs leading-[15px]"
                style={labelStyle}
            >
                Опора {entry.pointNo} · {describeAcousticDirection(entry)}
            </span>
            {frequency !== undefined && (
                <span className="text-gray-60 text-xs" style={labelStyle}>
                    F₀ {frequencyNumber.format(frequency)} Гц
                </span>
            )}
        </figcaption>
    )
}

const probabilityLabels = ['не выше порога', 'низкая', 'средняя', 'высокая']
const strengthLabels = ['не выше порога', 'слабая', 'средняя', 'сильная']

/** Уровни вероятности и силы для схемы и дерева агрегатов. */
export function schemeDefectLabel(probability: number, strength: number) {
    return `Вероятность: ${probabilityLabels[probability]}; сила: ${strengthLabels[strength]}`
}

/** Значок диагностики: форма обозначает вероятность, цвет — силу. */
export function SchemeDefectIcon({
    probability,
    strength,
    showTitle = true,
}: {
    probability: number | null | undefined
    strength: number | null | undefined
    showTitle?: boolean
}) {
    if (
        (probability !== 2 && probability !== 3) ||
        strength == null ||
        strength < 1 ||
        strength > 3
    )
        return null
    const color =
        strength === 1
            ? 'text-notify-icon'
            : strength === 2
              ? 'text-warning-icon'
              : 'text-critical-icon'
    const label = schemeDefectLabel(probability, strength)
    return (
        <svg
            viewBox="0 0 24 24"
            className={`size-6 shrink-0 ${color}`}
            fill="currentColor"
            aria-label={label}
        >
            {showTitle && <title>{label}</title>}
            {probability === 2 ? (
                <>
                    <circle cx="12" cy="12" r="10" />
                    <path
                        d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2-3 4m0 3h.01"
                        fill="none"
                        stroke="white"
                        strokeWidth="2"
                        strokeLinecap="round"
                    />
                </>
            ) : (
                <path
                    transform="translate(2.46555 3.9925)"
                    fillRule="evenodd"
                    d="M7.80328 .99793C8.57361-.33264 10.49486-.33264 11.26519 .99793L18.79644 14.00574C19.56837 15.33907 18.60566 17.00769 17.06499 17.00769H2.00347C.46283 17.00769-.49985 15.33906 .27203 14.00574L7.80328 .99793ZM8.53472 12.00769V14.00769H10.53472V12.00769H8.53472ZM8.53472 5.00769V10.00769H10.53472V5.00769H8.53472Z"
                />
            )}
        </svg>
    )
}

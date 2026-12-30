import {CheckCircle2, CircleHelp} from 'lucide-react'

type Level = 0 | 1 | 2 | 3 | null | undefined

/** Значок вероятности наличия дефекта; цвет не зависит от силы дефекта. */
export function DefectProbabilityIcon({
    level,
    insufficientData = false,
}: {
    level: Level
    insufficientData?: boolean
}) {
    const description =
        level == null
            ? 'уровень не определён'
            : level === 0
              ? 'уровень отсутствует'
              : level === 1
                ? 'низкий уровень'
                : level === 2
                  ? 'средний уровень'
                  : 'высокий уровень'
    const label = insufficientData
        ? 'Недостаточно данных для оценки дефекта'
        : `Вероятность: ${description}`
    const Icon = insufficientData || level == null ? CircleHelp : CheckCircle2
    const color = insufficientData
        ? 'text-primary'
        : level == null
          ? 'text-gray-400'
          : level === 0
            ? 'text-green-600'
            : level === 3
              ? 'text-critical-icon'
              : 'text-probability-warning-icon'
    if (!insufficientData && level != null && level > 0)
        return (
            <svg
                viewBox="0 0 24 24"
                className={`size-6 ${color}`}
                aria-label={label}
                fill="currentColor"
            >
                <title>{label}</title>
                {/* Figma 06.11.2026: ProbabilityIcon → StatusIcon, вектор 0:1494. */}
                <path
                    transform="translate(2.46555 3.9925)"
                    fillRule="evenodd"
                    d="M7.80328 .99793C8.57361-.33264 10.49486-.33264 11.26519 .99793L18.79644 14.00574C19.56837 15.33907 18.60566 17.00769 17.06499 17.00769H2.00347C.46283 17.00769-.49985 15.33906 .27203 14.00574L7.80328 .99793ZM8.53472 12.00769V14.00769H10.53472V12.00769H8.53472ZM8.53472 5.00769V10.00769H10.53472V5.00769H8.53472Z"
                />
            </svg>
        )
    return (
        <Icon className={`size-6 ${color}`} aria-label={label}>
            <title>{label}</title>
        </Icon>
    )
}

/** Шкала силы дефекта: 0 — отсутствует, 1 — слабая, 2 — средняя, 3 — сильная; неизвестная — серая. */
export function DefectStrengthIcon({level, name}: {level: Level; name: string}) {
    const description =
        level == null ? 'Нет данных' : ['отсутствует', 'слабая', 'средняя', 'сильная'][level]
    return (
        <span
            className="flex h-5 w-1.5 flex-col-reverse gap-px overflow-hidden rounded-full"
            title={`Сила дефекта: ${description}`}
        >
            <meter
                aria-label={`Сила дефекта ${name}`}
                min={0}
                max={3}
                value={level ?? 0}
                aria-valuetext={level == null ? 'Нет данных' : `Уровень ${level} из 3`}
                className="sr-only"
            />
            {[1, 2, 3].map((segment) => (
                <span
                    key={segment}
                    aria-hidden="true"
                    className={`flex-1 ${level != null && segment <= level ? (level === 3 ? 'bg-red-600' : 'bg-amber-500') : level === 0 && segment === 1 ? 'bg-green-600' : 'bg-gray-300'}`}
                />
            ))}
        </span>
    )
}

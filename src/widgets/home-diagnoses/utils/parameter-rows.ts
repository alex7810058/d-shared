import type {DiagnosisParameter} from '../model/diagnosis'

const byName = new Intl.Collator('ru-RU', {sensitivity: 'accent'})

/** Сортирует параметры по именам без учёта регистра, сохраняя исходный порядок одноимённых строк. */
export function sortParametersByName(parameters: DiagnosisParameter[]) {
    return [...parameters].sort((a, b) =>
        byName.compare(a.source?.processorName ?? a.name, b.source?.processorName ?? b.name),
    )
}

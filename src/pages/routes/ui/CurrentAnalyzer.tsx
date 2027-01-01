import {useActiveAnalyzer} from '@/features/active-analyzer'

export function CurrentAnalyzer() {
    const [analyzer] = useActiveAnalyzer()
    return (
        <p className="text-ink-muted text-sm">
            {analyzer ? `Выбранный прибор — ${analyzer.name}` : 'Прибор не выбран'}
        </p>
    )
}

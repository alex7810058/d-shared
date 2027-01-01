import {Checkbox} from '@/shared/ui/checkbox'

export function ReceptionOptions({source}: {source: 'device' | 'files'}) {
    return (
        <aside className="bg-surface min-w-0 rounded p-4" aria-label="Условия приёма">
            <div className="space-y-4">
                <label htmlFor="receive-with-route" className="flex items-center gap-3 text-sm">
                    <Checkbox
                        id="receive-with-route"
                        disabled
                        checked={source === 'device'}
                        aria-label="Приём с маршрутом"
                    />
                    <span>Приём с маршрутом</span>
                </label>
                {[
                    'Автораспаковка',
                    'Сохранить в файле',
                    'Интерактивность',
                    'Пошаговая распаковка',
                ].map((label) => (
                    <label key={label} className="text-ink-muted flex items-center gap-3 text-sm">
                        <Checkbox disabled checked={false} aria-label={label} />
                        <span>{label}</span>
                        <span className="ml-auto text-xs">Не подключено</span>
                    </label>
                ))}
            </div>
            <p className="text-ink-muted mt-5 text-xs leading-5">
                {source === 'device'
                    ? 'Точки проверяются по маршруту и его привязке к прибору.'
                    : 'Для файлов нужен адаптер формата выбранной модели.'}{' '}
                В этом режиме измерения доступны только для просмотра.
            </p>
        </aside>
    )
}

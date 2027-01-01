import {Button} from '@/shared/ui/button'

import type {useReception} from '../hooks/useReception'

export function ReceptionActions({reception}: {reception: ReturnType<typeof useReception>}) {
    return (
        <div className="flex flex-wrap gap-1" aria-label="Действия с принятыми данными">
            <Button
                size="sm"
                variant="outline"
                disabled={!reception.report}
                onClick={reception.toggleDetails}
                aria-expanded={reception.showDetails}
            >
                Просмотр
            </Button>
            <Button size="sm" variant="outline" disabled title="Распаковка ещё не подключена">
                Распаковка
            </Button>
            <Button
                size="sm"
                disabled
                aria-label="Сохранить измерения"
                title="Запись принятых измерений ещё не подключена"
            >
                Сохранить
            </Button>
        </div>
    )
}

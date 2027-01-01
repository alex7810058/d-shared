import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'

import type {useSchemeDiagnosis} from '../hooks/useSchemeDiagnosis'

export function SchemePlacementStatus({model}: {model: ReturnType<typeof useSchemeDiagnosis>}) {
    return model.pending ? (
        <DataState tone="loading" title="Определяем положение значков на схеме" />
    ) : model.error ? (
        <DataState
            title="Не удалось загрузить данные для размещения значков"
            action={
                <Button variant="outline" onClick={model.retry}>
                    Повторить
                </Button>
            }
        />
    ) : null
}

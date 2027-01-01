import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'

import type {useRouteEditor} from '../hooks/useRouteEditor'

/** Показывает состояние черновика, предупреждения и результат сохранения маршрута. */
export function RouteEditorMessages({model}: {model: ReturnType<typeof useRouteEditor>}) {
    return (
        <>
            {model.uncertain && (
                <div className="mt-4">
                    <DataState
                        tone="partial"
                        title="Проверьте результат сохранения"
                        action={
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={model.saving}
                                onClick={model.reloadWithConfirmation}
                            >
                                Загрузить сохранённую версию
                            </Button>
                        }
                    >
                        Повторное сохранение доступно после проверки сохранённой версии. Изменения
                        остались в редакторе.
                    </DataState>
                </div>
            )}
        </>
    )
}

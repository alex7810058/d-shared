import {Button} from '@/shared/ui/button'

/** Выводит общие кнопки сохранения в шапке редактора маршрута. */
export function RouteSaveActions({
    canSave,
    canCancel,
    save,
    cancel,
    formId,
    validationId,
    saveLabel = 'Сохранить',
}: {
    canSave: boolean
    canCancel: boolean
    save?: () => void
    cancel?: () => void
    formId?: string
    validationId?: string
    saveLabel?: string
}) {
    return (
        <>
            <Button
                type={formId && !cancel ? 'reset' : 'button'}
                form={formId}
                variant="outline"
                size="sm"
                className="rounded-sm"
                aria-label="Отменить изменения"
                disabled={!canCancel}
                onClick={cancel}
            >
                Отмена
            </Button>
            <Button
                type={formId ? 'submit' : 'button'}
                form={formId}
                size="sm"
                className="rounded-sm"
                aria-describedby={validationId}
                disabled={!canSave}
                onClick={save}
            >
                {saveLabel}
            </Button>
        </>
    )
}

import {LoaderCircle} from 'lucide-react'
import {createElement} from 'react'
import {toast} from 'sonner'

import {DiagnosisCancelledError} from '../api/diagnosis-errors'
import {cancelDiagnosis} from '../api/diagnosis-launch-control'
import type {DiagnosisProgress, DiagnosisProgressKey} from '../api/diagnosis-launch-repository'
import {DiagnosisProgressTitle, DiagnosisProgressToast} from '../ui/DiagnosisProgressToast'

/** Уведомление остаётся общим для подготовки, расчёта и результата по агрегату. */
export function diagnosisToastId(uid: number) {
    return `diagnosis-progress:${uid}`
}

function show(
    uid: number,
    progress: DiagnosisProgress | null,
    message?: string,
    onCancel?: () => void,
    note?: string,
) {
    toast.loading(createElement(DiagnosisProgressTitle, {onCancel}), {
        classNames: {content: 'min-w-0 flex-1', icon: 'self-start mt-1.5!'},
        id: diagnosisToastId(uid),
        icon: createElement(LoaderCircle, {className: 'size-5 animate-spin'}),
        description: createElement(DiagnosisProgressToast, {progress, message, note}),
    })
}

/** Показывает ожидание до первого запроса дат, истории или проверки готовности. */
export function showDiagnosisPreparation(uid: number) {
    show(uid, null, 'Подготовка диагностирования')
}

/** Обновляет окно прогресса и связывает отмену только с текущим запуском. */
export function createDiagnosisNotification(uid: number, signal: AbortSignal) {
    let active: DiagnosisProgressKey | undefined
    let progress: DiagnosisProgress | null = null
    let lockedMessage: string | undefined
    let note: string | undefined
    let cancelling = false
    let finishCancellation!: (reason: DiagnosisCancelledError) => void
    const cancelled = new Promise<never>((_, reject) => {
        finishCancellation = reject
    })

    function render() {
        if (signal.aborted) return
        const message = lockedMessage ?? (cancelling ? 'Запрашиваем отмену…' : undefined)
        const canCancel =
            active && !message && progress?.status === 'Running' && !progress.isTerminal
        show(uid, progress, message, canCancel ? () => void cancel() : undefined, note)
    }

    async function cancel() {
        if (signal.aborted || !active || lockedMessage || cancelling) return
        const key = active
        cancelling = true
        note = undefined
        render()
        try {
            const status = await cancelDiagnosis(key, signal)
            if (signal.aborted || active !== key) return
            if (status === 'NotFound') {
                note = 'Сервер не нашёл запуск. Отмена не подтверждена.'
            } else if (status === 'WriteStarted')
                lockedMessage ??= 'Запись началась. Ожидаем результат.'
            else if (status === 'AlreadyCompleted')
                lockedMessage = 'Расчёт уже завершён. Проверяем результат.'
            else {
                finishCancellation(
                    new DiagnosisCancelledError(
                        key.confirmedPreprocessing ? 'Обработанные измерения сохранены.' : '',
                    ),
                )
                return
            }
        } catch {
            if (signal.aborted || active !== key) return
            note = 'Не удалось подтвердить отмену диагностирования'
        }
        cancelling = false
        render()
    }

    return {
        untilCancelled<T>(operation: Promise<T>) {
            return Promise.race([operation, cancelled])
        },
        warning(text: string) {
            note = text
            render()
        },
        start(key: DiagnosisProgressKey) {
            active = key
            progress = null
            lockedMessage = undefined
            cancelling = false
            render()
        },
        update(value: DiagnosisProgress | null) {
            progress = value
            if (value?.stage === 'persist.begin')
                lockedMessage ??= 'Запись началась. Ожидаем результат.'
            if (
                value?.stage === 'persist.end' ||
                value?.stage === 'reply.begin' ||
                value?.isTerminal
            )
                lockedMessage = 'Проверяем результат диагностирования'
            render()
        },
        verifying() {
            active = undefined
            lockedMessage = 'Проверяем сохранение диагноза'
            render()
        },
    }
}

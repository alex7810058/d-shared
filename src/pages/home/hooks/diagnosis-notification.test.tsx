import {act, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {Toaster} from '@/shared/ui/sonner'

import {cancelDiagnosis} from '../api/diagnosis-launch-control'
import {createDiagnosisNotification} from './diagnosis-notification'

vi.mock('../api/diagnosis-launch-control')

const key = {
    uid: 8,
    diagnosticRouteId: 7001,
    date: '2026-12-26T15:40:00Z',
    progressId: '32c768f2-caf4-4d7e-b1d7-78327fbe059e',
}
const running = {
    found: true,
    status: 'Running',
    contractVersion: 'dies-diagnostic-runtime-progress.v2',
}

afterEach(() => {
    toast.dismiss()
})

test.each(['persist.begin', 'persist.end', 'reply.begin'])(
    'после %s потеря ответа отмены не возвращает кнопку',
    async (stage) => {
        let fail!: () => void
        vi.mocked(cancelDiagnosis).mockImplementationOnce(
            () =>
                new Promise<never>((_, reject) => {
                    fail = () => reject(new Error('timeout'))
                }),
        )
        const user = userEvent.setup()
        render(<Toaster />)
        const notice = createDiagnosisNotification(key.uid, new AbortController().signal)
        notice.start(key)
        notice.update(running)
        await user.click(await screen.findByRole('button', {name: 'Отменить'}))
        await act(async () => {
            notice.update({...running, stage})
            fail()
        })
        expect(await screen.findByText(/Не удалось подтвердить отмену/)).toBeInTheDocument()
        notice.update(running)
        await waitFor(() =>
            expect(
                screen.getByText(/Запись началась|Проверяем результат диагностирования/),
            ).toBeInTheDocument(),
        )
        expect(screen.queryByRole('button', {name: 'Отменить'})).not.toBeInTheDocument()
    },
)

test('отмена находится в строке заголовка и доступна при предупреждении', async () => {
    render(<Toaster />)
    const notice = createDiagnosisNotification(key.uid, new AbortController().signal)
    notice.start(key)
    notice.update(running)
    notice.warning('Восстановлен предыдущий расчёт')
    const cancel = await screen.findByRole('button', {name: 'Отменить'})
    expect(cancel.closest('[data-title]')).toHaveTextContent('Диагноз ставится…')
    expect(cancel.closest('[data-sonner-toast]')).toHaveTextContent(
        'Восстановлен предыдущий расчёт',
    )
    expect(screen.getAllByText('Диагноз ставится…')).toHaveLength(1)
})

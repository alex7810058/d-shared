import type {useStd510Reception} from '../hooks/useStd510Reception'
import {ReceivedDataDialog} from './ReceivedDataDialog'

export function Std510ReceptionDialog({
    reception,
    routeName,
}: {
    reception: ReturnType<typeof useStd510Reception>
    routeName: string | undefined
}) {
    const {snapshot, busy, save, close} = reception
    const hasMeasurements = !!(
        snapshot && snapshot.expectedSignalCount + snapshot.expectedScalarCount
    )
    return (
        <ReceivedDataDialog
            title="Полученные данные СТД-510"
            routeName={routeName}
            open={!!snapshot}
            busy={busy}
            canSave={snapshot?.canSave === true}
            onClose={close}
            onSave={save}
        >
            {snapshot && (
                <div className="space-y-3 text-sm">
                    <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 tabular-nums">
                        <dt>Сигналов по плану сохранения</dt>
                        <dd>{snapshot.expectedSignalCount}</dd>
                        <dt>Скалярных значений по плану сохранения</dt>
                        <dd>{snapshot.expectedScalarCount}</dd>
                    </dl>
                    <p>
                        {!snapshot.configuredAcquisitionComplete
                            ? 'Получены данные не по всем настроенным измерениям.'
                            : hasMeasurements
                              ? 'Все настроенные измерения получены.'
                              : 'По выбранному маршруту нет измерений для сохранения.'}
                    </p>
                    {snapshot.configuredAcquisitionComplete &&
                        snapshot.partialNativeAcquisition && (
                            <p className="text-ink-muted">Прибор вернул частичный снимок.</p>
                        )}
                </div>
            )}
        </ReceivedDataDialog>
    )
}

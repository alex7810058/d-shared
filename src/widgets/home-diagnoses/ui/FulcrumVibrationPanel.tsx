import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'

import type {useDiagnosis} from '../hooks/useDiagnosis'
import {useDiagnosisScheme} from '../hooks/useDiagnosisScheme'
import {useFulcrumVibrationResults} from '../hooks/useFulcrumVibrationResults'
import {blockSpeedScale, vibrationReference} from '../utils/fulcrum-vibration'
import {FulcrumVibrationValues} from './FulcrumVibrationValues'

export function FulcrumVibrationPanel({
    uid,
    measurements,
}: {
    uid: number
    measurements: ReturnType<typeof useDiagnosis>['measurements']
}) {
    const {query: scheme} = useDiagnosisScheme(uid)
    const dates = measurements.data ?? []
    const {runs, scale, pending, failed} = useFulcrumVibrationResults(uid, dates)
    if (measurements.isPending) return <DataState tone="loading" title="Загрузка виброскорости" />
    if (measurements.isError)
        return <DataState tone="error" title="Не удалось загрузить историю виброскорости" />
    if (!dates.length) return <DataState title="Измерения не найдены" />
    const limits = blockSpeedScale(
        scheme.data?.configurationRows,
        uid,
        vibrationReference(runs)?.fulcrums,
    )
    return (
        <div className="space-y-2">
            {(scheme.isPending || pending) && (
                <DataState tone="loading" title="Загружаются данные виброскорости" />
            )}
            {scheme.isError && <DataState tone="partial" title="Список опор агрегата недоступен" />}
            {failed && (
                <DataState
                    tone="partial"
                    title="За некоторые даты данные виброскорости недоступны"
                />
            )}
            {scale.isLoading && (
                <DataState tone="loading" title="Загрузка пределов виброскорости" />
            )}
            {scale.isError && (
                <DataState
                    tone="partial"
                    title="Не удалось загрузить пределы виброскорости"
                    action={
                        <Button variant="outline" onClick={() => void scale.refetch()}>
                            Повторить
                        </Button>
                    }
                />
            )}
            <FulcrumVibrationValues
                runs={runs}
                fulcrums={scheme.data?.fulcrums.map((f) => f.number) ?? []}
                maximums={scale.isPending ? undefined : {...scale.data, ...limits}}
            />
        </div>
    )
}

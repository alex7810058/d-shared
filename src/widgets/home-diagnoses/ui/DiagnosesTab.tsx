import {Button} from '@/shared/ui/button'

import type {useDiagnosisComparison} from '../hooks/useDiagnosisComparison'
import type {SchemeSpectra} from '../hooks/useSchemeSpectra'
import type {DiagnosisRun} from '../model/diagnosis'
import {DiagnosisPanel} from './DiagnosisPanel'

export function DiagnosesTab({
    uid,
    comparison,
    revision,
    completedRun,
    calculating,
    schemeBottom,
    onSchemeBottomChange,
    spectra,
}: {
    uid: number
    comparison: ReturnType<typeof useDiagnosisComparison>
    revision: number
    completedRun: DiagnosisRun | null
    calculating?: boolean
    schemeBottom: boolean
    onSchemeBottomChange: (value: boolean) => void
    spectra?: SchemeSpectra
}) {
    return (
        <>
            {comparison.pair.length === 2 && (
                <div className="bg-[#f9fafb] px-8 pt-6 pb-8">
                    <div className="mb-3 flex justify-end">
                        <Button variant="outline" size="sm" onClick={comparison.finish}>
                            Завершить сравнение
                        </Button>
                    </div>
                    <div className="grid grid-cols-2 items-start gap-6 rounded-xl bg-white px-8 py-[16px] [@media(max-width:1100px)]:grid-cols-1 [@media(max-width:1100px)]:p-[16px]">
                        {comparison.pair.map((run) => (
                            <section
                                key={run.id}
                                aria-label={`Сравниваемый диагноз № ${run.id}`}
                                className="min-w-0"
                            >
                                <DiagnosisPanel uid={uid} run={run} />
                            </section>
                        ))}
                    </div>
                </div>
            )}
            <div hidden={comparison.pair.length === 2}>
                <DiagnosisPanel
                    key={uid}
                    revision={revision}
                    calculating={calculating}
                    uid={uid}
                    initialRun={completedRun ?? undefined}
                    schemeBottom={schemeBottom}
                    onSchemeBottomChange={onSchemeBottomChange}
                    spectra={spectra}
                />
            </div>
        </>
    )
}

import {DataState} from '@/shared/ui/data-state'
import {DiagnosisBlocks} from '@/widgets/home-diagnoses'

import type {ArchivedDiagnosis} from '../model/archive'

export function ArchivedDiagnosisDetails({diagnosis}: {diagnosis: ArchivedDiagnosis}) {
    return (
        <div className="space-y-3">
            {diagnosis.partial && (
                <DataState tone="partial" title="Архивный диагноз содержит неполные данные" />
            )}
            {diagnosis.blocks.length > 0 && (
                <DiagnosisBlocks blocks={diagnosis.blocks} blankMissingValues />
            )}
            {!diagnosis.blocks.length && <DataState title="Сохранённых блоков и дефектов нет" />}
        </div>
    )
}

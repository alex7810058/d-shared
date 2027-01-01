import {ChevronDown} from 'lucide-react'
import {useState} from 'react'

import {Button} from '@/shared/ui/button'
import {Collapsible, CollapsibleContent, CollapsibleTrigger} from '@/shared/ui/collapsible'
import {ScrollArea} from '@/shared/ui/scroll-area'

import type {Diagnosis, DiagnosisParameter} from '../model/diagnosis'
import {DefectIndicators} from './DefectIndicators'
import {DiagnosisParameterTable} from './DiagnosisParameterTable'
import {ParameterInfoDialog} from './ParameterInfoDialog'

const defectCount = new Intl.PluralRules('ru-RU')
const defectCountLabels: Partial<Record<Intl.LDMLPluralRule, string>> = {
    one: 'дефект',
    few: 'дефекта',
}

export function DiagnosisBlocks({
    blocks,
    detailsPending = false,
    detailsError = false,
    blankMissingValues = false,
}: {
    blocks: Diagnosis['blocks']
    detailsPending?: boolean
    detailsError?: boolean
    blankMissingValues?: boolean
}) {
    const [selected, setSelected] = useState<DiagnosisParameter | null>(null)
    return (
        <div className="space-y-3">
            <ParameterInfoDialog parameter={selected} close={() => setSelected(null)} />
            {blocks.map((block, index) => (
                <Collapsible
                    key={block.id ?? `${block.name}-${index}`}
                    className="overflow-hidden rounded-[4px] bg-white shadow-[0_1px_3px_1px_#00000026,0_1px_2px_#0000004d]"
                >
                    <CollapsibleTrigger asChild>
                        <Button
                            variant="ghost"
                            className="bg-blue-20 hover:bg-blue-20 flex h-auto min-h-10 w-full justify-between rounded-none px-4 py-1 text-left text-lg font-normal whitespace-normal hover:text-current"
                        >
                            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                <span className="wrap-anywhere">{block.name}</span>
                                <span className="bg-blue-80 rounded-full px-2.5 py-0.5 text-sm font-medium whitespace-nowrap text-white">
                                    {block.defects.length}{' '}
                                    {defectCountLabels[defectCount.select(block.defects.length)] ??
                                        'дефектов'}
                                </span>
                            </span>
                            <ChevronDown />
                        </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                        {block.defects.map((defect, i) =>
                            defect.disabled ? (
                                <div key={defect.id ?? i} className="text-ink-muted mx-4 py-1">
                                    {defect.name} — отключено
                                </div>
                            ) : (
                                <Collapsible
                                    key={defect.id ?? `${defect.name}-${i}`}
                                    className="mx-4"
                                >
                                    <div className="flex min-h-8 items-center gap-1">
                                        <DefectIndicators defect={defect} />
                                        <CollapsibleTrigger asChild>
                                            <Button
                                                variant="ghost"
                                                className="hover:bg-accent-10 aria-expanded:bg-blue-20 aria-expanded:hover:bg-blue-20 h-auto min-h-8 min-w-0 flex-1 justify-start rounded-none px-2 py-1 text-left text-base font-normal wrap-anywhere whitespace-normal hover:text-current"
                                            >
                                                {defect.name}
                                            </Button>
                                        </CollapsibleTrigger>
                                    </div>
                                    <CollapsibleContent className="pb-2 pl-6">
                                        <ScrollArea orientation="horizontal">
                                            {detailsPending ? (
                                                <p className="text-ink-muted text-sm">
                                                    Загрузка подробностей расчёта…
                                                </p>
                                            ) : detailsError ? (
                                                <p className="text-ink-muted text-sm">
                                                    Подробности расчёта недоступны.
                                                </p>
                                            ) : defect.parameters.length ? (
                                                <DiagnosisParameterTable
                                                    parameters={defect.parameters}
                                                    onSelect={setSelected}
                                                    indicatorsFirst
                                                    blankMissingValues={blankMissingValues}
                                                    detailsPending={detailsPending}
                                                    detailsError={detailsError}
                                                />
                                            ) : (
                                                <p className="text-ink-muted text-sm">
                                                    Параметры отсутствуют.
                                                </p>
                                            )}
                                        </ScrollArea>
                                        {defect.repairRecommendations?.length ? (
                                            <div className="space-y-1 py-2">
                                                <h4 className="font-semibold">Рекомендации</h4>
                                                <ul className="space-y-1">
                                                    {defect.repairRecommendations.map(
                                                        ({code, name}, index) => (
                                                            <li
                                                                key={code + '-' + index}
                                                                className="wrap-anywhere whitespace-pre-wrap"
                                                            >
                                                                <span className="mr-2 tabular-nums">
                                                                    {code}
                                                                </span>
                                                                {name}
                                                            </li>
                                                        ),
                                                    )}
                                                </ul>
                                            </div>
                                        ) : null}
                                    </CollapsibleContent>
                                </Collapsible>
                            ),
                        )}
                    </CollapsibleContent>
                </Collapsible>
            ))}
        </div>
    )
}

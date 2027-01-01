import {ChevronDown} from 'lucide-react'

import {blockTypes, blockTypeValue, selectedBlockType} from '@/entities/aggregate'
import {ConfigurationCheck} from '@/entities/machine-properties'
import {Collapsible, CollapsibleContent, CollapsibleTrigger} from '@/shared/ui/collapsible'

import type {AggregateEditorState} from '../../hooks/useAggregateEditor'
import {DraftField} from '../common/DraftField'
import {VibrationSpeedField} from './VibrationSpeedField'

export function BlockGeneral({editor}: {editor: AggregateEditorState}) {
    const block = editor.block
    if (!block) return null
    return (
        <section aria-label="Общие параметры блока" className="max-w-2xl space-y-4">
            <Collapsible defaultOpen>
                <h3>
                    <CollapsibleTrigger className="group flex items-center gap-2 text-base font-semibold">
                        <ChevronDown
                            className="size-4 transition-transform group-data-[state=closed]:-rotate-90"
                            aria-hidden="true"
                        />
                        Общие
                    </CollapsibleTrigger>
                </h3>
                <CollapsibleContent className="mt-3 space-y-3 pl-6">
                    {[
                        ['blockNumber', 'Номер блока'],
                        ['name', 'Название'],
                    ].map(([key, label]) => (
                        <DraftField
                            horizontal
                            key={key}
                            label={label!}
                            ariaLabel={key === 'name' ? 'Название блока' : undefined}
                            numberStep={key === 'blockNumber' ? 1 : undefined}
                            value={block[key!]}
                            onChange={(value) => editor.field('blocks', block.id, key!, value)}
                        />
                    ))}
                    <DraftField
                        horizontal
                        label="Тип"
                        ariaLabel="Тип блока"
                        value={blockTypeValue(block.type)}
                        options={blockTypes}
                        onChange={(value) =>
                            editor.field(
                                'blocks',
                                block.id,
                                'type',
                                selectedBlockType(block.type, value),
                            )
                        }
                    />
                    <DraftField
                        horizontal
                        label="Межремонтный период, час"
                        numberStep={1}
                        value={block.btwRepair}
                        onChange={(value) => editor.field('blocks', block.id, 'btwRepair', value)}
                    />
                    <VibrationSpeedField
                        key={block.id}
                        value={block.maxSpeed ?? 0}
                        onChange={(value) => editor.field('blocks', block.id, 'maxSpeed', value)}
                    />
                </CollapsibleContent>
            </Collapsible>
            <Collapsible defaultOpen>
                <h3>
                    <CollapsibleTrigger className="group flex items-center gap-2 text-base font-semibold">
                        <ChevronDown
                            className="size-4 transition-transform group-data-[state=closed]:-rotate-90"
                            aria-hidden="true"
                        />
                        Границы поиска оборотной частоты, Гц
                    </CollapsibleTrigger>
                </h3>
                <CollapsibleContent className="mt-3 space-y-3 pl-6">
                    {[
                        ['foMin', 'Нижняя граница'],
                        ['foMax', 'Верхняя граница'],
                    ].map(([key, label]) => (
                        <DraftField
                            horizontal
                            key={key}
                            label={label!}
                            numberStep={0.1}
                            value={block[key!] ?? 0}
                            onChange={(value) => editor.field('blocks', block.id, key!, value)}
                        />
                    ))}
                </CollapsibleContent>
            </Collapsible>
            <div className="space-y-3 pl-6">
                {[
                    ['first_shaft', 'Первый вал'],
                    ['first_fulcrum', 'Первая опора'],
                ].map(([key, label]) => (
                    <DraftField
                        horizontal
                        key={key}
                        label={label!}
                        numberStep={1}
                        value={block[key!]}
                        onChange={(value) => editor.field('blocks', block.id, key!, value)}
                    />
                ))}
            </div>
            <div className="pl-6">
                <ConfigurationCheck
                    id={editor.draft.id}
                    key={JSON.stringify([editor.draft.id, editor.standardRevision, block.id])}
                    blockId={block.id}
                    draft={() => editor.readConfiguration(block.id)}
                    masterShaftNo={editor.firstMasterShaftNo}
                    standardRevision={editor.standardRevision}
                />
            </div>
        </section>
    )
}

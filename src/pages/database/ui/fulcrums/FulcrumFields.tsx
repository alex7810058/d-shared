import {ChevronDown} from 'lucide-react'
import {useContext} from 'react'
import {Controller} from 'react-hook-form'

import {Button} from '@/shared/ui/button'
import {Collapsible, CollapsibleContent, CollapsibleTrigger} from '@/shared/ui/collapsible'

import type {AggregateEditorState} from '../../hooks/useAggregateEditor'
import {SchemeFulcrumContext} from '../../hooks/useSchemeFulcrums'
import {sensitivityAliases} from '../../utils/fulcrum-sensitivity'
import {referenceValue, textValue, type DraftItem} from '../../utils/utils'
import {DraftField} from '../common/DraftField'

export function FulcrumFields({editor, item}: {editor: AggregateEditorState; item: DraftItem}) {
    const diagnosis = useContext(SchemeFulcrumContext)
    const index = diagnosis?.index(item.id) ?? -1
    const {draft, block} = editor
    if (!block) return null
    const shafts = draft.shafts
        .filter((s) => s.id !== '__fp__')
        .map((s) => ({value: s.id, label: textValue(s.name) || `Вал ${textValue(s.number)}`}))
    const change = (key: string, value: unknown) => editor.field('fulcrums', item.id, key, value)
    return (
        <>
            <DraftField
                horizontal
                label="Название"
                ariaLabel={`Название опоры ${item.id}`}
                value={item.name}
                onChange={(value) => change('name', value)}
            />
            <DraftField
                horizontal
                label="Номер"
                numberStep={1}
                ariaLabel={`Номер опоры ${item.id}`}
                value={item.number}
                onChange={(value) => change('number', value)}
                inputMode="numeric"
            />
            <DraftField
                horizontal
                label="Вал"
                ariaLabel={`Вал опоры ${item.id}`}
                value={referenceValue(item.shaft)}
                onChange={(value) => change('shaft', value)}
                options={[
                    {value: '', label: 'Без вала'},
                    ...shafts.filter(
                        (s) => draft.shafts.find((row) => row.id === s.value)?.block === block.id,
                    ),
                ]}
            />
            {diagnosis && index >= 0 && (
                <>
                    <Controller
                        control={diagnosis.control}
                        name={`values.${index}`}
                        render={({field}) => (
                            <DraftField
                                horizontal
                                label="Fo, Гц"
                                inputMode="decimal"
                                numberStep="any"
                                value={field.value}
                                onChange={field.onChange}
                            />
                        )}
                    />
                    <Button type="button" variant="outline" onClick={() => diagnosis.show(item.id)}>
                        Параметры…
                    </Button>
                </>
            )}
            <Collapsible>
                <CollapsibleTrigger asChild>
                    <Button variant="ghost" className="group px-0 font-bold">
                        <ChevronDown className="size-4 group-data-[state=closed]:-rotate-90" />
                        Чувствительность датчиков
                    </Button>
                </CollapsibleTrigger>
                <CollapsibleContent className="space-y-3 pt-3">
                    {(
                        [
                            ['verticalSensitivity', 'Вертикальный'],
                            ['horizontalSensitivity', 'Горизонтальный'],
                            ['axialSensitivity', 'Осевой'],
                        ] as const
                    ).map(([key, label]) => (
                        <DraftField
                            horizontal
                            key={key}
                            label={label}
                            ariaLabel={`${key === 'verticalSensitivity' ? 'Вертикальная' : key === 'horizontalSensitivity' ? 'Горизонтальная' : 'Осевая'} чувствительность ${item.id}`}
                            value={item[key] ?? item[sensitivityAliases[key]]}
                            onChange={(value) => change(key, value)}
                            numberStep={1}
                            allowFraction
                            inputMode="decimal"
                        />
                    ))}
                </CollapsibleContent>
            </Collapsible>
        </>
    )
}

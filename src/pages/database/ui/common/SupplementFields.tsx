import {blockTypes} from '@/entities/aggregate'

import {motorKind} from '../../utils/supplement'
import type {DraftItem} from '../../utils/utils'
import {DraftField} from './DraftField'

export function SupplementFields({
    item,
    change,
    existing,
}: {
    item: DraftItem
    existing?: boolean
    change: (key: string, value: string) => void
}) {
    const fields =
        item.type === 'anchor'
            ? [
                  ['npoles', 'Число щеток'],
                  ['nlamels', 'Число пазов статора'],
                  [
                      'nsticks',
                      item.kind === 'sync' || item.kind === 'dc'
                          ? 'Число зубцов ротора'
                          : 'Число стержней белки',
                  ],
              ]
            : [[item.type === 'hammers' ? 'count' : 'nblades', 'Количество рабочих тел']]
    return (
        <>
            <DraftField
                label="Тип довеска"
                disabled={existing}
                value={item.type}
                onChange={(v) => change('type', v)}
                options={[
                    {value: 'wheel', label: 'Рабочее колесо'},
                    {value: 'anchor', label: 'Якорь'},
                    {value: 'hammers', label: 'Молотки'},
                ]}
            />
            {item.type === 'anchor' && (
                <DraftField
                    label="Тип двигателя"
                    value={item.kind}
                    onChange={(v) => change('kind', v)}
                    options={blockTypes.map(({value, label}) => ({value: motorKind(value), label}))}
                />
            )}
            {fields.map(([key, label]) => (
                <DraftField
                    key={key}
                    label={label!}
                    value={item[key!]}
                    inputMode="numeric"
                    numberStep={1}
                    onChange={(v) => change(key!, v)}
                />
            ))}
        </>
    )
}

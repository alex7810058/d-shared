import {cn} from '@/shared/lib/utils'

type DescriptionField = readonly [label: string, value: string | undefined]

/** Показывает свойства записи в двух колонках с переносом длинных значений. */
export function DescriptionList({
    fields,
    variant,
}: {
    fields: readonly DescriptionField[]
    variant?: 'form'
}) {
    return (
        <dl className="@container space-y-3">
            {fields.map(([label, value]) =>
                value ? (
                    <div
                        key={label}
                        className={
                            variant === 'form'
                                ? 'catalog-field-row'
                                : 'grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-baseline gap-x-6 @min-[650px]:grid-cols-[200px_minmax(0,1fr)] @min-[650px]:gap-x-37.5'
                        }
                    >
                        <dt
                            className={cn(
                                'text-base wrap-anywhere',
                                variant === 'form' ? 'font-semibold' : 'font-medium',
                            )}
                        >
                            {label}
                        </dt>
                        <dd
                            className={cn(
                                'wrap-anywhere whitespace-pre-wrap',
                                variant === 'form' ? 'catalog-field border' : 'text-sm',
                            )}
                        >
                            {value}
                        </dd>
                    </div>
                ) : null,
            )}
        </dl>
    )
}

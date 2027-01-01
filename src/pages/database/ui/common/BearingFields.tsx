import {useMemo, useState} from 'react'

import {
    BearingAnalogPanel,
    bearingRollingGeometryFields as rollingFields,
    bearingRollingCoefficientFields,
    isBearingCoefficientFirm,
    readBearingNumber,
    bearingSlideGeometryGroups as slideGroups,
} from '@/features/bearing-editor'
import {useElementCatalog} from '@/features/catalog-tree'
import {Button} from '@/shared/ui/button'
import {Command, CommandInput} from '@/shared/ui/command'
import {Popover, PopoverAnchor, PopoverContent} from '@/shared/ui/popover'
import {Tabs, SectionTabsList, SectionTabsTrigger, TabsContent} from '@/shared/ui/tabs'

import {
    bearingChangeNotice,
    bearingLabel,
    bearingModel,
    bearingOptions,
    selectBearingModel,
} from '../../utils/bearing-model'
import {bearingFulcrumId} from '../../utils/nested-elements'
import {textValue, type DraftItem} from '../../utils/utils'
import {BearingSearchResults} from './BearingSearchResults'
import {DraftField} from './DraftField'

// Без фирмы одно и то же поле может хранить геометрию или коэффициент.
const unknownFirmFields = [
    ['d_in_mm', 'Внутреннее кольцо'],
    ['d_out_mm', 'Наружное кольцо'],
    ['d_roller_mm', 'Тела качения'],
    ['contact_angle_deg', 'Угол контакта или коэффициент сепаратора'],
    ['rollers_cnt', 'Число тел качения'],
] as const

const coefficientFormat = new Intl.NumberFormat('ru-RU', {maximumSignificantDigits: 7})

function parameter(value: unknown, coefficient: boolean) {
    const number = coefficient ? readBearingNumber(value) : undefined
    return number === undefined ? textValue(value) || '—' : coefficientFormat.format(number)
}

export function BearingFields({
    item,
    change,
    searchRef,
}: {
    searchRef?: React.Ref<HTMLInputElement>
    item: DraftItem
    change: (key: string, value: unknown) => void
}) {
    const catalog = useElementCatalog('bearing')
    const [search, setSearch] = useState(textValue(item.bearingSearchName))
    const [open, setOpen] = useState(false)
    const [tab, setTab] = useState('select')
    const [analogsVisited, setAnalogsVisited] = useState(false)
    const needsOptions = open || analogsVisited
    const options = useMemo(
        () => (needsOptions ? bearingOptions(catalog.items) : []),
        [catalog.items, needsOptions],
    )
    const query = search.trim().toLocaleLowerCase('ru')
    const selected = useMemo(
        () => bearingModel(item, {items: catalog.items, catalogs: catalog.catalogs}),
        [item, catalog.items, catalog.catalogs],
    )
    const notice = !catalog.loading && !catalog.error && bearingChangeNotice(item, selected)
    const firm = selected?.path?.split(/[\\/]/)[0]
    const coefficients = isBearingCoefficientFirm(firm)
    const fields = !firm
        ? unknownFirmFields
        : coefficients
          ? bearingRollingCoefficientFields
          : rollingFields
    const choose = (id: string) => {
        const row = bearingModel({catalogItemId: id}, catalog)
        if (!row) return
        const model = selectBearingModel(item, row, catalog)
        if (!model) return
        change('__catalog__', model)
        setSearch(row.name)
        setOpen(false)
    }
    const title = bearingLabel(
        textValue(item.name) || selected?.name || 'Новый подшипник',
        item,
        item.catalogItemId,
    )
    return (
        <>
            <h3 className="min-w-0 truncate font-bold" title={title}>
                {title}
            </h3>
            <Tabs
                value={tab}
                onValueChange={(value) => {
                    if (value === 'analogs') setAnalogsVisited(true)
                    setTab(value)
                }}
            >
                <SectionTabsList>
                    <SectionTabsTrigger value="select">Выбрать подшипник</SectionTabsTrigger>
                    <SectionTabsTrigger value="analogs">Аналоги</SectionTabsTrigger>
                </SectionTabsList>
                <TabsContent value="select" className="space-y-3 pt-3">
                    <DraftField
                        horizontal
                        label="Тип"
                        ariaLabel="Тип подшипника"
                        value={item.kind}
                        onChange={(kind) => {
                            if (kind === item.kind) return
                            change('__catalog__', {
                                id: item.id,
                                fulcrum: bearingFulcrumId(item),
                                kind,
                            })
                            setSearch('')
                        }}
                        options={[
                            {value: 'rolling', label: 'Качения'},
                            {value: 'slide', label: 'Скольжения'},
                            {value: '', label: 'Не указан'},
                        ]}
                    />
                    <div className="grid items-center gap-2 sm:grid-cols-2 sm:gap-4">
                        <span className="text-sm font-semibold">Название</span>
                        <Popover open={open} onOpenChange={setOpen}>
                            <Command
                                label="Название подшипника"
                                shouldFilter={false}
                                className="overflow-visible bg-transparent"
                            >
                                <PopoverAnchor asChild>
                                    <CommandInput
                                        aria-label="Название подшипника"
                                        ref={searchRef}
                                        className="focus:ring-primary focus:ring-2 focus:ring-inset"
                                        value={search}
                                        onValueChange={(value) => {
                                            setSearch(value)
                                            setOpen(true)
                                        }}
                                        onClick={() => setOpen(true)}
                                        onKeyDown={(event) => {
                                            if (event.key === 'ArrowDown') setOpen(true)
                                        }}
                                    />
                                </PopoverAnchor>
                                <PopoverContent
                                    align="start"
                                    className="w-(--radix-popover-trigger-width) min-w-64 p-0"
                                    onOpenAutoFocus={(event) => event.preventDefault()}
                                    onInteractOutside={(event) => {
                                        if (
                                            event.target instanceof Element &&
                                            event.target.closest(
                                                '[data-slot="command-input-wrapper"]',
                                            )
                                        )
                                            event.preventDefault()
                                    }}
                                >
                                    <BearingSearchResults
                                        key={query}
                                        options={options}
                                        kind={item.kind}
                                        query={query}
                                        choose={choose}
                                    />
                                </PopoverContent>
                            </Command>
                        </Popover>
                    </div>
                </TabsContent>
                <TabsContent
                    value="analogs"
                    forceMount={analogsVisited || undefined}
                    hidden={tab !== 'analogs'}
                    className="pt-3"
                >
                    <BearingAnalogPanel
                        items={options}
                        source="configuration"
                        onSelect={({id}) => choose(String(id))}
                    />
                </TabsContent>
            </Tabs>
            {notice && <p role="alert">{notice}</p>}
            {catalog.loading ? (
                <p>Загрузка справочника подшипников…</p>
            ) : catalog.error ? (
                <div role="alert">
                    Не удалось загрузить справочник подшипников.{' '}
                    <Button variant="outline" onClick={catalog.retry}>
                        Повторить
                    </Button>
                </div>
            ) : null}
            <section className="space-y-2 border-t pt-2" aria-label="Параметры подшипника">
                <h3 className="text-sm font-semibold">Параметры</h3>
                <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
                    {(item.kind === 'slide' ? [] : fields).map(([key, label]) => (
                        <div key={label} className="flex justify-between gap-3">
                            <dt className="text-muted-foreground">{label}</dt>
                            <dd className="font-medium">{parameter(item[key], coefficients)}</dd>
                        </div>
                    ))}
                </dl>
                {item.kind === 'slide' && (
                    <div className="grid gap-4 sm:grid-cols-2">
                        {slideGroups.map((group) => (
                            <section
                                key={group.title}
                                className={
                                    group.title ? 'space-y-2 border-l-2 pl-3' : 'sm:col-span-2'
                                }
                            >
                                {group.title && <h4 className="font-semibold">{group.title}</h4>}
                                <dl className="space-y-1 text-sm">
                                    {group.fields.map(([key, label]) => (
                                        <div key={key} className="flex justify-between gap-3">
                                            <dt className="text-muted-foreground">{label}</dt>
                                            <dd className="font-medium">
                                                {textValue(item[key]) || '—'}
                                            </dd>
                                        </div>
                                    ))}
                                </dl>
                            </section>
                        ))}
                    </div>
                )}
                <dl className="grid gap-x-4 text-sm sm:grid-cols-2">
                    <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">Фирма</dt>
                        <dd className="font-medium">{firm || '—'}</dd>
                    </div>
                </dl>
            </section>
        </>
    )
}

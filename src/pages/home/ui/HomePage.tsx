import {
    useRef,
    useState,
    type Dispatch,
    type SetStateAction,
    type ComponentType,
    type PropsWithChildren,
} from 'react'
import {Link} from 'react-router'

import {DiagnosisRouteMissingError} from '@/entities/route'
import {useEquipmentSelection} from '@/features/equipment-tree'
import type {SpectraEntry} from '@/features/measurement-selection'
import appIcon from '@/shared/assets/app-icon.png'
import {databaseAggregateUrl} from '@/shared/config/routes'
import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import {PageHeader} from '@/shared/ui/page-header'
import {Tabs, TabsContent, SectionTabsList, SectionTabsTrigger} from '@/shared/ui/tabs'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/shared/ui/tooltip'
import {
    DiagnosisComparisonDialog,
    DiagnosesTab,
    type SchemeLeave,
    useDiagnosisComparison,
} from '@/widgets/home-diagnoses'
import {JournalTab} from '@/widgets/home-journal'
import {TrendsTab} from '@/widgets/home-trends'

import {useDiagnosisActions} from '../hooks/useDiagnosisActions'
import {
    useMeasurementPreferences,
    type MeasurementPreferencesState,
} from '../hooks/useMeasurementPreferences'
import {ManualParametersDialog} from './ManualParametersDialog'
import {MeasurementDateDialog} from './MeasurementDateDialog'
import {ProtocolTab} from './ProtocolTab'
import {SpectraTab} from './SpectraTab'

const additionalTabs = [
    ['spectra', 'Измерения'],
    ['trends', 'Тренды'],
    ['protocol', 'Протокол'],
    ['journal', 'Журнал агрегата'],
] as const

type HomeTab = 'diagnoses' | (typeof additionalTabs)[number][0]
const homeTabStorageKey = 'diez:home:tab'

function readHomeTab(): HomeTab {
    try {
        const saved = localStorage.getItem(homeTabStorageKey)
        if (saved === 'diagnoses' || additionalTabs.some(([value]) => value === saved))
            return saved as HomeTab
    } catch {
        // При недоступном хранилище открываем вкладку по умолчанию.
    }
    return 'diagnoses'
}

type HomeProps = {
    SchemeActions?: ComponentType<PropsWithChildren<{uid: number; beforeLeave: SchemeLeave}>>
}

function WithoutSchemeActions({children}: PropsWithChildren) {
    return children
}

function AggregateView({
    SchemeActions = WithoutSchemeActions,
    uid,
    unitId,
    name,
    tab,
    onTabChange,
    spectra,
    setSpectra,
    preferencesState,
}: HomeProps & {
    uid: number
    unitId?: string
    name: string
    tab: HomeTab
    onTabChange: (value: string) => void
    spectra: SpectraEntry[]
    setSpectra: Dispatch<SetStateAction<SpectraEntry[]>>
    preferencesState: MeasurementPreferencesState
}) {
    const showDiagnosisActions = tab === 'diagnoses'
    const {
        revision,
        completedRun,
        pending,
        checking,
        route,
        diagnosticRouteId,
        measurements,
        dateOpen,
        setDateOpen,
        openDiagnosisDate,
        manual,
        cancelManual,
        confirmManual,
        missing,
        cancelMissing,
        confirmMissing,
        repeatRequest,
        setRepeatRequest,
        requestDiagnosis,
        confirmRepeat,
    } = useDiagnosisActions(uid, showDiagnosisActions)
    const comparison = useDiagnosisComparison(uid, revision)
    const [schemeBottom, setSchemeBottom] = useState(false)
    const [showSpectraGraph, setShowSpectraGraph] = useState(false)
    const [protocolActions, setProtocolActions] = useState<HTMLDivElement | null>(null)

    const beforeLeave = useRef<SchemeLeave['current']>(null)
    function afterScheme(proceed: () => void) {
        if (beforeLeave.current) beforeLeave.current({proceed})
        else proceed()
    }

    function openSchemeSpectra(entries: SpectraEntry[]) {
        setSpectra((current) => [
            ...current.filter((entry) => entry.source !== 'archive'),
            ...entries,
        ])
        preferencesState[1]((current) => ({...current, preferredSource: 'archive'}))
        setShowSpectraGraph(true)
        onTabChange('spectra')
    }
    return (
        <>
            <PageHeader
                title={name}
                titleClassName="min-w-0 wrap-anywhere text-[28px] leading-tight font-normal text-[#292929]"
                className={`flex flex-col gap-[16px] bg-white px-[clamp(16px,3.34vw,64px)] pt-8 pb-[16px] ${tab === 'spectra' ? "font-[family-name:'Segoe_UI',var(--type-ui)]" : ''}`}
                rowClassName="items-center gap-4"
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        {tab === 'protocol' && <div ref={setProtocolActions} />}
                        {showDiagnosisActions && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="border-primary text-primary rounded-sm bg-white font-normal"
                                onClick={() => comparison.setOpen(true)}
                            >
                                Сравнить диагнозы
                            </Button>
                        )}
                        {tab !== 'protocol' && tab !== 'spectra' && (
                            <Button
                                asChild
                                variant="outline"
                                size="sm"
                                className="border-primary text-primary rounded-sm bg-white font-normal"
                            >
                                <Link to={databaseAggregateUrl(uid)}>Изменить конфигурацию</Link>
                            </Button>
                        )}
                        {showDiagnosisActions && (
                            <>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="border-primary text-primary rounded-sm bg-white font-normal"
                                    disabled={route.isFetching || pending || checking}
                                    onClick={() => afterScheme(openDiagnosisDate)}
                                >
                                    Диагноз за дату
                                </Button>
                                <TooltipProvider>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button
                                                type="button"
                                                size="sm"
                                                className="rounded-sm font-normal"
                                                disabled={
                                                    pending ||
                                                    checking ||
                                                    route.isFetching ||
                                                    measurements.isFetching
                                                }
                                                onClick={() =>
                                                    afterScheme(() => void requestDiagnosis())
                                                }
                                            >
                                                Поставить диагноз
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent
                                            side="bottom"
                                            align="start"
                                            sideOffset={6}
                                            className="w-40"
                                        >
                                            Поставить диагноз по последним данным
                                        </TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            </>
                        )}
                    </div>
                }
            >
                {showDiagnosisActions &&
                    route.isError &&
                    !(route.error instanceof DiagnosisRouteMissingError) && (
                        <DataState
                            tone="error"
                            title={route.error.message}
                            action={
                                <Button variant="outline" onClick={() => void route.refetch()}>
                                    Повторить
                                </Button>
                            }
                        />
                    )}
                {showDiagnosisActions && !route.isError && measurements.isError && (
                    <DataState
                        tone="error"
                        title="Не удалось загрузить даты измерений"
                        action={
                            <Button variant="outline" onClick={() => void measurements.refetch()}>
                                Повторить
                            </Button>
                        }
                    />
                )}
                {showDiagnosisActions &&
                    !measurements.isPending &&
                    !measurements.isError &&
                    measurements.data?.latestCandidateDate === null && (
                        <DataState title="Измерения подходящих типов не найдены" />
                    )}
            </PageHeader>
            <DiagnosisComparisonDialog model={comparison} />
            {diagnosticRouteId && (
                <MeasurementDateDialog
                    key={diagnosticRouteId}
                    uid={uid}
                    diagnosticRouteId={diagnosticRouteId}
                    open={dateOpen}
                    onOpenChange={setDateOpen}
                    onConfirm={(date) => void requestDiagnosis(date)}
                />
            )}
            {manual && (
                <ManualParametersDialog
                    fields={manual.fields}
                    onConfirm={confirmManual}
                    onCancel={cancelManual}
                />
            )}
            <Dialog open={missing !== null} onOpenChange={(open) => !open && cancelMissing()}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Критическая ошибка конфигурации</DialogTitle>
                        <DialogDescription>
                            В справочнике отсутствуют правила для перечисленных состояний.
                            {missing?.requiresPreprocessing
                                ? ' Продолжить без них? Программа выполнит обработку измерений и сохранит её результаты перед диагностикой.'
                                : ' Продолжить диагностику без них?'}
                        </DialogDescription>
                    </DialogHeader>
                    <ul className="max-h-60 list-disc overflow-auto pl-5">
                        {missing?.names.map((name, i) => (
                            <li key={i}>{name}</li>
                        ))}
                    </ul>
                    <DialogFooter>
                        <Button variant="outline" onClick={cancelMissing}>
                            Отмена
                        </Button>
                        <Button onClick={confirmMissing}>Продолжить</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <Dialog
                open={repeatRequest !== null}
                onOpenChange={(open) => !open && setRepeatRequest(null)}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Повторить диагностику?</DialogTitle>
                        <DialogDescription>
                            За выбранную дату измерения уже есть диагноз. Выполнить расчёт повторно?
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setRepeatRequest(null)}>
                            Отмена
                        </Button>
                        <Button onClick={confirmRepeat}>Пересчитать</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <Tabs
                value={tab}
                onValueChange={(next) => {
                    afterScheme(() => {
                        setShowSpectraGraph(false)
                        onTabChange(next)
                    })
                }}
                className={
                    tab === 'trends' || tab === 'spectra' || tab === 'journal'
                        ? 'min-h-0 flex-1 gap-0'
                        : 'gap-0'
                }
            >
                <div className="shrink-0 bg-white px-[clamp(16px,3.34vw,64px)] pb-[8px]">
                    <SectionTabsList>
                        <SectionTabsTrigger value="diagnoses">Диагнозы</SectionTabsTrigger>
                        {additionalTabs.map(([value, label]) => (
                            <SectionTabsTrigger key={value} value={value}>
                                {label}
                            </SectionTabsTrigger>
                        ))}
                    </SectionTabsList>
                </div>
                <TabsContent value="diagnoses">
                    <SchemeActions uid={uid} beforeLeave={beforeLeave}>
                        <DiagnosesTab
                            uid={uid}
                            comparison={comparison}
                            revision={revision}
                            completedRun={completedRun}
                            calculating={pending}
                            schemeBottom={schemeBottom}
                            onSchemeBottomChange={setSchemeBottom}
                            spectra={{
                                aggregateName: name,
                                open: (entries) => afterScheme(() => openSchemeSpectra(entries)),
                            }}
                        />
                    </SchemeActions>
                </TabsContent>
                <TabsContent value="spectra" className="flex min-h-0 flex-col p-4">
                    <SpectraTab
                        uid={uid}
                        unitId={unitId}
                        name={name}
                        entries={spectra}
                        initialView={showSpectraGraph}
                        setEntries={setSpectra}
                        preferencesState={preferencesState}
                    />
                </TabsContent>
                <TabsContent value="trends" className="min-h-0">
                    <TrendsTab uid={uid} />
                </TabsContent>
                <TabsContent value="journal" className="min-h-0 px-[clamp(16px,3.34vw,64px)] py-4">
                    <JournalTab key={uid} uid={uid} />
                </TabsContent>
                <TabsContent value="protocol">
                    <ProtocolTab uid={uid} actions={protocolActions} beforeLeave={beforeLeave} />
                </TabsContent>
            </Tabs>
        </>
    )
}

export function HomePage({SchemeActions}: HomeProps) {
    const [tab, setTab] = useState<HomeTab>(readHomeTab)
    const [spectra, setSpectra] = useState<SpectraEntry[]>([])
    function changeTab(value: string) {
        if (value !== 'diagnoses' && !additionalTabs.some(([id]) => id === value)) return
        setTab(value as HomeTab)
        try {
            localStorage.setItem(homeTabStorageKey, value)
        } catch {
            // Переключение остаётся доступным без сохранения.
        }
    }
    const tree = useEquipmentSelection()
    const preferencesState = useMeasurementPreferences(tree.selected?.sourceId ?? '')
    const isAggregate =
        tree.tab === 'aggregates' &&
        tree.selected?.kind === 'unit' &&
        /^[1-9]\d*$/.test(tree.selected.sourceId) &&
        Number.isSafeInteger(Number(tree.selected.sourceId))
    const fullHeight = isAggregate && (tab === 'trends' || tab === 'spectra' || tab === 'journal')
    return (
        <section
            className={`font-ui min-h-full min-w-0 flex-1 bg-[#f9fafb] ${fullHeight ? 'sm:h-full' : ''} ${isAggregate ? '' : 'px-[clamp(16px,3.34vw,64px)] pt-8 pb-[16px]'}`}
        >
            {!isAggregate && (
                <h1 className="type-heading flex items-center gap-3">
                    <img src={appIcon} alt="" className="size-8 shrink-0" />
                    Главная
                </h1>
            )}
            {tree.selected ? (
                <div
                    className={
                        fullHeight ? 'flex min-h-0 flex-col sm:h-full' : isAggregate ? '' : 'mt-6'
                    }
                >
                    {isAggregate ? (
                        <AggregateView
                            key={tree.selected.sourceId}
                            SchemeActions={SchemeActions}
                            uid={Number(tree.selected.sourceId)}
                            unitId={tree.selected.unitId}
                            tab={tab}
                            onTabChange={changeTab}
                            name={tree.selected.name}
                            spectra={spectra}
                            setSpectra={setSpectra}
                            preferencesState={preferencesState}
                        />
                    ) : (
                        <h2 className="text-xl">{tree.selected.name}</h2>
                    )}
                    {!isAggregate && (
                        <p className="text-ink-muted mt-2 text-sm">
                            {tree.selected.kind === 'unit'
                                ? tree.tab === 'standards'
                                    ? 'Эталон'
                                    : 'Агрегат'
                                : tree.tab === 'standards'
                                  ? 'Папка эталонов'
                                  : 'Место размещения'}
                        </p>
                    )}
                </div>
            ) : (
                <p className="text-ink-muted mt-8 text-sm">
                    {tree.tab === 'standards'
                        ? 'Выберите эталон в дереве.'
                        : 'Выберите оборудование в дереве.'}
                </p>
            )}
        </section>
    )
}

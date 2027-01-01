import {schemeReadings} from '@/entities/diagnosis'
import {diagnosisSchemeMarkers} from '@/entities/diagnosis/utils/diagnosis-scheme'
import {useSchemeSelection} from '@/shared/lib/scheme-selection'
import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {SchemeResizeHandle} from '@/shared/ui/scheme-resize-handle'
import {SegmentedControl} from '@/shared/ui/segmented-control'

import {useDiagnosisScheme} from '../hooks/useDiagnosisScheme'
import {useSchemeArrows} from '../hooks/useSchemeArrows'
import {useSchemeDiagnosis} from '../hooks/useSchemeDiagnosis'
import {useSchemeKeyboard} from '../hooks/useSchemeKeyboard'
import {useSchemeSurface} from '../hooks/useSchemeSurface'
import type {Diagnosis} from '../model/diagnosis'
import {SchemeActionsContext} from '../model/scheme-actions'
import {DiagnosisParametersDialog} from './DiagnosisParametersDialog'
import {DiagnosisSchemeAreas} from './DiagnosisSchemeAreas'
import {DiagnosisSchemeMarkers} from './DiagnosisSchemeMarkers'
import {SchemePlacementStatus} from './SchemePlacementStatus'

const emptyParameters: NonNullable<Diagnosis['parameters']> = []
export function DiagnosisScheme({
    uid,
    blocks,
    diagnosisKey,
    calculating,
    spinFrequencies,
    archivedFulcrums,
    parameters = emptyParameters,
    parameterCoverage,
    vibrations,
    onSpectra,
}: {
    uid: number
    diagnosisKey?: string
    calculating?: boolean
    archivedFulcrums?: Diagnosis['fulcrums']
    spinFrequencies?: Record<number, number>
    blocks: Diagnosis['blocks']
    parameters?: Diagnosis['parameters']
    parameterCoverage?: Diagnosis['parameterCoverage']
    vibrations?: Diagnosis['vibrations']
    onSpectra?: (number: number, envelope: boolean) => void
}) {
    const {query, pointForParameters} = useDiagnosisScheme(uid)
    const kind = useSchemeSelection((state) => state.kind) ?? 'functional'
    const setKind = useSchemeSelection((state) => state.select)
    const {root, focused, setFocused, onKeyDown, showMarkers} = useSchemeKeyboard(
        diagnosisKey,
        query.data?.elements,
    )
    const arrows = useSchemeArrows(uid, kind, query.data, (next) => {
        setFocused(undefined)
        setKind(next)
    })
    const image = query.data?.images[kind]
    const {size, surface, surfaceSize, failedImage, setFailedImage, setSize, width, handle, ready} =
        useSchemeSurface(uid, kind, image)
    const model = useSchemeDiagnosis(uid, blocks, parameters, query.data?.configurationRows)
    const selected = model.selected
    const error = query.isError && (
        <DataState
            tone="error"
            title="Не удалось загрузить схему агрегата"
            action={
                <Button variant="outline" onClick={() => void query.refetch()}>
                    Повторить
                </Button>
            }
        />
    )
    if (!query.data)
        return (
            <>
                {arrows.dialog}
                {error || <DataState tone="loading" title="Загрузка схемы агрегата" />}
            </>
        )
    const data = arrows.data ?? query.data
    const readings = schemeReadings(data.fulcrums, archivedFulcrums, {spinFrequencies, vibrations})
    const select: typeof model.select = (target, label, all, number) => {
        if (all) setFocused(undefined)
        model.select(target, label, all, number)
    }
    const resolved = diagnosisSchemeMarkers(
        query.data.elements,
        model.blocks,
        kind,
        ready ? size : {width: 0, height: 0},
    )
    return (
        <SchemeActionsContext.Provider value={arrows.actions}>
            <div ref={root} className="space-y-2 bg-[var(--workspace-window,var(--white))] pb-2">
                {arrows.dialog}
                {arrows.actions?.renderProperties?.({
                    diagnosisKey,
                    spinFrequencies: readings.spinFrequencies,
                    showFulcrumParameters: (id) => {
                        const point = pointForParameters(id)
                        if (point)
                            select(
                                {kind: 'fulcrum', id},
                                'Опора ' + point.number,
                                true,
                                point.number,
                            )
                    },
                })}
                <DiagnosisParametersDialog
                    key={`${selected?.target.kind}:${selected?.target.id}:${selected?.all}`}
                    number={selected?.number ?? null}
                    open={!!selected}
                    label={selected?.label}
                    notice={model.parameterNotice}
                    parameters={model.selectedParameters}
                    incomplete={parameterCoverage !== 'all'}
                    close={model.close}
                />
                {error}
                {!query.isError && (
                    <SegmentedControl
                        aria-label="Вид схемы"
                        value={kind}
                        onValueChange={arrows.select}
                        listClassName="mx-8"
                        options={[
                            {value: 'functional', label: 'Функциональная'},
                            {value: 'cinematic', label: 'Кинематическая'},
                        ]}
                    />
                )}
                {image && failedImage !== image ? (
                    <div hidden={query.isError}>
                        <div
                            ref={surface}
                            onPointerDown={(event) => {
                                if (event.target instanceof HTMLImageElement) setFocused(undefined)
                            }}
                            onContextMenu={(event) => {
                                if (event.target instanceof HTMLImageElement) {
                                    event.preventDefault()
                                    setFocused(undefined)
                                }
                            }}
                            className="relative w-fit max-w-[min(100%,66.6667vw)]"
                        >
                            <img
                                key={image}
                                src={image}
                                alt={
                                    kind === 'functional'
                                        ? 'Функциональная схема'
                                        : 'Кинематическая схема'
                                }
                                className="block h-auto max-w-full"
                                style={{width}}
                                onLoad={(event) =>
                                    setSize({
                                        image,
                                        width: event.currentTarget.naturalWidth,
                                        height: event.currentTarget.naturalHeight,
                                    })
                                }
                                onError={() => setFailedImage(image)}
                            />
                            {ready && (
                                <>
                                    <DiagnosisSchemeAreas
                                        key={`${uid}:${kind}`}
                                        data={query.isError ? undefined : data}
                                        kind={kind}
                                        size={size}
                                        surface={surfaceSize}
                                        markers={resolved.markers}
                                        vibrations={readings.vibrations}
                                        parameters={select}
                                        onSpectra={onSpectra}
                                        selected={focused}
                                        setSelected={setFocused}
                                        onNavigate={onKeyDown}
                                    />
                                    {showMarkers && !calculating && (
                                        <DiagnosisSchemeMarkers markers={resolved.markers} />
                                    )}
                                </>
                            )}
                            {ready && <SchemeResizeHandle {...handle} />}
                        </div>
                    </div>
                ) : (
                    !query.isError && (
                        <DataState
                            title={
                                image
                                    ? 'Не удалось отобразить изображение схемы'
                                    : 'Изображение схемы отсутствует'
                            }
                        />
                    )
                )}
                {!query.isError && blocks.some((b) => b.defects.length > 0) && (
                    <SchemePlacementStatus model={model} />
                )}
            </div>
        </SchemeActionsContext.Provider>
    )
}

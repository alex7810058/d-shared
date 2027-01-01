import {FileSearch} from 'lucide-react'
import {useRef} from 'react'
import {Controller} from 'react-hook-form'

import {ReportDocumentDialog, reportProbability} from '@/features/diagnosis-report'
import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import {Input} from '@/shared/ui/input'
import {ScrollArea} from '@/shared/ui/scroll-area'
import {SelectField} from '@/shared/ui/select-field'

import type {ReportProfile} from '../api/report-catalog'
import {useReportEditor} from '../hooks/useReportEditor'
import {blockKeys, blockLabels} from '../model/template'
import {ReportAppearance} from './ReportAppearance'

const options = reportProbability.options.map((value) => ({
    value,
    label: value.charAt(0).toUpperCase() + value.slice(1),
}))

type Props = {
    uid: number
    source?: ReportProfile
    supportsAppearance: boolean
    items: ReportProfile[]
    close: () => void
    saved: (id: number) => void
}

export function ReportEditor({uid, source, items, close, saved, supportsAppearance}: Props) {
    const {form, preview, document, save, showPdf, busy, saving, setLogoLoading} = useReportEditor(
        uid,
        source,
        items,
        saved,
        supportsAppearance,
    )
    const previewButton = useRef<HTMLButtonElement>(null)
    const {
        register,
        control,
        formState: {errors},
    } = form
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !saving && !document.document) close()
            }}
        >
            <DialogContent
                className="max-h-[94dvh] grid-cols-1 grid-rows-[auto_minmax(0,1fr)] overflow-clip sm:max-w-[600px]"
                showCloseButton={!saving}
            >
                <DialogHeader>
                    <DialogTitle>{source ? 'Создать копию' : 'Новый шаблон'}</DialogTitle>
                    <DialogDescription className="sr-only">
                        {source
                            ? 'Копия шаблона «' + source.name + '»'
                            : 'Условия отбора дефектов и блоки отчёта'}
                    </DialogDescription>
                </DialogHeader>
                <form
                    onSubmit={save}
                    className="flex min-h-0 min-w-0 flex-col gap-3 sm:gap-5"
                    noValidate
                >
                    <ScrollArea
                        orientation="vertical"
                        className="-mx-1 flex flex-col"
                        viewportClassName="min-h-0 overscroll-contain [&>div]:block!"
                        viewportProps={{'aria-label': 'Параметры шаблона', role: 'region'}}
                        contentClassName="space-y-3 p-1 pr-3 sm:space-y-5"
                    >
                        <fieldset disabled={busy} className="min-w-0 space-y-3 sm:space-y-4">
                            <div className="space-y-1.5">
                                <label htmlFor="template-name" className="text-base font-medium">
                                    Название
                                </label>
                                <Input
                                    id="template-name"
                                    {...register('name')}
                                    aria-invalid={!!errors.name}
                                />
                                {errors.name && (
                                    <p role="alert" className="text-destructive text-base">
                                        {errors.name.message}
                                    </p>
                                )}
                            </div>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <label
                                        className="text-base font-medium"
                                        htmlFor="template-probability"
                                    >
                                        Минимальная вероятность
                                    </label>
                                    <Controller
                                        control={control}
                                        name="minPrb"
                                        render={({field}) => (
                                            <SelectField
                                                id="template-probability"
                                                className="w-full"
                                                disabled={busy}
                                                options={options}
                                                value={field.value}
                                                onValueChange={field.onChange}
                                            />
                                        )}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label
                                        className="text-base font-medium"
                                        htmlFor="template-strength"
                                    >
                                        Минимальная сила
                                    </label>
                                    <Input
                                        id="template-strength"
                                        inputMode="decimal"
                                        {...register('minStrength')}
                                        aria-invalid={!!errors.minStrength}
                                    />
                                    {errors.minStrength && (
                                        <p role="alert" className="text-destructive text-base">
                                            {errors.minStrength.message}
                                        </p>
                                    )}
                                </div>
                            </div>
                            <fieldset className="grid gap-x-4 gap-y-2 sm:grid-cols-2 sm:gap-y-3">
                                <legend className="mb-2 text-base font-semibold">
                                    Блоки отчёта
                                </legend>
                                {blockKeys.map((key) => (
                                    <label key={key} className="flex items-center gap-2 text-base">
                                        <Controller
                                            control={control}
                                            name={`blocks.${key}`}
                                            render={({field}) => (
                                                <Checkbox
                                                    checked={field.value}
                                                    disabled={busy}
                                                    onCheckedChange={field.onChange}
                                                />
                                            )}
                                        />
                                        {blockLabels[key]}
                                    </label>
                                ))}
                            </fieldset>
                            <ReportAppearance
                                form={form}
                                disabled={busy}
                                onLoading={setLogoLoading}
                            />
                        </fieldset>
                        <output className="bg-accent-10 block rounded-md px-4 py-3 text-base">
                            <span className="block font-medium">{preview.hint}</span>
                            {preview.percent && (
                                <span className="mt-1 block text-base">
                                    Расчёт №{preview.runId} · Вероятность от {preview.percent} %
                                </span>
                            )}
                        </output>
                    </ScrollArea>
                    <DialogFooter className="grid shrink-0 grid-cols-2 sm:flex sm:flex-wrap">
                        <Button
                            type="button"
                            ref={previewButton}
                            variant="outline"
                            size="sm"
                            className="col-span-2 sm:mr-auto"
                            onClick={showPdf}
                            disabled={busy || !preview.runId}
                        >
                            <FileSearch />
                            Предпросмотр PDF
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={saving}
                            onClick={close}
                        >
                            Отмена
                        </Button>
                        <Button type="submit" size="sm" disabled={busy}>
                            {saving ? 'Сохранение…' : 'Сохранить'}
                        </Button>
                    </DialogFooter>
                </form>
                <ReportDocumentDialog
                    document={document.document}
                    close={document.close}
                    confirmButton={previewButton}
                />
            </DialogContent>
        </Dialog>
    )
}

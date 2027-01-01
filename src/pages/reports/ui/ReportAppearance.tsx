import {ChevronDown} from 'lucide-react'
import {useRef} from 'react'
import {Controller, useWatch, type UseFormReturn} from 'react-hook-form'
import {toast} from 'sonner'

import type {ReportDraft} from '@/features/diagnosis-report'
import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {Collapsible, CollapsibleContent, CollapsibleTrigger} from '@/shared/ui/collapsible'
import {Input} from '@/shared/ui/input'
import {SelectField} from '@/shared/ui/select-field'
import {Textarea} from '@/shared/ui/textarea'

import type {TemplateFields} from '../model/template'
import {readReportLogo} from '../utils/logo'

type Props = {
    form: UseFormReturn<TemplateFields, unknown, ReportDraft>
    disabled: boolean
    onLoading: (value: boolean) => void
}

const settings = [
    {
        key: 'logoSide',
        label: 'Положение логотипа',
        options: [
            {label: 'Слева', value: 'left'},
            {label: 'Справа', value: 'right'},
        ],
    },
    {
        key: 'logoSize',
        label: 'Размер логотипа',
        options: [
            {label: 'Малый', value: 'small'},
            {label: 'Большой', value: 'large'},
        ],
    },
] as const

export function ReportAppearance({form, disabled, onLoading}: Props) {
    const {
        register,
        control,
        setValue,
        formState: {errors},
    } = form
    const [logo, logoFrom] = useWatch({control, name: ['appearance.logo', 'appearance.logoFrom']})
    const fileInput = useRef<HTMLInputElement>(null)
    const hasLogo = !!(logo || logoFrom)
    function replaceLogo(image?: string) {
        setValue('appearance.logoFrom', undefined, {shouldDirty: true})
        setValue('appearance.logo', image, {shouldDirty: true})
    }
    async function upload(file: File) {
        onLoading(true)
        try {
            replaceLogo(await readReportLogo(file))
        } catch (error) {
            toast.error('Логотип не загружен', {
                description: error instanceof Error ? error.message : 'Проверьте файл',
            })
        } finally {
            onLoading(false)
        }
    }
    return (
        <Collapsible className="rounded-md border">
            <CollapsibleTrigger asChild>
                <Button
                    className="group w-full justify-between px-3"
                    type="button"
                    variant="ghost"
                    disabled={disabled}
                >
                    Оформление
                    <ChevronDown className="group-data-[state=open]:rotate-180" />
                </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-3 px-3 pb-3">
                <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium">Логотип</span>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-describedby="logo-help"
                            onClick={() => fileInput.current?.click()}
                        >
                            {hasLogo ? 'Заменить логотип' : 'Загрузить логотип'}
                        </Button>
                    </div>
                    <Input
                        ref={fileInput}
                        className="hidden"
                        aria-label="Логотип"
                        type="file"
                        id="report-logo"
                        accept="image/png,image/jpeg"
                        aria-describedby="logo-help"
                        onChange={(event) => {
                            const file = event.target.files?.[0]
                            event.target.value = ''
                            if (file) void upload(file)
                        }}
                    />
                    <p id="logo-help" className="text-muted-foreground text-sm">
                        PNG или JPEG до 5 МБ
                    </p>
                </div>
                {hasLogo && (
                    <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            {logo ? (
                                <img
                                    src={'data:image/png;base64,' + logo}
                                    className="h-14 max-w-36 object-contain"
                                    alt="Логотип шаблона"
                                />
                            ) : (
                                <span>Логотип исходного шаблона</span>
                            )}
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => replaceLogo()}
                            >
                                Убрать логотип
                            </Button>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            {settings.map(({key, label, options}) => (
                                <div key={key} className="space-y-1.5">
                                    <label htmlFor={key}>{label}</label>
                                    <Controller
                                        name={`appearance.${key}`}
                                        control={control}
                                        render={({field}) => (
                                            <SelectField
                                                id={key}
                                                disabled={disabled}
                                                value={field.value}
                                                options={[...options]}
                                                onValueChange={field.onChange}
                                            />
                                        )}
                                    />
                                </div>
                            ))}
                        </div>
                    </>
                )}
                {(['header', 'footer'] as const).map((key) => {
                    const isHeader = key === 'header'
                    const error = errors.appearance?.[key]
                    return (
                        <div key={key} className="space-y-2">
                            <label className="font-medium" htmlFor={key}>
                                {isHeader ? 'Шапка' : 'Подвал'}
                            </label>
                            <Textarea
                                {...register(`appearance.${key}`)}
                                id={key}
                                aria-invalid={!!error}
                                aria-describedby={key + '-help'}
                                placeholder={
                                    isHeader
                                        ? 'Название организации и подразделение'
                                        : 'Реквизиты или дополнительный текст'
                                }
                            />
                            <p className="text-muted-foreground text-sm" id={key + '-help'}>
                                До {isHeader ? 'трёх' : 'двух'} строк по 64 символа
                            </p>
                            {error && (
                                <p role="alert" className="text-destructive">
                                    {error.message}
                                </p>
                            )}
                            <label htmlFor={key + '-option'} className="flex items-center gap-2">
                                <Controller
                                    name={
                                        isHeader
                                            ? 'appearance.repeatHeader'
                                            : 'appearance.pageNumbers'
                                    }
                                    control={control}
                                    render={({field}) => (
                                        <Checkbox
                                            id={key + '-option'}
                                            checked={field.value}
                                            disabled={disabled}
                                            onCheckedChange={field.onChange}
                                        />
                                    )}
                                />
                                {isHeader
                                    ? 'Повторять шапку и логотип на каждой странице'
                                    : 'Нумеровать страницы'}
                            </label>
                        </div>
                    )
                })}
            </CollapsibleContent>
            {errors.appearance && (
                <p role="alert" className="text-destructive px-3 pb-2">
                    Проверьте оформление шаблона
                </p>
            )}
        </Collapsible>
    )
}

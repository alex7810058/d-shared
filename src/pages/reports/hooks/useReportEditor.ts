import {zodResolver} from '@hookform/resolvers/zod'
import {useMutation} from '@tanstack/react-query'
import {useState} from 'react'
import {useForm, useWatch} from 'react-hook-form'
import {toast} from 'sonner'

import {useReportDocument, type ReportDraft} from '@/features/diagnosis-report'
import {getNatsErrorMessage, queryKeys} from '@/shared/api'

import {createReportTemplate, type ReportProfile} from '../api/report-catalog'
import {templateForm, type TemplateFields} from '../model/template'
import {templateDefaults} from '../utils/utils'
import {useReportCache} from './useReportCache'
import {useReportPreview} from './useReportPreview'

/** Сохраняет новую форму независимо от источника и обновляет список назначений. */
export function useReportEditor(
    uid: number,
    source: ReportProfile | undefined,
    items: ReportProfile[],
    saved: (id: number) => void,
    supportsAppearance: boolean,
) {
    const updateCatalog = useReportCache()
    const document = useReportDocument(uid)
    const [defaults] = useState(() => templateDefaults(source, items))
    const form = useForm<TemplateFields, unknown, ReportDraft>({
        resolver: zodResolver(templateForm),
        defaultValues: defaults,
    })
    const [probability, strength] = useWatch({
        control: form.control,
        name: ['minPrb', 'minStrength'],
    })
    const preview = useReportPreview(uid, probability, strength)
    const create = useMutation({
        mutationKey: queryKeys.createReportTemplate,
        mutationFn: createReportTemplate,
        retry: false,
        onSuccess: async (item) => {
            await updateCatalog(item.id, item)
            saved(item.id)
        },
        onError: (error) => {
            const message = getNatsErrorMessage(error)
            if (message.includes('назван')) form.setError('name', {message}, {shouldFocus: true})
            toast.error('Не удалось сохранить шаблон', {description: message})
        },
    })
    const [logoLoading, setLogoLoading] = useState(false)
    const busy = create.isPending || document.pending || logoLoading
    function checkAppearance(draft: ReportDraft) {
        if (!draft.appearance || supportsAppearance) return true
        toast.error(
            'Сервер не поддерживает оформление шаблонов. Для работы с оформлением обновите API',
        )
        return false
    }
    const save = form.handleSubmit((draft) => {
        if (busy || !checkAppearance(draft)) return
        if (items.some((item) => item.name.toLowerCase() === draft.name.toLowerCase())) {
            form.setError(
                'name',
                {message: 'Шаблон с таким названием уже существует'},
                {shouldFocus: true},
            )
            return
        }
        create.mutate(draft)
    })
    function showPdf() {
        const {runId} = preview
        if (!runId || busy) return
        const values = form.getValues()
        const parsed = templateForm.safeParse({
            ...values,
            name: values.name.trim() || 'Протокол диагностирования',
        })
        if (!parsed.success) {
            void form.trigger()
            return
        }
        if (!checkAppearance(parsed.data)) return
        void document.open(async () => ({runId, reportId: 0, draft: parsed.data}))
    }
    return {form, preview, document, save, showPdf, busy, setLogoLoading, saving: create.isPending}
}

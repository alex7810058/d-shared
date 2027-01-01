import {useQuery} from '@tanstack/react-query'
import {toast} from 'sonner'

import {
    initialReportId,
    saveApplicationSettings,
    useApplicationSettings,
    type ReportDetails,
} from '@/entities/application-settings'
import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {getReportCatalog} from '../api/report-catalog'

/** Объединяет список доступных форм с настройками оператора на этом рабочем месте. */
export function useReportCatalog() {
    const userId = useSessionStore((state) => state.user?.id)
    const {defaultReportId = initialReportId, reportDetails} = useApplicationSettings(
        userId,
        ({defaultReportId, reportDetails}) => ({defaultReportId, reportDetails}),
    )
    const query = useQuery({queryKey: queryKeys.reportCatalog(userId), queryFn: getReportCatalog})
    const items = query.data?.items ?? []
    const details = query.data && {...query.data.details, ...reportDetails}

    function setDefault(id: number) {
        if (userId === undefined || !items.some((item) => item.id === id)) return
        if (!saveApplicationSettings(userId, {defaultReportId: id})) {
            toast.warning('Шаблон по умолчанию изменён только до закрытия программы')
        }
    }

    function saveDetails(edited: ReportDetails) {
        if (userId === undefined || !query.data) return
        const base = query.data.details
        const changes = Object.fromEntries(
            Object.entries(edited).filter(
                ([key, text]) => base[key as keyof ReportDetails] !== text,
            ),
        )
        if (!saveApplicationSettings(userId, {reportDetails: changes})) {
            toast.warning('ФИО и должность изменены только до закрытия программы')
        }
    }

    return {query, items, defaultReportId, details, setDefault, saveDetails}
}

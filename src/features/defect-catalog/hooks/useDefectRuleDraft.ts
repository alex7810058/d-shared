import {useEffect, useRef, useState, useTransition} from 'react'

import type {DefectPropertyDraft} from '../model/defect-properties'
import type {DefectEditSection} from '../model/defect-rule'

/** Открывает черновик правила и возвращает фокус при его закрытии. */
export function useDefectRuleDraft(
    sha: string | undefined,
    resetUpdate: () => void,
    properties?: DefectPropertyDraft,
) {
    const [draft, setDraft] = useState<{
        section: DefectEditSection
        sha: string
        properties?: DefectPropertyDraft
    }>()
    const [isOpening, startOpening] = useTransition()
    const ruleTrigger = useRef<HTMLButtonElement>(null)
    const repairsTrigger = useRef<HTMLButtonElement>(null)
    const fallbackFocus = useRef<HTMLDivElement>(null)
    const returnFocus = useRef<DefectEditSection | undefined>(undefined)

    useEffect(() => {
        if (draft || !returnFocus.current) return
        const trigger =
            returnFocus.current === 'rule' ? ruleTrigger.current : repairsTrigger.current
        const target = trigger ?? fallbackFocus.current
        returnFocus.current = undefined
        target?.focus()
    }, [draft])

    function open(section: DefectEditSection) {
        if (draft || isOpening || !sha) return
        resetUpdate()
        startOpening(() =>
            setDraft({section, sha, properties: section === 'rule' ? properties : undefined}),
        )
    }

    function close(section: DefectEditSection) {
        returnFocus.current = section
        setDraft(undefined)
    }

    return {draft, isOpening, open, close, ruleTrigger, repairsTrigger, fallbackFocus}
}

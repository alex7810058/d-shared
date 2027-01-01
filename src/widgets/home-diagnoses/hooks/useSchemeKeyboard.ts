import {useEffect, useRef, useState, type KeyboardEvent} from 'react'

import type {loadAggregateScheme} from '@/entities/aggregate'

type Elements = Awaited<ReturnType<typeof loadAggregateScheme>>['elements']

const target = '[data-scheme-target]'

/** Между деревом и схемой две панели, поэтому оба направления F6 ведут к соседней. */
function useSchemePanes() {
    const root = useRef<HTMLDivElement>(null)
    useEffect(() => {
        function switchPane(event: globalThis.KeyboardEvent) {
            const panel = root.current
            const element = event.target
            if (
                event.defaultPrevented ||
                event.key !== 'F6' ||
                event.altKey ||
                event.metaKey ||
                event.ctrlKey ||
                !panel ||
                panel.closest('[hidden]') ||
                !(element instanceof HTMLElement) ||
                element.closest(
                    'input,textarea,select,[contenteditable=true],[role=dialog],[role=menu]',
                )
            )
                return
            const tree = document.querySelector('aside[aria-label="Дерево оборудования"]')
            if (!tree || tree.closest('[hidden]')) return
            const inTree = tree.contains(element)
            if (
                !inTree &&
                !panel.closest('[data-slot=diagnosis-scheme]')?.contains(element) &&
                !panel.contains(element)
            )
                return
            const next = inTree
                ? (panel.querySelector<HTMLElement>(target + '[aria-pressed=true]') ??
                  panel.querySelector<HTMLElement>(target) ??
                  panel.querySelector<HTMLElement>('button'))
                : (tree.querySelector<HTMLElement>('[aria-current=true]') ??
                  tree.querySelector<HTMLElement>('button'))
            if (!next) return
            event.preventDefault()
            next.focus()
        }
        document.addEventListener('keydown', switchPane)
        return () => document.removeEventListener('keydown', switchPane)
    }, [])
    return root
}

/** Обходит блоки либо пометки внутри активной схемы. После Esc Tab снова свободно уводит фокус. */
export function useSchemeKeyboard(diagnosisKey?: string, elements: Elements = []) {
    const root = useSchemePanes()
    const [focused, setFocused] = useState<string>()
    const [hidden, setHidden] = useState<{key?: string}>()
    if (hidden && hidden.key !== diagnosisKey) setHidden(undefined)
    const notes = useRef(false)
    function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
        const el = event.currentTarget
        if (
            event.defaultPrevented ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey ||
            !root.current
        )
            return
        if (event.key === 'Escape') {
            event.preventDefault()
            setFocused(undefined)
            setHidden({key: diagnosisKey})
            return
        }
        if (event.key === ' ') {
            event.preventDefault()
            if (!event.repeat) notes.current = !notes.current
            if (!focused) setFocused(el.dataset.schemeTarget)
            return
        }
        if (event.key !== 'Tab' || !focused) return
        const buttons = Array.from(root.current.querySelectorAll<HTMLButtonElement>(target))
        const markers = buttons.filter((b) => /^(text|note):/.test(b.dataset.schemeTarget ?? ''))
        if (!markers.length) notes.current = false
        const byKey = new Map(buttons.map((b) => [b.dataset.schemeTarget, b]))
        const group = notes.current
            ? markers
            : elements.flatMap((element) => {
                  if (element.kind !== 'block') return []
                  const button = byKey.get('block:' + element.id)
                  return button ? [button] : []
              })
        if (!group.length) return
        const owner = elements.find((e) => e.kind + ':' + e.id === focused)?.blockId
        const currentKey =
            !notes.current && owner && !focused.startsWith('block:') ? 'block:' + owner : focused
        const current = group.findIndex((b) => b.dataset.schemeTarget === currentKey)
        const step = event.shiftKey ? -1 : 1
        const index =
            current < 0
                ? step === 1
                    ? 0
                    : group.length - 1
                : (current + step + group.length) % group.length
        const next = group[index]
        if (!next) return
        event.preventDefault()
        setFocused(next.dataset.schemeTarget)
        next.focus()
    }
    return {root, focused, setFocused, onKeyDown, showMarkers: !hidden}
}

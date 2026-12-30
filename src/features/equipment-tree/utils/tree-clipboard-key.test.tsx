import {fireEvent, render, screen} from '@testing-library/react'
import {expect, test, vi} from 'vitest'

import {Button} from '@/shared/ui/button'

import type {EquipmentNode} from '../model/equipment'
import type {TreeClipboard} from '../model/tree-clipboard'
import {treeClipboardKey} from './tree-clipboard-key'

const unit: EquipmentNode = {
    id: 'unit:12',
    sourceId: '12',
    name: 'Агрегат',
    parentId: 'placement:1',
    order: 1,
    kind: 'unit',
    children: [],
}

test.each([
    {code: 'KeyV', ctrlKey: true},
    {code: 'Insert', shiftKey: true},
])('вставка блока по $code доступна только на строке рабочего агрегата', (keys) => {
    const paste = vi.fn<TreeClipboard['paste']>()
    const clipboard = {
        copy: vi.fn<TreeClipboard['copy']>(),
        paste,
        busy: false,
        hasSource: false,
        hasBlock: true,
    }
    const row = (node: EquipmentNode, standard = false) => (
        <Button onKeyDown={(event) => treeClipboardKey(event, clipboard, node, standard)}>
            {node.name}
        </Button>
    )
    const {rerender} = render(row({...unit, kind: 'placement'}))
    const press = () => fireEvent.keyDown(screen.getByRole('button'), keys)
    expect(press()).toBe(true)
    rerender(row(unit, true))
    expect(press()).toBe(true)
    expect(paste).not.toHaveBeenCalled()
    rerender(row(unit))
    expect(press()).toBe(false)
    expect(paste).toHaveBeenCalledExactlyOnceWith({kind: 'unit', placementId: 1, afterUnitId: 12})
})

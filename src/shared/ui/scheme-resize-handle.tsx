import {MoveDiagonal2} from 'lucide-react'
import type {ComponentProps} from 'react'

import {Button} from './button'

export function SchemeResizeHandle(props: ComponentProps<typeof Button>) {
    return (
        <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Изменить размер схемы"
            title="Потяните угол или используйте стрелки ← и →"
            className="absolute right-0 bottom-0 z-30 size-7 cursor-nwse-resize touch-none rounded-sm"
            {...props}
        >
            <MoveDiagonal2 aria-hidden="true" />
        </Button>
    )
}

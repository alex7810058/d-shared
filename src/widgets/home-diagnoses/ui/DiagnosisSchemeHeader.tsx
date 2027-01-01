import {PanelBottom, PanelTop} from 'lucide-react'

import {Button} from '@/shared/ui/button'

export function DiagnosisSchemeHeader({
    schemeBottom,
    onChange,
}: {
    schemeBottom: boolean
    onChange?: (bottom: boolean) => void
}) {
    return (
        <div className="flex h-7 items-center justify-between gap-2 bg-gray-100 px-2">
            <h3 className="text-base font-semibold">Схема агрегата</h3>
            {onChange && (
                <fieldset className="flex gap-2" aria-label="Расположение схемы">
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-6"
                        aria-label="Схема сверху"
                        aria-pressed={!schemeBottom}
                        title="Схема сверху"
                        onClick={() => onChange(false)}
                    >
                        <PanelTop className={schemeBottom ? 'text-ink-muted' : 'text-primary'} />
                    </Button>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-6"
                        aria-label="Схема снизу"
                        aria-pressed={schemeBottom}
                        title="Схема снизу"
                        onClick={() => onChange(true)}
                    >
                        <PanelBottom className={schemeBottom ? 'text-primary' : 'text-ink-muted'} />
                    </Button>
                </fieldset>
            )}
        </div>
    )
}

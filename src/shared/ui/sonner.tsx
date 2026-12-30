import {
    CircleCheckIcon,
    InfoIcon,
    Loader2Icon,
    OctagonAlertIcon,
    TriangleAlertIcon,
} from 'lucide-react'
import {Toaster as Sonner, type ToasterProps} from 'sonner'

const Toaster = ({...props}: ToasterProps) => {
    return (
        <Sonner
            className="toaster group"
            richColors
            toastOptions={{classNames: {toast: 'p-5.25! text-[17px]!'}}}
            icons={{
                success: <CircleCheckIcon className="size-4" />,
                info: <InfoIcon className="size-4" />,
                warning: <TriangleAlertIcon className="size-4" />,
                error: <OctagonAlertIcon className="size-4" />,
                loading: <Loader2Icon className="size-4 animate-spin" />,
            }}
            style={
                {
                    '--normal-bg': '#eff6fb',
                    '--normal-text': '#214b68',
                    '--normal-border': '#c9dce9',
                    '--success-bg': '#edf7f0',
                    '--success-text': '#245b38',
                    '--success-border': '#c5dfcd',
                    '--info-bg': '#eff6fb',
                    '--info-text': '#214b68',
                    '--info-border': '#c9dce9',
                    '--error-bg': '#fee2e2',
                    '--error-text': '#7f1d1d',
                    '--error-border': '#f87171',
                    '--warning-bg': '#fbf6e9',
                    '--warning-text': '#775b24',
                    '--warning-border': '#eadcb8',
                    '--border-radius': 'var(--radius)',
                    '--width': 'min(463px, calc(100vw - 32px))',
                } as React.CSSProperties
            }
            {...props}
        />
    )
}

export {Toaster}

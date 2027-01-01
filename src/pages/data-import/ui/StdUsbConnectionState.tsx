export function StdUsbConnectionState({message}: {message?: string | null}) {
    return <output className="text-ink-muted block text-sm empty:hidden">{message}</output>
}

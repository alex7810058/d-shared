export function PlaceholderPage({title}: {title: string}) {
    return (
        <section className="w-full p-6 lg:px-16 lg:py-8">
            <h1 className="type-heading">{title}</h1>
            <div className="text-ink-muted border-gray-10 mt-8 border-t pt-8">
                <p>Раздел пока не реализован.</p>
            </div>
        </section>
    )
}

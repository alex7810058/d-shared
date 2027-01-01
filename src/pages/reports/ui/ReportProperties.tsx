import {Check} from 'lucide-react'

import type {ReportProfile} from '../api/report-catalog'
import {blockKeys, blockLabels} from '../model/template'
import {strengthFormat} from '../utils/utils'

/** Показывает параметры выбранной формы без загрузки диагноза или PDF. */
export function ReportProperties({profile}: {profile: ReportProfile}) {
    const blocks = blockKeys.filter((key) => profile.blocks?.[key] !== false)
    return (
        <section
            aria-label="Свойства шаблона"
            className="min-w-0 space-y-4 rounded-xl bg-white p-5 text-base @min-[760px]:sticky @min-[760px]:top-4"
        >
            <h2 className="text-lg leading-snug font-semibold wrap-anywhere">{profile.name}</h2>
            <dl className="grid grid-cols-[minmax(0,1fr)_fit-content(45%)] gap-x-3 gap-y-2">
                <dt className="wrap-anywhere">Минимальная вероятность</dt>
                <dd className="text-right font-medium capitalize">{profile.minPrb}</dd>
                <dt className="wrap-anywhere">Минимальная сила</dt>
                <dd className="text-right font-medium wrap-anywhere">
                    {strengthFormat.format(profile.minStrength)}
                </dd>
            </dl>
            <div className="border-gray-10 border-t pt-4">
                <h3 className="mb-2 font-semibold">Блоки отчёта</h3>
                {blocks.length ? (
                    <ul className="space-y-2">
                        {blocks.map((key) => (
                            <li key={key} className="flex items-center gap-2">
                                <Check aria-hidden className="text-primary size-5 shrink-0" />
                                {blockLabels[key]}
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p>Только дефекты</p>
                )}
            </div>
            {profile.appearance && (
                <div className="border-gray-10 space-y-2 border-t pt-4 wrap-anywhere whitespace-pre-line">
                    <h3 className="font-semibold">Оформление</h3>
                    {(profile.appearance.logo || profile.appearance.logoFrom) && (
                        <p>Логотип {profile.appearance.logoSide === 'left' ? 'слева' : 'справа'}</p>
                    )}
                    {profile.appearance.header && <p>{profile.appearance.header}</p>}
                    {profile.appearance.footer && <p>{profile.appearance.footer}</p>}
                    {profile.appearance.pageNumbers && <p>Нумерация страниц</p>}
                </div>
            )}
        </section>
    )
}

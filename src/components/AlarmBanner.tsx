import { t } from '../lib/i18n'

interface AlarmBannerProps {
  active: boolean
  threshold: number
}

export function AlarmBanner({ active, threshold }: AlarmBannerProps) {
  return (
    <div role="alert">
      {active && (
        <div className="absolute bottom-0 inset-x-0 px-4 py-3 bg-red-600 text-white text-center text-base font-bold">
          {t('Too loud: over {db} dB', { db: threshold })}
        </div>
      )}
    </div>
  )
}

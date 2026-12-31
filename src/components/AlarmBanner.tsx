interface AlarmBannerProps {
  active: boolean
  threshold: number
}

export function AlarmBanner({ active, threshold }: AlarmBannerProps) {
  return (
    <div role="alert">
      {active && (
        <div className="px-4 py-3 bg-red-600 text-white text-center text-base font-bold">
          Too loud: over {threshold} dB
        </div>
      )}
    </div>
  )
}

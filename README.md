# Decibel Meter

A professional, open-source decibel meter web app. Real-time sound pressure level measurement with frequency weighting, spectrum analysis, dosimetry, and data export. Runs entirely in the browser. Add to your iPhone home screen for a native-app experience.

**Live app:** [joachimth.github.io/decibel-meter](https://joachimth.github.io/decibel-meter/)

## Features

- **Every sample counts**: audio runs gap-free through time-domain A, C and Z filters in step with IEC 61672-1, so short sounds between screen updates are not missed
- **A, C and Z with fast, slow and impulse response, all measured at once**: switch during or after a measurement and every figure follows
- **Key figures**: Leq, min, max, LCpeak, Leq of the last minute, L10, L50, L90
- **Spectrum**: third-octave bands 20 Hz - 20 kHz with peak marks, exact frequency of the clearest tone, and a view over time
- **Noise dose**: EU/Denmark (2003/10/EC), NIOSH and OSHA, with 8-hour projection and time left
- **Level graph** of the whole measurement, however long, with a readout where you touch it
- **Noise diary**: finds the sounds that stand out from the background, with time, length and level
- **Select and zoom**: drag on the graph for the figures of just that stretch
- **Marks with notes** while measuring, and day, evening, night and hourly figures
- **Average spectrum** per measurement, also when comparing before and after
- **Backup** of all measurements to a file, and back
- **Calibration helper**: compare with a real meter for 10 seconds and type its reading. Warns when another microphone is used
- **Overload and signal warnings**: says so when the microphone clips, is processed by the device, or goes silent
- **Reverberation time (RT60)**: clap or pop a balloon, results in six octave bands with averaging
- **Saved measurements**: name, reopen, compare and share, stored on the device. Long measurements are backed up as they run
- **Sharing**: report as a picture, CSV (Danish spreadsheets get `;` and decimal commas) and JSON
- **Noise alarm**: on-screen warning over a chosen level, marked on the graph
- **Danish and English**
- **Works offline** and installs on the home screen
- **Privacy**: audio is processed on the device and never recorded or sent

## Tech Stack

- React 18 + TypeScript
- Vite 5 build tool
- Tailwind CSS 3
- Web Audio API (AudioWorklet for gap-free samples, measuring code in plain TypeScript)
- Vitest for testing
- GitHub Actions CI/CD to GitHub Pages

## Accuracy

Phone microphone sensitivity varies by device and model. The default full-scale reference is 115 dB SPL (typical for phone mics, which clip around 110-125 dB). This app provides reliable **relative** measurements for comparing noise levels. For **absolute SPL accuracy**, calibrate against a certified sound level meter using the calibration offset in Settings. The spectrum shows the weighted level of each band in dB SPL, so the bands add up to the gauge reading.

Tests check the A and C filters against the class 1 limits of IEC 61672-1 at 44.1 and 48 kHz, and the fast and slow response against its tone bursts. That covers the calculations only: the microphone decides the real accuracy, and the app is not an approved sound level meter.

Reverberation time follows the ISO 3382-2 method (octave bands, Schroeder integration, T30 or T20). It does not depend on calibration. A clap from one or two positions gives an estimate, not a certified measurement.

## Development

```bash
bun install
bun run dev        # local dev server on port 5174
bun run test       # run tests
bun run lint       # eslint
bun run build      # production build to dist/
```

## Architecture

```
src/
  main.tsx              Entry point
  App.tsx               Main app, tab routing, top bar
  index.css             Tailwind + custom styles
  types.ts              TypeScript types
  hooks/
    useAudioMeter.ts    Microphone -> AudioWorklet -> engine and spectrum -> React state
    useReverb.ts        Records an impulse from the microphone and analyses it
    useLocalStorage.ts  Persisted settings
  lib/
    engine.ts           Levels, Leq, percentiles, dose and the level log
    filters.ts          Time-domain A/C/Z weighting
    db.ts               Exact A/C/Z curves, used for the spectrum
    fft.ts              Power spectrum
    spectrum.ts         Third-octave bands, tone finder, meter ballistics
    analysis.ts         Noise events, periods and figures for a selection
    backup.ts           All measurements to and from one file
    series.ts           Reduces long measurements for drawing
    report.ts           Report picture
    i18n.ts, da.ts      Language and Danish texts
    reverb.ts           Impulse detection and reverberation time (RT60)
    settings.ts         Default settings and validation
    reference.ts        Sound level reference data, EU/NIOSH/OSHA dose calculation
    export.ts           CSV/JSON export, share sheet or download
  components/
    Gauge.tsx           Analog SVG gauge with needle, arc, ticks
    Spectrum.tsx        Third-octave bars and view over time
    HistoryGraph.tsx    SVG time-series line graph
    StatsBar.tsx        Key figures with explanations
    Dosimeter.tsx       Noise dose calculation display
    Reverb.tsx          Reverberation time measurement
    DecayGraph.tsx      Decay curve of the latest impulse
    Calibrator.tsx      Comparison with a real meter
    SettingsPanel.tsx   Weighting, response, calibration, range settings
    ReferenceLevels.tsx Sound level reference guide
    TabBar.tsx          Bottom tab navigation
    StartScreen.tsx     Permission/start screen
```

## License

MIT

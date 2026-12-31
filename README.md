# Decibel Meter

A professional, open-source decibel meter web app. Real-time sound pressure level measurement with frequency weighting, spectrum analysis, dosimetry, and data export. Runs entirely in the browser. Add to your iPhone home screen for a native-app experience.

**Live app:** [joachimth.github.io/decibel-meter](https://joachimth.github.io/decibel-meter/)

## Features

- **Real-time SPL meter** with analog-style gauge and digital readout
- **Frequency weighting**: A-weighting (human ear), C-weighting (high SPL), Z-weighting (flat)
- **Response time**: Slow (1s), Fast (125ms), Impulse (35ms rise / 1.5s decay)
- **Frequency spectrum analyzer**: 48-band logarithmic display, 20 Hz - 20 kHz
- **Level history graph**: time-series plot with min/max/avg overlays
- **Noise dosimeter**: OSHA and NIOSH standards, dose %, TWA, remaining exposure time
- **Reverberation time (RT60)**: clap or pop a balloon, results in six octave bands with averaging
- **Calibration**: adjustable dB offset for matching a reference sound level meter
- **Data export**: CSV and JSON download of measurement sessions
- **Saved measurements**: name, reopen, export and compare measurements, stored on the device
- **Noise alarm**: on-screen warning over a chosen level, with exceedances counted and marked on the graph
- **Screen stays on** while measuring, where the browser supports it
- **Reference levels**: built-in guide from threshold of hearing to instant damage
- **PWA support**: installable on iPhone/iPad via Add to Home Screen
- **Privacy**: audio is processed entirely on-device. No data leaves your device.

## Tech Stack

- React 18 + TypeScript
- Vite 5 build tool
- Tailwind CSS 3
- Web Audio API (AnalyserNode + frequency-domain weighting)
- Vitest for testing
- GitHub Actions CI/CD to GitHub Pages

## Accuracy

Phone microphone sensitivity varies by device and model. The default full-scale reference is 115 dB SPL (typical for phone mics, which clip around 110-125 dB). This app provides reliable **relative** measurements for comparing noise levels. For **absolute SPL accuracy**, calibrate against a certified sound level meter using the calibration offset in Settings. The spectrum shows the weighted level of each band in dB SPL, so the bands add up to the gauge reading.

The A-weighting filter follows the IEC 61672-1 standard (applied to the FFT bins).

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
    useAudioMeter.ts    Core audio engine: getUserMedia -> AnalyserNode -> weighting -> dB
    useReverb.ts        Records an impulse from the microphone and analyses it
    useLocalStorage.ts  Persisted settings
  lib/
    db.ts               dB math, A/C/Z weighting, time weighting, peak level
    spectrum.ts         FFT bins to logarithmic SPL bands
    reverb.ts           Impulse detection and reverberation time (RT60)
    settings.ts         Default settings and validation
    reference.ts        Sound level reference data, OSHA/NIOSH dose calculation
    export.ts           CSV/JSON export + file download
  components/
    Gauge.tsx           Analog SVG gauge with needle, arc, ticks
    Spectrum.tsx        Logarithmic FFT bar display
    HistoryGraph.tsx    SVG time-series line graph
    StatsBar.tsx        Min/Avg/Max/Peak readout
    Dosimeter.tsx       Noise dose calculation display
    Reverb.tsx          Reverberation time measurement
    DecayGraph.tsx      Decay curve of the latest impulse
    SettingsPanel.tsx   Weighting, response, calibration, range settings
    ReferenceLevels.tsx Sound level reference guide
    TabBar.tsx          Bottom tab navigation
    StartScreen.tsx     Permission/start screen
```

## License

MIT

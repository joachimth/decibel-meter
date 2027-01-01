/** Danish texts, keyed by the English text in the code. A test checks that none are missing. */
export const da: Record<string, string> = {
  // Tabs and top bar
  Meter: 'Måler',
  Spectrum: 'Spektrum',
  Dose: 'Dosis',
  Reverb: 'Klang',
  History: 'Historik',
  Settings: 'Opsæt',
  STOPPED: 'STOPPET',
  MEASURING: 'MÅLER',
  'NO SOUND': 'INGEN LYD',
  START: 'START',
  STOP: 'STOP',
  'Reset measurement': 'Nulstil måling',
  'Delete?': 'Slet?',

  // Start screen
  'Decibel Meter': 'Decibelmåler',
  'Sound level, frequencies, noise dose and reverberation': 'Lydniveau, frekvenser, støjdosis og efterklang',
  'Measures every moment of the sound in A, C and Z': 'Måler hvert øjeblik af lyden i A, C og Z',
  'Shows which frequencies and tones you hear': 'Viser, hvilke frekvenser og toner du hører',
  'Compares with noise limits in the EU and the US': 'Sammenligner med støjgrænser i EU og USA',
  'Saves, compares and shares your measurements': 'Gemmer, sammenligner og deler dine målinger',
  'START MEASURING': 'START MÅLING',
  'The app asks for the microphone. The sound is never recorded or sent anywhere.':
    'Appen beder om adgang til mikrofonen. Lyden bliver aldrig optaget eller sendt nogen steder hen.',

  // Errors
  'Microphone access was denied. Allow it in your browser settings and try again.':
    'Appen fik ikke adgang til mikrofonen. Giv adgang i browserens indstillinger, og prøv igen.',
  'No microphone was found.': 'Der blev ikke fundet en mikrofon.',
  'This browser does not give access to the microphone. HTTPS is required.':
    'Browseren giver ikke adgang til mikrofonen. Det kræver HTTPS.',
  'The microphone could not be started. Close other apps that use it, or update the browser.':
    'Mikrofonen kunne ikke startes. Luk andre apps, der bruger den, eller opdater browseren.',
  'The microphone was disconnected. Press START to continue the measurement.':
    'Mikrofonen blev afbrudt. Tryk på START for at fortsætte målingen.',
  'Too loud for the microphone. The real level is higher than shown.':
    'For højt for mikrofonen. Det rigtige niveau er højere end vist.',
  'Too loud: over {db} dB': 'For højt: over {db} dB',
  "The screen can't be kept on here. Measuring pauses if the phone locks, so turn off auto-lock for long measurements.":
    'Skærmen kan ikke holdes tændt her. Målingen stopper, hvis telefonen låser, så slå autolås fra ved lange målinger.',

  // Meter
  'Frequency weighting': 'Frekvensvægtning',
  'Response time': 'Reaktionstid',
  fast: 'hurtig',
  slow: 'langsom',
  impulse: 'impuls',
  Average: 'Gennemsnit',
  avg: 'gns.',
  Min: 'Min',
  Max: 'Maks',
  Peak: 'Spids',
  'Last min': 'Sidste min',
  'What do the numbers mean?': 'Hvad betyder tallene?',
  'Average by sound energy since the start. This is the figure noise limits use.':
    'Gennemsnit af lydens energi siden start. Det er det tal, støjgrænser bruger.',
  'Lowest level.': 'Laveste niveau.',
  'Highest level.': 'Højeste niveau.',
  'Highest instant of the sound wave itself. Bangs can harm hearing above 135 dB(C).':
    'Selve lydbølgens højeste øjeblik. Brag kan skade hørelsen over 135 dB(C).',
  'Average of the last minute.': 'Gennemsnit af det sidste minut.',
  'Exceeded 10% of the time: the loud moments.': 'Overskredet 10 % af tiden: de høje øjeblikke.',
  'Exceeded half of the time: the typical level.': 'Overskredet halvdelen af tiden: det typiske niveau.',
  'Exceeded 90% of the time: the background noise.': 'Overskredet 90 % af tiden: baggrundsstøjen.',
  'Noise alarm at {db} dB': 'Støjalarm ved {db} dB',
  'Noise alarm is off': 'Støjalarmen er slået fra',
  'Exceeded {n}×': 'Overskredet {n}×',
  'Not exceeded': 'Ikke overskredet',
  'Set up': 'Indstil',

  // Reference levels
  'What does the level compare to?': 'Hvad svarer niveauet til?',
  NOW: 'NU',
  'Hearing safety:': 'Pas på hørelsen:',
  '85 dB(A) is safe for about 8 hours a day, 94 dB for 1 hour and 100 dB for 15 minutes.':
    '85 dB(A) kan man tåle i cirka 8 timer om dagen, 94 dB i 1 time og 100 dB i 15 minutter.',
  'Threshold of hearing': 'Høretærsklen',
  'Barely audible': 'Knap hørbart',
  Breathing: 'Vejrtrækning',
  'Near-silent room': 'Næsten lydløst rum',
  Whisper: 'Hvisken',
  'Whispering at 1m': 'Hvisken på 1 m afstand',
  'Very quiet': 'Meget stille',
  'Quiet bedroom, library': 'Stille soveværelse, bibliotek',
  Quiet: 'Stille',
  'Quiet office, bird calls': 'Stille kontor, fuglesang',
  'Moderate quiet': 'Ret stille',
  'Quiet suburb, light rain': 'Stille villavej, let regn',
  'Normal conversation': 'Almindelig samtale',
  'Talking at 1m, dishwasher': 'Tale på 1 m afstand, opvaskemaskine',
  Loud: 'Højt',
  'Vacuum cleaner, busy office': 'Støvsuger, travlt kontor',
  'Very loud': 'Meget højt',
  'City traffic, alarm clock': 'Bytrafik, vækkeur',
  'Hearing damage threshold': 'Grænse for høreskade',
  '8 hours a day is the limit': '8 timer om dagen er grænsen',
  'Lawn mower, motorcycle': 'Plæneklipper, motorcykel',
  'Extremely loud': 'Ekstremt højt',
  'Jackhammer, subway train': 'Trykluftbor, metrotog',
  Dangerous: 'Farligt',
  'Rock concert, car horn': 'Rockkoncert, bilhorn',
  'Pain threshold': 'Smertegrænse',
  'Thunderclap, jet takeoff at 100m': 'Tordenskrald, jetfly der letter på 100 m afstand',
  Pain: 'Smerte',
  'Air raid siren': 'Luftalarm tæt på',
  'Instant hearing damage': 'Høreskade med det samme',
  'Gunshot, rocket launch': 'Skud, raketaffyring',

  // Spectrum
  'Press START to see the spectrum': 'Tryk på START for at se spektret',
  'No sound from the microphone': 'Ingen lyd fra mikrofonen',
  'Clear tone': 'Tydelig tone',
  'No clear tone': 'Ingen tydelig tone',
  View: 'Visning',
  Now: 'Nu',
  now: 'nu',
  'Over time': 'Over tid',
  'Frequency spectrum': 'Frekvensspektrum',
  'Third-octave bands in Hz, {w}-weighted': '1/3-oktavbånd i Hz, {w}-vægtet',

  // Dose
  "Share of a day's noise limit": 'Andel af en dags støjgrænse',
  'If it goes on for 8 hours': 'Hvis det fortsætter i 8 timer',
  'Time left to 100%': 'Tid tilbage til 100 %',
  'Average (LAeq)': 'Gennemsnit (LAeq)',
  'Spread over 8 hours (LEX,8h)': 'Fordelt på 8 timer (LEX,8h)',
  'Spread over 8 hours (TWA)': 'Fordelt på 8 timer (TWA)',
  'Peak (LCpeak)': 'Spidsværdi (LCpeak)',
  Measured: 'Målt',
  'over 24 h': 'over 24 t',
  '{h} h {m} min': '{h} t {m} min',
  '{m} min': '{m} min',
  '{s} s': '{s} s',
  'The noise limit for a day is used up. Leave the noise or wear hearing protection.':
    'Støjgrænsen for en dag er brugt op. Gå væk fra støjen, eller brug høreværn.',
  'A peak was over 137 dB(C). That can harm hearing at once.':
    'En spidsværdi var over 137 dB(C). Det kan skade hørelsen med det samme.',
  'Over 80 dB(A) for the day. Hearing protection is a good idea.': 'Over 80 dB(A) for dagen. Høreværn er en god idé.',
  'EU rules, also used in Denmark: 85 dB(A) over 8 hours is 100%, and every 3 dB more halves the time. From 80 dB(A) hearing protection must be available. Peaks count from 135 dB(C).':
    'EU-regler, som også gælder i Danmark: 85 dB(A) over 8 timer er 100 %, og hver gang niveauet stiger 3 dB, halveres tiden. Over 80 dB(A) skal der være høreværn til rådighed. Spidsværdier tæller fra 135 dB(C).',
  'US recommendation: 85 dB(A) over 8 hours is 100%, and every 3 dB more halves the time. Sound below 80 dB is not counted.':
    'Amerikansk anbefaling: 85 dB(A) over 8 timer er 100 %, og hver gang niveauet stiger 3 dB, halveres tiden. Lyd under 80 dB tæller ikke med.',
  'US law: 90 dB(A) over 8 hours is 100%, and every 5 dB more halves the time. Sound below 80 dB is not counted.':
    'Amerikansk lov: 90 dB(A) over 8 timer er 100 %, og hver gang niveauet stiger 5 dB, halveres tiden. Lyd under 80 dB tæller ikke med.',
  'A phone gives a good idea of the noise, but cannot document that a workplace follows the rules.':
    'En telefon giver et godt billede af støjen, men kan ikke dokumentere, at en arbejdsplads overholder reglerne.',

  // Reverberation
  'Quiet please': 'Vær stille',
  'Listening to the background noise': 'Lytter til baggrundsstøjen',
  'Clap now': 'Klap nu',
  'One hard clap, then stay quiet': 'Ét hårdt klap, og vær så stille',
  'Stay quiet': 'Bliv ved med at være stille',
  'Recording how the sound dies out': 'Måler, hvordan lyden dør ud',
  'Reverberation time (RT60)': 'Efterklangstid (RT60)',
  'Too much background noise at 500 Hz or 1 kHz. Clap harder.':
    'For meget baggrundsstøj ved 500 Hz eller 1 kHz. Klap hårdere.',
  '1 clap': '1 klap',
  'Average of {n} claps': 'Gennemsnit af {n} klap',
  'How long does sound linger here?': 'Hvor længe hænger lyden i rummet?',
  'Put the phone down, stand at least 2 m away if you can, and clap once or pop a balloon.':
    'Læg telefonen fra dig, stil dig mindst 2 m væk, hvis du kan, og klap én gang, eller spræng en ballon.',
  'That clap could not be measured. It must be a single loud sound in a quiet room. Clap harder or use a balloon.':
    'Det klap kunne ikke måles. Det skal være én høj lyd i et stille rum. Klap hårdere, eller brug en ballon.',
  'The sound was too loud for the microphone. Move further away from the phone.':
    'Lyden var for høj for mikrofonen. Gå længere væk fra telefonen.',
  Cancel: 'Annuller',
  'Measure again': 'Mål igen',
  'Measure reverberation': 'Mål efterklang',
  'Remove last': 'Fjern sidste',
  Clear: 'Ryd',
  'Reverberation time by frequency': 'Efterklangstid pr. frekvens',
  'The latest clap was not loud enough above the background at {band}.':
    'Det seneste klap var ikke højt nok over baggrunden ved {band}.',
  'RT60 is the time it takes sound to drop by 60 dB. The main figure is the average of 500 Hz and 1 kHz. Measure 3 to 5 times from different places in the room. Claps hold little bass, so the lowest bands often need a balloon.':
    'RT60 er den tid, det tager lyden at falde 60 dB. Hovedtallet er gennemsnittet af 500 Hz og 1 kHz. Mål 3 til 5 gange fra forskellige steder i rummet. Klap har ikke meget bas, så de laveste bånd kræver ofte en ballon.',
  'Decay of the latest clap': 'Det seneste klap dør ud',
  '{db} dB at {s} s': '{db} dB ved {s} s',
  'Sound level over time after the clap': 'Lydniveau over tid efter klappet',
  'Very dry, like a recording studio': 'Meget tørt, som et lydstudie',
  'Well damped, speech is easy to follow': 'Godt dæmpet, tale er let at forstå',
  'Lively, a bit hard for conversation': 'Livligt, lidt svært at samtale i',
  'Echoey, speech gets blurred': 'Rungende, tale bliver utydelig',
  'Very long, like a church or large hall': 'Meget lang, som en kirke eller en stor sal',

  // History and saved measurements
  'Collecting data…': 'Samler data…',
  'Press START to see the level over time': 'Tryk på START for at se niveauet over tid',
  'Touch the graph to read it': 'Rør ved grafen for at aflæse den',
  'max {db}': 'maks {db}',
  'Level over time': 'Niveau over tid',
  Level: 'Niveau',
  'Up to max': 'Op til maks',
  Alarm: 'Alarm',
  Report: 'Rapport',
  'Stop the measurement to save it.': 'Stop målingen for at gemme den.',
  'Measurement saved.': 'Målingen er gemt.',
  'Save measurement': 'Gem måling',
  'Note (optional)': 'Note (valgfri)',
  Note: 'Note',
  Name: 'Navn',
  Save: 'Gem',
  'Saving…': 'Gemmer…',
  'Could not save. The browser may be out of space or in private mode. Export the measurement instead.':
    'Kunne ikke gemme. Browseren mangler måske plads eller er i privat tilstand. Eksportér målingen i stedet.',
  'Saved measurements': 'Gemte målinger',
  'Recovered measurement': 'Genskabt måling',
  Compare: 'Sammenlign',
  Done: 'Færdig',
  'Choose two measurements to compare.': 'Vælg to målinger, du vil sammenligne.',
  'Save changes': 'Gem ændringer',
  'Delete this measurement?': 'Vil du slette målingen?',
  Delete: 'Slet',
  'Delete…': 'Slet…',
  'Could not load this measurement.': 'Målingen kunne ikke hentes.',
  'Could not store the change. Try again.': 'Ændringen kunne ikke gemmes. Prøv igen.',
  'Could not load the graph.': 'Grafen kunne ikke hentes.',
  Change: 'Ændring',
  'alarm limit exceeded {n}×': 'alarmgrænsen overskredet {n}×',
  'These were measured with different weighting, response time or calibration, so the numbers are not directly comparable.':
    'De to er målt med forskellig vægtning, reaktionstid eller kalibrering, så tallene kan ikke sammenlignes direkte.',
  'Levels of the two measurements over time': 'De to målingers niveau over tid',

  // Report
  'measured {time}': 'målt i {time}',
  'Average level (L{w}eq)': 'Gennemsnitligt niveau (L{w}eq)',
  'Weighting {w}': 'Vægtning {w}',
  'response {r}': 'reaktionstid {r}',
  'not calibrated': 'ikke kalibreret',
  'calibrated {db} dB': 'kalibreret {db} dB',
  'Measured with a phone or computer, not an approved sound level meter.':
    'Målt med en telefon eller computer, ikke en godkendt lydmåler.',
  'The result is a guide and can be several dB off.': 'Resultatet er vejledende og kan være flere dB forkert.',

  // Settings
  Calibration: 'Kalibrering',
  'Calibrated with "{a}", but now measuring with "{b}". Calibrate again.':
    'Kalibreret med "{a}", men måler nu med "{b}". Kalibrér igen.',
  'Adjust by hand': 'Justér selv',
  'Put a real sound level meter next to the phone, set it to dB({w}), and play a steady noise. Start both at the same time.':
    'Læg en rigtig lydmåler ved siden af telefonen, sæt den til dB({w}), og afspil en jævn støj. Start begge samtidig.',
  'Measure for {s} seconds': 'Mål i {s} sekunder',
  'Measuring, {s} s left': 'Måler, {s} s tilbage',
  'What average did the other meter show, in dB({w})?': 'Hvilket gennemsnit viste den anden måler, i dB({w})?',
  Use: 'Brug',
  'That is too far from what the phone measured. Check the number and the weighting.':
    'Det er for langt fra det, telefonen målte. Tjek tallet og vægtningen.',
  'Calibrated. The app now shows the same as the other meter.': 'Kalibreret. Appen viser nu det samme som den anden måler.',
  Microphone: 'Mikrofon',
  'Shown when a measurement has been started.': 'Vises, når en måling er startet.',
  'This microphone adjusts the sound itself, for example the volume. The levels can be wrong.':
    'Mikrofonen ændrer selv på lyden, for eksempel styrken. Niveauerne kan være forkerte.',
  "Use the phone's own microphone. Headsets and earbuds are made for speech and measure wrong.":
    'Brug telefonens egen mikrofon. Headsets og ørepropper er lavet til tale og måler forkert.',
  'Noise alarm': 'Støjalarm',
  On: 'Til',
  Off: 'Fra',
  'Limit (dB {w})': 'Grænse (dB {w})',
  'Seconds over limit': 'Sekunder over grænsen',
  'Shows a red warning when the level stays over the limit. There is no sound, since the microphone would measure it.':
    'Viser en rød advarsel, når niveauet bliver ved med at være over grænsen. Der er ingen lyd, for den ville mikrofonen måle med.',
  'Like the ear': 'Som øret',
  'With bass': 'Med bas',
  Everything: 'Det hele',
  'Scale on meter and graph': 'Skala på måler og graf',
  'From (dB)': 'Fra (dB)',
  'To (dB)': 'Til (dB)',
  'Height of the spectrum': 'Spektrets højde',
  Language: 'Sprog',
  Automatic: 'Automatisk',
  'Reset settings and calibration': 'Nulstil indstillinger og kalibrering',
  'How accurate is it?': 'Hvor præcis er den?',
  'The calculations follow the standard for sound level meters (IEC 61672-1). The microphone is the weak link: without calibration the level can be 5 to 10 dB off. Comparing two places or times with the same phone is much more reliable.':
    'Beregningerne følger standarden for lydmålere (IEC 61672-1). Mikrofonen er det svage led: Uden kalibrering kan niveauet være 5 til 10 dB forkert. Det er langt mere pålideligt at sammenligne to steder eller tidspunkter med den samme telefon.',
  'Very quiet rooms (below about 30 dB) and very loud sound (above about 110 dB) are beyond most phones.':
    'Meget stille rum (under cirka 30 dB) og meget høj lyd (over cirka 110 dB) er mere, end de fleste telefoner kan måle.',
}

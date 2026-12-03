# Trailer

`the-final-office-trailer.mp4` er en trailer på 38,5 sekunder i 1920×1080 og 60 bilder i sekundet.

Den er ikke et skjermopptak. `director.js` kjører det ekte spillet bilde for bilde med en styrt klokke, spiller minispillene med små roboter, og legger zoom, risting og tekst oppå. Derfor blir hvert opptak likt, og et klipp kan endres uten å gjøre resten på nytt for hånd.

## Lag den på nytt

Krever Node, ffmpeg og Chrome.

```bash
npm run dev -- --port 5199 --strictPort    # i et eget terminalvindu, la den stå
bash trailer/tools/make.sh                 # bilder, lyd og MP4 (noen minutter)
bash trailer/tools/make.sh mix             # bare lydmiks og koding, bildene gjenbrukes
bash trailer/tools/make.sh audio           # ta opp spillets musikk og lyder på nytt
```

Bildene (ca. 650 MB) havner i en midlertidig mappe utenfor repoet. Ikke endre filer under `src/` mens den kjører: da laster dev-serveren siden på nytt midt i opptaket.

Vil du bare se på ett klipp, kan du sette `TRAILER_QUERY="only=chatgpt"` (navnene står i `director.js`), eller `TRAILER_QUERY="stride=12"` for en rask gjennomgang der bare hvert tolvte bilde lagres.

## Filene

| Fil | Hva den gjør |
| --- | --- |
| `director.js` | Traileren, klipp for klipp: oppsett, robotene som spiller, kamera, tekst og lydhendelser. |
| `index.html` | Siden som kjører `director.js`. |
| `audio.html` | Tar opp spillets egen musikk og lydeffekter, klipp for klipp. |
| `tools/make.sh` | Kjører alt i riktig rekkefølge. |
| `tools/server.mjs` | Tar imot bilder og lyd fra sidene og skriver dem til disk. |
| `tools/mix.mjs` | Lager lydsporet fra lydhendelsene: stemmer, musikk og effekter. Musikken dempes når noen snakker. |
| `tools/elevenlabs.mjs` | Hjelper for stemmer og lydeffekter fra ElevenLabs. |
| `assets/vo/` | Stemmene. `n1`–`n5` er fortelleren, `t1`–`t5` er Thorvald. |
| `assets/sfx/` | Trailereffekter: smell, stigning, sus og glitch. |
| `assets/game/` | Opptak av spillets egen musikk og lyder. |

## Stemmene

Alle replikkene er på norsk og laget med ElevenLabs: modell `eleven_v4`, stemmen «Martin» (Oslo). Begge rollene bruker samme stemme. Fortelleren er senket i toneleie etterpå, og Thorvald er gjort raskere, så de høres ut som to personer.

| Fil | Hvem | Replikk |
| --- | --- | --- |
| `n1` | Forteller | I en verden... der den endelige versjonen... aldri er endelig. |
| `t1` | Thorvald | Er den endelige versjonen ferdig snart?! |
| `n2a`, `n2b` | Forteller | Én konsulent. / Én frist. |
| `t2` | Thorvald | Bare en liten endring til! |
| `n3a`, `n3b`, `n3c` | Forteller | Fiks buggene. / Unngå sjefen. / Lever før klokka seksten. |
| `t3` | Thorvald | Bruker du ChatGPT?! I mitt prosjekt?! |
| `t4` | Thorvald | Hvorfor er den ikke grønn?! |
| `n4` | Forteller | The Final Office. |
| `n5` | Forteller | Ute nå. Helt til kravene endrer seg. |
| `t5` | Thorvald | Er den ferdig nå?! |

Fortellerens replikker begynner med `[dramatic]` i teksten som sendes til ElevenLabs, og Thorvalds med `[angry, shouting]`. Etterpå er stillhet klippet bort, og tempoet er økt med 5–15 %.

For å lage en replikk på nytt trenger `tools/elevenlabs.mjs` en nøkkel, enten i `ELEVENLABS_API_KEY` eller i en `.env`-fil som `ELEVENLABS_ENV_FILE` peker på. Nøkkelen skal ikke inn i dette repoet.

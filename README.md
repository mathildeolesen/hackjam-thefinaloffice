# The Final Office

Et 2D-spill i pikselkunst der du spiller en utvikler som må levere den endelige versjonen før klokka 16, mens sjefen Thorvald og kollegene stadig kommer med nye oppgaver og avbrytelser. Laget til hackjam.


## Spill The Final Office

**Vil du se hvordan første versjon så ut?** [Spill originalversjonen fra Hack & Jam 2026 (v1.0)](https://mathildeolesen.github.io/hackjam-thefinaloffice/v1.0/)

**Klar for en runde på kontoret slik det er nå?** [Spill nyeste versjon](https://mathildeolesen.github.io/hackjam-thefinaloffice/)  
Her finner du et forbedret spill etter hvert som kontoret utvikles videre, blant annet *nye oppgaver*, *oppgradert grafikk*, og mye mer!


## Kjør spillet lokalt

Krever Node.js 20 eller nyere.

```bash
npm install
npm run dev
```

Åpne adressen Vite skriver ut (vanligvis http://localhost:5173).

Bygg en statisk versjon til `dist/` med `npm run build`.

## Slik spiller du

| Tast | Hva den gjør |
| --- | --- |
| WASD / piltaster | Gå |
| E | Ta et issue fra en kollega og spill minispillet, eller be en lagkamerat om hjelp |
| Space | Gjem deg under pulten (og reis deg igjen) |
| N | Si nei når noen vil snakke med deg |
| P / Esc | Pause |
| M | Lyd av og på |
| Z | Bytt mellom oversikt og nærbilde på kontoret |

Fyll progressbaren før klokka 16. Den synker hele tiden fordi kravene endrer seg, og blir den tom, har du gjort en drittjobb. Full bar betyr at versjonen er levert, og neste dag kommer en ny «final».

Fra dag 2 har hver dag en **dagens vri** som står på den svarte skjermen før dagen starter, for eksempel en kollega som følger ekstra godt med, halve kontoret på teambuilding eller en frist som er flyttet.

Minispillene handler om kode, men du trenger ikke å kunne lese kode for å løse dem. Skjermen sier alltid hva du skal se etter: en bug-rapport i «Finn buggen», en sjekkliste i kodegjennomgangen og et markert navn i merge-konflikten.

## Hovedpersoner

| Hovedperson | Profil | Fart | IQ | Boldness | Som lagkamerat |
| --- | --- | --- | --- | --- | --- |
| Blazej | Den raske | Høy | Lav | Middels | Henter kaffe: du går fortere |
| Mathilde | Den smarte | Middels | Høy | Lav | Låner deg gummianda: hint i neste minispill |
| Torstein | Den frekke | Lav | Middels | Høy | Låner deg hodetelefonene: ingen snakker til deg |

De to du ikke velger, sitter på kontoret som kolleger. De avbryter deg aldri. Gå bort og trykk E når de har et skilt over hodet, så hjelper de deg.

## Kode

- Phaser 3 + TypeScript + Vite. Mesteparten av grafikken og all 8-bit-musikken lages i koden. Portrettene og kontorspriter for Blazej, Mathilde, Torstein og Thorvald lastes inn fra PNG-filer.
- Kontorspriter i `src/art/office/` bruker 2× oppløsning. De samme bildefilene brukes i oversikten og i nærbildet.
- `src/config.ts` har alle balansetall (dagens lengde, hvor fort baren synker, poeng).
- `src/core/GameState.ts` eier klokka, progressbaren, boostere, hendelser og samtaler.
- `src/core/flow.ts` styrer overgangene mellom scenene og starter minispillene.
- `src/minigames/` har ett minispill per fil, alle bygget på `BaseMinigame.ts`.
- `src/data/lore.ts` har all tekst og historie i spillet.
- `src/data/dayTwists.ts` har «dagens vri». En ny vri er en tittel, en setning og tallene den endrer.
- `src/data/teammates.ts` sier hva hver lagkamerat hjelper med.

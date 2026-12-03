# The Final Office

Et 2D-spill i pikselkunst der du spiller en utvikler som må levere den endelige versjonen før klokka 16, mens sjefen Thorvald og kollegene stadig kommer med nye oppgaver og avbrytelser. Laget til hackjam.

## Kjør spillet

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
| E | Ta et issue fra en kollega og spill minispillet |
| Space | Gjem deg under pulten (og reis deg igjen) |
| N | Si nei når noen vil snakke med deg |
| P / Esc | Pause |
| M | Lyd av og på |

Fyll progressbaren før klokka 16. Den synker hele tiden fordi kravene endrer seg, og blir den tom, har du gjort en drittjobb. Full bar betyr at versjonen er levert, og neste dag kommer en ny «final».

## Hovedpersoner

| Hovedperson | Profil | Fart | IQ | Boldness |
| --- | --- | --- | --- | --- |
| Blazej | Den raske | Høy | Lav | Middels |
| Mathilde | Den smarte | Middels | Høy | Lav |
| Torstein | Den frekke | Lav | Middels | Høy |

## Kode

- Phaser 3 + TypeScript + Vite. All grafikk unntatt portrettene og all 8-bit-musikk lages i koden.
- `src/config.ts` har alle balansetall (dagens lengde, hvor fort baren synker, poeng).
- `src/core/GameState.ts` eier klokka, progressbaren, boostere, hendelser og samtaler.
- `src/core/flow.ts` styrer overgangene mellom scenene og starter minispillene.
- `src/minigames/` har ett minispill per fil, alle bygget på `BaseMinigame.ts`.
- `src/data/lore.ts` har all tekst og historie i spillet.

import Phaser from 'phaser';
import { BaseMinigame } from './BaseMinigame';
import { COLORS, CSS, termText } from '../ui/theme';
import { Audio } from '../audio/Audio';

/**
 * One possible bug: replaces `line` (0-based) of the clean snippet with `bad`.
 * `clue` is shown from the start in the bug report: it says in plain words what
 * to look for, so the game is a search and not a code-reading test. It must
 * point at one line only, also when the other bugs of the snippet are in.
 * `note` is the short explanation shown once the bug is found.
 */
interface BugOption {
  line: number;
  bad: string;
  note: string;
  clue: string;
}

interface Snippet {
  file: string;
  lines: string[];
  bugs: BugOption[];
}

// Level 1: ~6 lines, 1 bug picked from the options.
const SMALL: Snippet[] = [
  {
    file: 'release.ts',
    lines: [
      'function pakkRelease(filer: Fil[]) {',
      '  let bytes = 0;',
      '  for (let i = 0; i < filer.length; i++) {',
      '    bytes += filer[i].size;',
      '  }',
      '  return bytes;',
      '}',
    ],
    bugs: [
      { line: 2, bad: '  for (let i = 0; i <= filer.length; i++) {', note: '<= går ett hakk forbi lista', clue: 'Løkka går ett hakk for langt: finn <=' },
      { line: 3, bad: '    bytes += filer[0].size;', note: 'feil indeks: alltid filer[0]', clue: 'filer[0] brukes der det skal stå filer[i]' },
      { line: 5, bad: '  return filer.length;', note: 'returnerer antall, ikke bytes', clue: 'Funksjonen returnerer filer.length, ikke bytes' },
    ],
  },
  {
    file: 'levering.ts',
    lines: [
      'function erLevert(rel: Release) {',
      '  const tag = rel.tag;',
      '  if (tag === kunde.godkjentTag) {',
      '    return true;',
      '  }',
      '  return false;',
      '}',
    ],
    bugs: [
      { line: 2, bad: '  if (tag = kunde.godkjentTag) {', note: '= tilordner, skal være ===', clue: 'En if bruker = der det skal stå ===' },
      { line: 1, bad: '  const tag = "final";', note: 'hardkodet "final"-tag', clue: 'tag er satt til teksten "final" for hånd' },
      { line: 3, bad: '    return "final";', note: 'returnerer tekst, ikke true', clue: 'En return gir "final" i stedet for true' },
    ],
  },
  {
    file: 'deploy.ts',
    lines: [
      'async function deploy(build: Build) {',
      '  const ok = await kjorTester(build);',
      '  if (ok) {',
      '    await publiser(build);',
      '  }',
      '  return ok;',
      '}',
    ],
    bugs: [
      { line: 1, bad: '  const ok = kjorTester(build);', note: 'mangler await: Promise er truthy', clue: 'kjorTester(build) mangler await foran seg' },
      { line: 2, bad: '  if (!ok) {', note: 'snudd: deployer når tester feiler', clue: 'Et ! har snudd en if på hodet' },
      { line: 3, bad: '    await publiser(forrigeBuild);', note: 'feil variabel: forrigeBuild', clue: 'forrigeBuild publiseres i stedet for build' },
    ],
  },
  {
    file: 'versjon.ts',
    lines: [
      'function nesteVersjon(n: number) {',
      '  const neste = n + 1;',
      '  logg("bygger versjon", neste);',
      '  return "final_v" + neste;',
      '}',
      'const v = nesteVersjon(sist.nr);',
    ],
    bugs: [
      { line: 3, bad: '  return "final_v" + n;', note: 'feil variabel: n, ikke neste', clue: 'return bruker n der det skal stå neste' },
      { line: 1, bad: '  const neste = n - 1;', note: 'teller baklengs, skal være +1', clue: 'neste regnes ut med - 1 (skal være + 1)' },
      { line: 5, bad: 'const v = "final_v2_FINAL";', note: 'hardkodet "final"-versjon', clue: 'Siste linje hardkoder "final_v2_FINAL"' },
    ],
  },
  {
    file: 'faktura.ts',
    lines: [
      'function fakturer(timer: number) {',
      '  const sats = 1450;',
      '  const sum = timer * sats;',
      '  logg("fakturerer", sum);',
      '  return sum;',
      '}',
    ],
    bugs: [
      { line: 2, bad: '  const sum = timer + sats;', note: '+ i stedet for *', clue: 'sum regnes ut med + (skal være *)' },
      { line: 4, bad: '  return sats;', note: 'returnerer sats, ikke sum', clue: 'Funksjonen returnerer sats, ikke sum' },
      { line: 1, bad: '  const sats = "final";', note: 'hardkodet "final" som sats', clue: 'sats er blitt teksten "final"' },
    ],
  },
  {
    file: 'standup.ts',
    lines: [
      'function standup(folk: Person[]) {',
      '  let minutter = 0;',
      '  for (let i = 0; i < folk.length; i++) {',
      '    minutter += folk[i].taletid;',
      '  }',
      '  return minutter;',
      '}',
    ],
    bugs: [
      { line: 2, bad: '  for (let i = 0; i <= folk.length; i++) {', note: '<= går ett hakk for langt', clue: 'Løkka går ett hakk for langt: finn <=' },
      { line: 3, bad: '    minutter = folk[i].taletid;', note: '= overskriver, skal være +=', clue: 'Linja med taletid bruker = (skal være +=)' },
      { line: 5, bad: '  return folk;', note: 'returnerer folk, ikke minutter', clue: 'Funksjonen returnerer folk, ikke minutter' },
    ],
  },
];

// Level 2: ~9-10 lines, 2 bugs.
const MEDIUM: Snippet[] = [
  {
    file: 'lanser.ts',
    lines: [
      'async function lanser(rel: Release) {',
      '  const tester = await kjorTester(rel);',
      '  if (tester.feilet === 0) {',
      '    rel.navn = "final_v" + rel.nr;',
      '    await rel.publiser();',
      '  } else {',
      '    varsle("Thorvald", tester.feilet);',
      '  }',
      '  return rel;',
      '}',
    ],
    bugs: [
      { line: 1, bad: '  const tester = kjorTester(rel);', note: 'mangler await foran kjorTester', clue: 'kjorTester(rel) mangler await foran seg' },
      { line: 2, bad: '  if (tester.feilet !== 0) {', note: 'snudd: lanserer når tester feiler', clue: '=== er byttet ut med !== i en if' },
      { line: 3, bad: '    rel.navn = "final_FINAL_ekte";', note: 'hardkodet "final", glemmer nr', clue: 'rel.navn er satt til "final_FINAL_ekte"' },
      { line: 4, bad: '    rel.publiser();', note: 'mangler await foran publiser', clue: 'rel.publiser() mangler await foran seg' },
    ],
  },
  {
    file: 'sprint.ts',
    lines: [
      'function telleOppgaver(liste: Oppgave[]) {',
      '  let ferdig = 0;',
      '  for (let i = 0; i < liste.length; i++) {',
      '    if (liste[i].status === "done") {',
      '      ferdig++;',
      '    }',
      '  }',
      '  const rest = liste.length - ferdig;',
      '  return { ferdig, rest };',
      '}',
    ],
    bugs: [
      { line: 2, bad: '  for (let i = 0; i <= liste.length; i++) {', note: '<= leser utenfor lista', clue: 'Løkka går ett hakk for langt: finn <=' },
      { line: 3, bad: '    if (liste[i].status = "done") {', note: '= i stedet for ===', clue: 'En if bruker = der det skal stå ===' },
      { line: 4, bad: '      ferdig--;', note: 'teller nedover, skal være ++', clue: 'ferdig telles ned med -- (skal være ++)' },
      { line: 7, bad: '  const rest = liste.length - i;', note: 'feil variabel: i, mente ferdig', clue: 'rest trekker fra i (skal være ferdig)' },
    ],
  },
  {
    file: 'tags.ts',
    lines: [
      'function nyesteFinal(tags: string[]) {',
      '  let nyest = tags[0];',
      '  for (let i = 1; i < tags.length; i++) {',
      '    if (tags[i].length > nyest.length) {',
      '      nyest = tags[i];',
      '    }',
      '  }',
      '  logg("nyeste final:", nyest);',
      '  return nyest;',
      '}',
    ],
    bugs: [
      { line: 1, bad: '  let nyest = "final";', note: 'hardkodet "final" som start', clue: 'nyest starter som teksten "final"' },
      { line: 2, bad: '  for (let i = 1; i <= tags.length; i++) {', note: '<= går forbi siste tag', clue: 'Løkka går ett hakk for langt: finn <=' },
      { line: 3, bad: '    if (tags[i].length < nyest.length) {', note: 'snudd: finner korteste tag', clue: 'En if bruker < der det skal stå >' },
      { line: 4, bad: '      nyest = tags[0];', note: 'feil indeks: tags[0], ikke [i]', clue: 'Inne i if-en settes nyest til tags[0]' },
      { line: 8, bad: '  return tags[0];', note: 'feil variabel: returner nyest', clue: 'Funksjonen returnerer tags[0], ikke nyest' },
    ],
  },
  {
    file: 'pullrequest.ts',
    lines: [
      'async function mergePR(pr: PullRequest) {',
      '  const ok = await pr.hentGodkjenninger();',
      '  if (ok.length >= 2) {',
      '    await pr.merge();',
      '    pr.status = "merget";',
      '  } else {',
      '    await pr.pingReviewere();',
      '  }',
      '  return pr.status;',
      '}',
    ],
    bugs: [
      { line: 1, bad: '  const ok = pr.hentGodkjenninger();', note: 'mangler await: ok er en Promise', clue: 'pr.hentGodkjenninger() mangler await' },
      { line: 2, bad: '  if (ok.length < 2) {', note: 'snudd: merger uten review', clue: 'En if bruker < 2 der det skal stå >= 2' },
      { line: 3, bad: '    pr.merge();', note: 'mangler await foran merge', clue: 'pr.merge() mangler await foran seg' },
      { line: 4, bad: '    pr.status = "final_v2_FINAL";', note: 'hardkodet "final" som status', clue: 'pr.status er satt til "final_v2_FINAL"' },
      { line: 8, bad: '  return ok;', note: 'feil variabel: skal returnere status', clue: 'Funksjonen returnerer ok, ikke pr.status' },
    ],
  },
  {
    file: 'kaffe.ts',
    lines: [
      'async function hentKaffe(ansatt: Ansatt) {',
      '  const maskin = await finnMaskin();',
      '  if (maskin.tom === true) {',
      '    await maskin.fyll();',
      '  }',
      '  const kopp = await maskin.brygg();',
      '  ansatt.kopper++;',
      '  return kopp;',
      '}',
    ],
    bugs: [
      { line: 1, bad: '  const maskin = finnMaskin();', note: 'mangler await foran finnMaskin', clue: 'finnMaskin() mangler await foran seg' },
      { line: 2, bad: '  if (maskin.tom = true) {', note: '= tilordner, skal være ===', clue: 'En if bruker = der det skal stå ===' },
      { line: 5, bad: '  const kopp = maskin.brygg();', note: 'mangler await foran brygg', clue: 'maskin.brygg() mangler await foran seg' },
      { line: 6, bad: '  ansatt.kopper--;', note: 'teller nedover, skal være ++', clue: 'kopper telles ned med -- (skal være ++)' },
      { line: 7, bad: '  return maskin;', note: 'returnerer maskin, ikke kopp', clue: 'Funksjonen returnerer maskin, ikke kopp' },
    ],
  },
  {
    file: 'backlog.ts',
    lines: [
      'function ryddBacklog(saker: Sak[]) {',
      '  const rest: Sak[] = [];',
      '  for (let i = 0; i < saker.length; i++) {',
      '    if (saker[i].status !== "ferdig") {',
      '      rest.push(saker[i]);',
      '    }',
      '  }',
      '  logg("saker igjen:", rest.length);',
      '  return rest;',
      '}',
    ],
    bugs: [
      { line: 2, bad: '  for (let i = 0; i <= saker.length; i++) {', note: '<= leser utenfor lista', clue: 'Løkka går ett hakk for langt: finn <=' },
      { line: 3, bad: '    if (saker[i].status === "ferdig") {', note: 'snudd: beholder de ferdige', clue: '!== er byttet ut med === i en if' },
      { line: 4, bad: '      rest.push(saker[0]);', note: 'feil indeks: alltid saker[0]', clue: 'saker[0] brukes der det skal stå saker[i]' },
      { line: 8, bad: '  return saker;', note: 'returnerer saker, ikke rest', clue: 'Funksjonen returnerer saker, ikke rest' },
    ],
  },
];

// Level 3: ~13-14 lines, 3 bugs.
const LARGE: Snippet[] = [
  {
    file: 'shipFinal.ts',
    lines: [
      'async function shipFinal(app: App) {',
      '  const plan = await hentPlan(app);',
      '  let versjon = plan.versjon;',
      '  for (let i = 0; i < plan.krav.length; i++) {',
      '    const krav = plan.krav[i];',
      '    if (krav.godkjent === true) {',
      '      await bygg(app, krav);',
      '      versjon++;',
      '    }',
      '  }',
      '  app.tag = "final_v" + versjon;',
      '  await app.deploy();',
      '  return app.tag;',
      '}',
    ],
    bugs: [
      { line: 1, bad: '  const plan = hentPlan(app);', note: 'mangler await foran hentPlan', clue: 'hentPlan(app) mangler await foran seg' },
      { line: 3, bad: '  for (let i = 0; i <= plan.krav.length; i++) {', note: '<= gir krav som er undefined', clue: 'Løkka går ett hakk for langt: finn <=' },
      { line: 5, bad: '    if (krav.godkjent = true) {', note: '= tilordner, skal være ===', clue: 'En if bruker = der det skal stå ===' },
      { line: 6, bad: '      bygg(app, krav);', note: 'mangler await foran bygg', clue: 'bygg(app, krav) mangler await foran seg' },
      { line: 10, bad: '  app.tag = "final_v2_FINAL";', note: 'hardkodet "final", bruk versjon', clue: 'app.tag er satt til "final_v2_FINAL"' },
      { line: 11, bad: '  app.deploy();', note: 'mangler await foran deploy', clue: 'app.deploy() mangler await foran seg' },
    ],
  },
  {
    file: 'estimat.ts',
    lines: [
      'function rekkerVi(oppgaver: Oppgave[]) {',
      '  const frist = new Date("2026-12-03T16:00");',
      '  let timer = 0;',
      '  for (let i = 0; i < oppgaver.length; i++) {',
      '    const o = oppgaver[i];',
      '    if (o.fraThorvald) {',
      '      timer += o.estimat * 3;',
      '    } else {',
      '      timer += o.estimat;',
      '    }',
      '  }',
      '  const rekker = timer < timerTil(frist);',
      '  return { timer, rekker };',
      '}',
    ],
    bugs: [
      { line: 3, bad: '  for (let i = 0; i <= oppgaver.length; i++) {', note: '<= leser én oppgave for mye', clue: 'Løkka går ett hakk for langt: finn <=' },
      { line: 5, bad: '    if (!o.fraThorvald) {', note: 'snudd: Thorvald-faktor feil vei', clue: 'Et ! har snudd en if på hodet' },
      { line: 6, bad: '      timer = o.estimat * 3;', note: '= overskriver, skal være +=', clue: 'Linja med * 3 bruker = (skal være +=)' },
      { line: 8, bad: '      timer += oppgaver.length;', note: 'feil variabel: mente o.estimat', clue: 'oppgaver.length legges til timer' },
      { line: 11, bad: '  const rekker = timer > timerTil(frist);', note: 'snudd: "rekker" når vi ikke gjør det', clue: 'rekker sjekkes med > (skal være <)' },
      { line: 12, bad: '  return { timer, rekker: true };', note: 'hardkodet true: alltid "rekker"', clue: 'rekker er satt fast til true i return' },
    ],
  },
  {
    file: 'hotfix.ts',
    lines: [
      'async function hotfix(prod: Server) {',
      '  const logg = await prod.hentLogg();',
      '  const feil = logg.filter(l => l.niva === "error");',
      '  if (feil.length > 0) {',
      '    const patch = await lagPatch(feil[0]);',
      '    await prod.rull(patch);',
      '    prod.versjon = patch.versjon;',
      '  }',
      '  for (let i = 0; i < feil.length; i++) {',
      '    await varsle(feil[i]);',
      '  }',
      '  prod.status = "stabil";',
      '  return prod;',
      '}',
    ],
    bugs: [
      { line: 1, bad: '  const logg = prod.hentLogg();', note: 'mangler await foran hentLogg', clue: 'prod.hentLogg() mangler await foran seg' },
      { line: 2, bad: '  const feil = logg.filter(l => l.niva = "error");', note: '= i stedet for ===', clue: 'filter bruker = der det skal stå ===' },
      { line: 3, bad: '  if (feil.length < 0) {', note: 'aldri sann, skal være > 0', clue: 'En if bruker < 0 der det skal stå > 0' },
      { line: 4, bad: '    const patch = await lagPatch(logg[0]);', note: 'feil variabel: logg, ikke feil', clue: 'lagPatch får logg[0] (skal være feil[0])' },
      { line: 5, bad: '    prod.rull(patch);', note: 'mangler await foran rull', clue: 'prod.rull(patch) mangler await foran seg' },
      { line: 6, bad: '    prod.versjon = "final_v2_FINAL";', note: 'hardkodet "final", bruk patch', clue: 'prod.versjon er satt til "final_v2_FINAL"' },
      { line: 8, bad: '  for (let i = 0; i <= feil.length; i++) {', note: '<= går forbi slutten', clue: 'Løkka går ett hakk for langt: finn <=' },
    ],
  },
  {
    file: 'changelog.ts',
    lines: [
      'async function lagChangelog(repo: Repo, sist: Tag) {',
      '  const commits = await repo.commitsSiden(sist);',
      '  const linjer: string[] = [];',
      '  for (let i = 0; i < commits.length; i++) {',
      '    const c = commits[i];',
      '    if (c.melding !== "wip") {',
      '      linjer.push("- " + c.melding);',
      '    }',
      '  }',
      '  const tag = "final_v" + (sist.nr + 1);',
      '  await repo.lagTag(tag);',
      '  await slack.post("#release", linjer);',
      '  return tag;',
      '}',
    ],
    bugs: [
      { line: 1, bad: '  const commits = repo.commitsSiden(sist);', note: 'mangler await foran commitsSiden', clue: 'repo.commitsSiden(sist) mangler await' },
      { line: 3, bad: '  for (let i = 0; i <= commits.length; i++) {', note: '<= går forbi siste commit', clue: 'Løkka går ett hakk for langt: finn <=' },
      { line: 5, bad: '    if (c.melding === "wip") {', note: 'snudd: tar bare med "wip"', clue: '!== er byttet ut med === i en if' },
      { line: 6, bad: '      linjer.push("- " + commits.melding);', note: 'feil variabel: commits, ikke c', clue: 'commits.melding brukes (skal være c.melding)' },
      { line: 9, bad: '  const tag = "final_v2_FINAL_ekte";', note: 'hardkodet "final"-tag', clue: 'tag er satt til "final_v2_FINAL_ekte"' },
      { line: 10, bad: '  repo.lagTag(tag);', note: 'mangler await foran lagTag', clue: 'repo.lagTag(tag) mangler await foran seg' },
    ],
  },
  {
    file: 'pipeline.ts',
    lines: [
      'async function pipeline(repo: Repo) {',
      '  const grein = await repo.aktivGrein();',
      '  const tester = await kjorTester(grein);',
      '  let runder = 0;',
      '  while (tester.feil > 0 && runder < 3) {',
      '    await tester.kjorIgjen();',
      '    runder++;',
      '  }',
      '  if (tester.feil === 0) {',
      '    await repo.merge(grein, "main");',
      '    await varsle("Thorvald", "klart");',
      '  }',
      '  return tester.feil;',
      '}',
    ],
    bugs: [
      { line: 1, bad: '  const grein = repo.aktivGrein();', note: 'mangler await foran aktivGrein', clue: 'repo.aktivGrein() mangler await foran seg' },
      { line: 4, bad: '  while (tester.feil > 0 && runder < 300) {', note: '300 runder, skal være 3', clue: 'Noen har skrevet 300 der det skal stå 3' },
      { line: 6, bad: '    runder--;', note: 'teller nedover: evig løkke', clue: 'runder telles ned med -- (skal være ++)' },
      { line: 8, bad: '  if (tester.feil = 0) {', note: '= tilordner, skal være ===', clue: 'En if bruker = der det skal stå ===' },
      { line: 9, bad: '    await repo.merge(grein, "final");', note: 'merger til "final", ikke main', clue: 'Koden merger til "final", ikke "main"' },
      { line: 12, bad: '  return runder;', note: 'returnerer runder, ikke feil', clue: 'Funksjonen returnerer runder, ikke tester.feil' },
    ],
  },
  {
    file: 'timeliste.ts',
    lines: [
      'function summerUke(uke: Dag[]) {',
      '  let timer = 0;',
      '  let overtid = 0;',
      '  for (let i = 0; i < uke.length; i++) {',
      '    const dag = uke[i];',
      '    timer += dag.timer;',
      '    if (dag.timer > 8) {',
      '      overtid += dag.timer - 8;',
      '    }',
      '  }',
      '  const vanlig = timer - overtid;',
      '  logg("uke ferdig:", timer, overtid);',
      '  return { timer, overtid, vanlig };',
      '}',
    ],
    bugs: [
      { line: 3, bad: '  for (let i = 0; i <= uke.length; i++) {', note: '<= leser én dag for mye', clue: 'Løkka går ett hakk for langt: finn <=' },
      { line: 4, bad: '    const dag = uke[0];', note: 'feil indeks: alltid uke[0]', clue: 'uke[0] brukes der det skal stå uke[i]' },
      { line: 6, bad: '    if (dag.timer < 8) {', note: 'snudd: overtid på korte dager', clue: 'En if bruker < 8 der det skal stå > 8' },
      { line: 7, bad: '      overtid += dag.timer + 8;', note: '+ 8 i stedet for - 8', clue: 'overtid regnes ut med + 8 (skal være - 8)' },
      { line: 10, bad: '  const vanlig = timer + overtid;', note: '+ i stedet for -', clue: 'vanlig er timer + overtid (skal være -)' },
      { line: 12, bad: '  return { timer, overtid, vanlig: 0 };', note: 'hardkodet vanlig: 0', clue: 'vanlig er satt fast til 0 i return' },
    ],
  },
];

const KEYWORDS = /^(?:const|let|function|return|for|if|else|while|await|async|new|of|true|false|string|number)$/;
const TOKEN = /(\/\/.*$|"[^"]*"|\b[A-Za-z_]\w*\b|\b\d+\b)/g;

const STATUS_H = 24;
const GUTTER = 40;
/** Width of the bug report on the right: what to look for, ticked off as the bugs are found. */
const REPORT_W = 252;
const EDITOR_BG = 0x151622;

function shuffle<T>(arr: readonly T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class FindBugMinigame extends BaseMinigame {
  protected readonly title = 'FINN BUGGEN';
  protected readonly controls = 'Piltaster: velg linje  ·  Enter: meld bug  ·  Mus: klikk linja';

  private lines: string[] = [];
  private bugs = new Map<number, BugOption>();
  private found = new Set<number>();
  private cursor = 0;
  private rowH = 22;
  private fontSize = 20;
  private charW = 10;
  private top = 0;
  /** Width of the code area (the content minus the bug report). */
  private codeW = 0;
  private cursorBox: Phaser.GameObjects.Rectangle | null = null;
  private glow: Phaser.GameObjects.Rectangle[] = [];
  private statusText: Phaser.GameObjects.Text | null = null;
  private countText: Phaser.GameObjects.Text | null = null;
  private reportRows = new Map<number, { box: Phaser.GameObjects.Text; text: Phaser.GameObjects.Text }>();
  private keyHandlers: { ev: string; fn: () => void }[] = [];

  constructor() {
    super('mg-find-bug');
  }

  protected build(): void {
    this.lines = [];
    this.bugs = new Map();
    this.found = new Set();
    this.glow = [];
    this.cursorBox = null;
    this.statusText = null;
    this.countText = null;
    this.reportRows = new Map();
    this.keyHandlers = [];

    // Pick a snippet and inject `level` bugs.
    const pool = this.level === 1 ? SMALL : this.level === 2 ? MEDIUM : LARGE;
    const snip = pool[Math.floor(Math.random() * pool.length)];
    const nBugs = Math.min(this.level, snip.bugs.length);
    this.lines = snip.lines.slice();
    const picked = shuffle(snip.bugs).slice(0, nBugs);
    for (const b of picked) {
      this.lines[b.line] = b.bad;
      this.bugs.set(b.line, b);
    }

    // Layout.
    const c = this.content;
    const n = this.lines.length;
    const tabH = 20;
    this.codeW = c.width - REPORT_W;
    this.top = c.y + tabH + 4;
    const avail = c.height - tabH - 4 - STATUS_H - 4;
    this.rowH = Math.max(14, Math.min(26, Math.floor(avail / n)));
    // The biggest font that fits both the row height and the longest line next to the report.
    const longest = Math.max(...this.lines.map((l) => l.length));
    const room = this.codeW - GUTTER - 8;
    const maxSize = this.rowH >= 24 ? 22 : this.rowH >= 20 ? 20 : this.rowH >= 18 ? 18 : 16;
    for (const size of [22, 20, 18, 16]) {
      if (size > maxSize) continue;
      this.fontSize = size;
      const probe = termText(this, 0, -200, 'MMMMMMMMMM', size, CSS.code);
      this.charW = probe.width / 10;
      probe.destroy();
      if (longest * this.charW <= room) break;
    }

    // Editor chrome: tab bar, gutter, status bar.
    const g = this.add.graphics().setDepth(0);
    g.fillStyle(EDITOR_BG, 1).fillRect(c.x, c.y, c.width, c.height);
    g.fillStyle(COLORS.panelLight, 1).fillRect(c.x, c.y, c.width, tabH);
    g.fillStyle(EDITOR_BG, 1).fillRect(c.x + 4, c.y + 3, 150, tabH - 3);
    g.fillStyle(COLORS.accent, 1).fillRect(c.x + 4, c.y + 3, 150, 2);
    g.fillStyle(0x10111a, 1).fillRect(c.x, c.y + tabH, GUTTER - 6, c.height - tabH - STATUS_H);
    g.fillStyle(COLORS.panelLight, 1).fillRect(c.x, c.bottom - STATUS_H, c.width, STATUS_H);
    termText(this, c.x + 10, c.y + 1, snip.file, 18, CSS.ink).setDepth(2);

    this.statusText = termText(this, c.x + 8, c.bottom - STATUS_H + 2, `// ${this.bugs.size} bug${this.bugs.size > 1 ? 'er' : ''} står mellom deg og final_v${2 + this.level}`, 18, CSS.comment).setDepth(2);
    this.countText = termText(this, c.right - 8, c.bottom - STATUS_H + 2, '', 18, CSS.warn).setOrigin(1, 0).setDepth(2);
    this.updateCount();

    this.buildReport(shuffle(picked), c.x + this.codeW, c.y + tabH, c.height - tabH - STATUS_H);

    this.cursor = Math.floor(n / 2);
    this.cursorBox = this.add.rectangle(c.x, this.rowY(this.cursor), this.codeW, this.rowH, COLORS.accent, 0.13).setOrigin(0).setDepth(1);

    for (let i = 0; i < n; i++) {
      const y = this.rowY(i);
      termText(this, c.x + GUTTER - 14, y + this.textOffset(), String(i + 1), this.fontSize, CSS.muted).setOrigin(1, 0).setDepth(2);
      this.drawCode(this.lines[i], c.x + GUTTER, y + this.textOffset());

      const hit = this.add.rectangle(c.x, y, this.codeW, this.rowH, 0xffffff, 0).setOrigin(0).setDepth(4).setInteractive({ useHandCursor: true });
      hit.on('pointerover', () => {
        if (!this.isFinished) this.moveCursor(i, false);
      });
      hit.on('pointerdown', () => {
        if (this.isFinished) return;
        this.moveCursor(i, false);
        this.choose(i);
      });
    }

    this.bindKey('keydown-UP', () => this.moveCursor(this.cursor - 1, true));
    this.bindKey('keydown-DOWN', () => this.moveCursor(this.cursor + 1, true));
    this.bindKey('keydown-W', () => this.moveCursor(this.cursor - 1, true));
    this.bindKey('keydown-S', () => this.moveCursor(this.cursor + 1, true));
    this.bindKey('keydown-ENTER', () => this.choose(this.cursor));
    this.bindKey('keydown-SPACE', () => this.choose(this.cursor));

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const h of this.keyHandlers) this.input.keyboard?.off(h.ev, h.fn);
      this.keyHandlers = [];
    });

    this.showHint();
  }

  /**
   * The bug report: one line per bug saying what to look for. It turns the game
   * into a search anyone can do, instead of a test in reading code. The order is
   * shuffled, so it does not give away where in the file the bugs are.
   */
  private buildReport(bugs: BugOption[], x: number, y: number, h: number): void {
    const g = this.add.graphics().setDepth(1);
    g.fillStyle(0x10111a, 1).fillRect(x, y, REPORT_W, h);
    g.fillStyle(COLORS.border, 1).fillRect(x, y, 1, h);
    termText(this, x + 10, y + 6, 'BUG-RAPPORT: SE ETTER', 18, CSS.warn).setDepth(2);
    let ty = y + 34;
    for (const b of bugs) {
      const box = termText(this, x + 10, ty, '[ ]', 18, CSS.muted).setDepth(2);
      const text = termText(this, x + 38, ty, b.clue, 18, CSS.ink).setWordWrapWidth(REPORT_W - 48).setDepth(2);
      this.reportRows.set(b.line, { box, text });
      ty += text.height + 10;
    }
  }

  private bindKey(ev: string, fn: () => void): void {
    this.input.keyboard?.on(ev, fn);
    this.keyHandlers.push({ ev, fn });
  }

  private rowY(i: number): number {
    return this.top + i * this.rowH;
  }

  private textOffset(): number {
    return Math.round((this.rowH - this.fontSize) / 2) - 1;
  }

  /** Draw one code line with simple syntax colouring. Returns the x after the last char. */
  private drawCode(line: string, x0: number, y: number): number {
    let x = x0;
    let last = 0;
    const put = (s: string, color: string): void => {
      if (!s) return;
      // Advance by the drawn width, not by character count: the font joins "fi" and
      // "ff" into one glyph, which would otherwise leave a gap after words like "final".
      x += termText(this, x, y, s, this.fontSize, color).setDepth(2).width;
    };
    for (const m of line.matchAll(TOKEN)) {
      const idx = m.index ?? 0;
      put(line.slice(last, idx), CSS.code);
      const tok = m[0];
      const color = tok.startsWith('//')
        ? CSS.comment
        : tok.startsWith('"')
          ? CSS.string
          : KEYWORDS.test(tok)
            ? CSS.keyword
            : /^\d+$/.test(tok)
              ? CSS.good
              : CSS.code;
      put(tok, color);
      last = idx + tok.length;
    }
    put(line.slice(last), CSS.code);
    return x;
  }

  private moveCursor(i: number, sound: boolean): void {
    const next = Phaser.Math.Clamp(i, 0, this.lines.length - 1);
    if (next === this.cursor) return;
    this.cursor = next;
    if (this.cursorBox) this.cursorBox.y = this.rowY(next);
    if (sound) Audio.sfx('blip');
  }

  private choose(i: number): void {
    if (this.isFinished || this.found.has(i)) return;
    const c = this.content;
    const y = this.rowY(i);
    const bug = this.bugs.get(i);

    if (!bug) {
      Audio.sfx('error');
      this.timeLeft -= 2;
      const flash = this.add.rectangle(c.x, y, this.codeW, this.rowH, COLORS.bad, 0.45).setOrigin(0).setDepth(3);
      this.tweens.add({ targets: flash, alpha: 0, duration: 450, onComplete: () => flash.destroy() });
      this.statusText?.setText(`// linje ${i + 1} er grei. -2 sek. Thorvald noterer.`).setColor(CSS.bad);
      this.cameras.main.shake(120, 0.003);
      return;
    }

    this.found.add(i);
    Audio.sfx('blip');
    this.add.rectangle(c.x, y, this.codeW, this.rowH, COLORS.good, 0.2).setOrigin(0).setDepth(1);
    this.add.rectangle(c.x + GUTTER - 6, y, 3, this.rowH, COLORS.good, 1).setOrigin(0).setDepth(2);

    // Tick it off in the bug report.
    const row = this.reportRows.get(i);
    if (row) {
      row.box.setText('[x]').setColor(CSS.good);
      row.text.setColor(CSS.comment);
    }

    this.statusText?.setText(`// linje ${i + 1}: ${bug.note}`).setColor(CSS.good);
    this.updateCount();
    this.clearGlow();

    if (this.found.size >= this.bugs.size) {
      this.win();
    } else {
      this.showHint();
    }
  }

  /** Lost: show where the bugs that were never found are hiding. */
  protected revealAnswer(): void {
    const c = this.content;
    this.clearGlow();
    this.cursorBox?.setVisible(false);
    for (const line of this.bugs.keys()) {
      if (this.found.has(line)) continue;
      const y = this.rowY(line);
      this.add.rectangle(c.x, y, this.codeW, this.rowH, COLORS.warn, 0.22).setOrigin(0).setDepth(1);
      this.add.rectangle(c.x + GUTTER - 6, y, 3, this.rowH, COLORS.warn, 1).setOrigin(0).setDepth(2);
      this.reportRows.get(line)?.box.setText('[!]').setColor(CSS.warn);
    }
    this.statusText?.setText('// de gule linjene var buggene du ikke rakk').setColor(CSS.warn);
  }

  private updateCount(): void {
    this.countText?.setText(`Bugs: ${this.found.size}/${this.bugs.size}`);
  }

  private clearGlow(): void {
    for (const r of this.glow) {
      this.tweens.killTweensOf(r);
      r.destroy();
    }
    this.glow = [];
  }

  /** Hint: a faint pulsing glow over a 3-line window that contains the next (topmost) unfound bug. */
  private showHint(): void {
    const remaining = [...this.bugs.keys()].filter((l) => !this.found.has(l)).sort((a, b) => a - b);
    const next = remaining[0];
    if (next === undefined || !this.takeHint()) return;
    const n = this.lines.length;
    const span = Math.min(3, n);
    let start = next - Math.floor(Math.random() * span);
    start = Phaser.Math.Clamp(start, 0, n - span);
    const c = this.content;
    for (let i = start; i < start + span; i++) {
      if (this.found.has(i)) continue;
      const r = this.add.rectangle(c.x + GUTTER - 6, this.rowY(i), this.codeW - GUTTER + 6, this.rowH, COLORS.warn, 0.05).setOrigin(0).setDepth(1);
      this.tweens.add({ targets: r, fillAlpha: 0.17, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.glow.push(r);
    }
  }
}

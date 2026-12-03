import Phaser from 'phaser';
import { BaseMinigame } from './BaseMinigame';
import { COLORS, CSS, termText } from '../ui/theme';
import { Audio } from '../audio/Audio';

/** One possible bug: replaces `line` (0-based) of the clean snippet with `bad`. */
interface BugOption {
  line: number;
  bad: string;
  note: string;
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
      { line: 2, bad: '  for (let i = 0; i <= filer.length; i++) {', note: '<= går ett hakk forbi lista' },
      { line: 3, bad: '    bytes += filer[0].size;', note: 'feil indeks: alltid filer[0]' },
      { line: 5, bad: '  return filer.length;', note: 'returnerer antall, ikke bytes' },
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
      { line: 2, bad: '  if (tag = kunde.godkjentTag) {', note: '= tilordner, skal være ===' },
      { line: 1, bad: '  const tag = "final";', note: 'hardkodet "final"-tag' },
      { line: 3, bad: '    return false;', note: 'returnerer alltid false' },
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
      { line: 1, bad: '  const ok = kjorTester(build);', note: 'mangler await: Promise er truthy' },
      { line: 2, bad: '  if (!ok) {', note: 'snudd: deployer når tester feiler' },
      { line: 3, bad: '    await publiser(forrigeBuild);', note: 'feil variabel: forrigeBuild' },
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
      { line: 3, bad: '  return "final_v" + n;', note: 'feil variabel: n, ikke neste' },
      { line: 1, bad: '  const neste = n - 1;', note: 'teller baklengs, skal være +1' },
      { line: 5, bad: 'const v = "final_v2_FINAL";', note: 'hardkodet "final"-versjon' },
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
      { line: 1, bad: '  const tester = kjorTester(rel);', note: 'mangler await foran kjorTester' },
      { line: 2, bad: '  if (tester.feilet !== 0) {', note: 'snudd: lanserer når tester feiler' },
      { line: 3, bad: '    rel.navn = "final_FINAL_ekte";', note: 'hardkodet "final", glemmer nr' },
      { line: 4, bad: '    rel.publiser();', note: 'mangler await foran publiser' },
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
      { line: 2, bad: '  for (let i = 0; i <= liste.length; i++) {', note: '<= leser utenfor lista' },
      { line: 3, bad: '    if (liste[i].status = "done") {', note: '= i stedet for ===' },
      { line: 4, bad: '      ferdig--;', note: 'teller nedover, skal være ++' },
      { line: 7, bad: '  const rest = liste.length - i;', note: 'feil variabel: i, mente ferdig' },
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
      { line: 1, bad: '  let nyest = "final";', note: 'hardkodet "final" som start' },
      { line: 2, bad: '  for (let i = 1; i <= tags.length; i++) {', note: '<= går forbi siste tag' },
      { line: 3, bad: '    if (tags[i].length < nyest.length) {', note: 'snudd: finner korteste tag' },
      { line: 4, bad: '      nyest = tags[0];', note: 'feil indeks: tags[0], ikke [i]' },
      { line: 8, bad: '  return tags[0];', note: 'feil variabel: returner nyest' },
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
      { line: 1, bad: '  const ok = pr.hentGodkjenninger();', note: 'mangler await: ok er en Promise' },
      { line: 2, bad: '  if (ok.length < 2) {', note: 'snudd: merger uten review' },
      { line: 3, bad: '    pr.merge();', note: 'mangler await foran merge' },
      { line: 4, bad: '    pr.status = "final_v2_FINAL";', note: 'hardkodet "final" som status' },
      { line: 8, bad: '  return ok;', note: 'feil variabel: skal returnere status' },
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
      { line: 1, bad: '  const plan = hentPlan(app);', note: 'mangler await foran hentPlan' },
      { line: 3, bad: '  for (let i = 0; i <= plan.krav.length; i++) {', note: '<= gir krav som er undefined' },
      { line: 5, bad: '    if (krav.godkjent = true) {', note: '= tilordner, skal være ===' },
      { line: 6, bad: '      bygg(app, krav);', note: 'mangler await foran bygg' },
      { line: 10, bad: '  app.tag = "final_v2_FINAL";', note: 'hardkodet "final", bruk versjon' },
      { line: 11, bad: '  app.deploy();', note: 'mangler await foran deploy' },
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
      { line: 3, bad: '  for (let i = 0; i <= oppgaver.length; i++) {', note: '<= leser én oppgave for mye' },
      { line: 5, bad: '    if (!o.fraThorvald) {', note: 'snudd: Thorvald-faktor feil vei' },
      { line: 6, bad: '      timer = o.estimat * 3;', note: '= overskriver, skal være +=' },
      { line: 8, bad: '      timer += oppgaver.length;', note: 'feil variabel: mente o.estimat' },
      { line: 11, bad: '  const rekker = timer > timerTil(frist);', note: 'snudd: "rekker" når vi ikke gjør det' },
      { line: 12, bad: '  return { timer, rekker: true };', note: 'hardkodet true: alltid "rekker"' },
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
      { line: 1, bad: '  const logg = prod.hentLogg();', note: 'mangler await foran hentLogg' },
      { line: 2, bad: '  const feil = logg.filter(l => l.niva = "error");', note: '= i stedet for ===' },
      { line: 3, bad: '  if (feil.length < 0) {', note: 'aldri sann, skal være > 0' },
      { line: 4, bad: '    const patch = await lagPatch(logg[0]);', note: 'feil variabel: logg, ikke feil' },
      { line: 5, bad: '    prod.rull(patch);', note: 'mangler await foran rull' },
      { line: 6, bad: '    prod.versjon = "final_v2_FINAL";', note: 'hardkodet "final", bruk patch' },
      { line: 8, bad: '  for (let i = 0; i <= feil.length; i++) {', note: '<= går forbi slutten' },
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
      { line: 1, bad: '  const commits = repo.commitsSiden(sist);', note: 'mangler await foran commitsSiden' },
      { line: 3, bad: '  for (let i = 0; i <= commits.length; i++) {', note: '<= går forbi siste commit' },
      { line: 5, bad: '    if (c.melding === "wip") {', note: 'snudd: tar bare med "wip"' },
      { line: 6, bad: '      linjer.push("- " + commits.melding);', note: 'feil variabel: commits, ikke c' },
      { line: 9, bad: '  const tag = "final_v2_FINAL_ekte";', note: 'hardkodet "final"-tag' },
      { line: 10, bad: '  repo.lagTag(tag);', note: 'mangler await foran lagTag' },
    ],
  },
];

const KEYWORDS = /^(?:const|let|function|return|for|if|else|await|async|new|of|true|false|string|number)$/;
const TOKEN = /(\/\/.*$|"[^"]*"|\b[A-Za-z_]\w*\b|\b\d+\b)/g;

const STATUS_H = 24;
const GUTTER = 40;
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
  private bugNotes = new Map<number, string>();
  private found = new Set<number>();
  private cursor = 0;
  private rowH = 22;
  private fontSize = 20;
  private charW = 10;
  private top = 0;
  private cursorBox: Phaser.GameObjects.Rectangle | null = null;
  private glow: Phaser.GameObjects.Rectangle[] = [];
  private statusText: Phaser.GameObjects.Text | null = null;
  private countText: Phaser.GameObjects.Text | null = null;
  private keyHandlers: { ev: string; fn: () => void }[] = [];

  constructor() {
    super('mg-find-bug');
  }

  protected build(): void {
    this.lines = [];
    this.bugNotes = new Map();
    this.found = new Set();
    this.glow = [];
    this.cursorBox = null;
    this.statusText = null;
    this.countText = null;
    this.keyHandlers = [];

    // Pick a snippet and inject `level` bugs.
    const pool = this.level === 1 ? SMALL : this.level === 2 ? MEDIUM : LARGE;
    const snip = pool[Math.floor(Math.random() * pool.length)];
    const nBugs = Math.min(this.level, snip.bugs.length);
    this.lines = snip.lines.slice();
    for (const b of shuffle(snip.bugs).slice(0, nBugs)) {
      this.lines[b.line] = b.bad;
      this.bugNotes.set(b.line, b.note);
    }

    // Layout.
    const c = this.content;
    const n = this.lines.length;
    const tabH = 20;
    this.top = c.y + tabH + 4;
    const avail = c.height - tabH - 4 - STATUS_H - 4;
    this.rowH = Math.max(14, Math.min(26, Math.floor(avail / n)));
    this.fontSize = this.rowH >= 24 ? 22 : this.rowH >= 20 ? 20 : this.rowH >= 18 ? 18 : 16;
    const probe = termText(this, 0, -200, 'MMMMMMMMMM', this.fontSize, CSS.code);
    this.charW = probe.width / 10;
    probe.destroy();

    // Editor chrome: tab bar, gutter, status bar.
    const g = this.add.graphics().setDepth(0);
    g.fillStyle(EDITOR_BG, 1).fillRect(c.x, c.y, c.width, c.height);
    g.fillStyle(COLORS.panelLight, 1).fillRect(c.x, c.y, c.width, tabH);
    g.fillStyle(EDITOR_BG, 1).fillRect(c.x + 4, c.y + 3, 150, tabH - 3);
    g.fillStyle(COLORS.accent, 1).fillRect(c.x + 4, c.y + 3, 150, 2);
    g.fillStyle(0x10111a, 1).fillRect(c.x, c.y + tabH, GUTTER - 6, c.height - tabH - STATUS_H);
    g.fillStyle(COLORS.panelLight, 1).fillRect(c.x, c.bottom - STATUS_H, c.width, STATUS_H);
    termText(this, c.x + 10, c.y + 1, snip.file, 18, CSS.ink).setDepth(2);

    this.statusText = termText(this, c.x + 8, c.bottom - STATUS_H + 2, `// ${this.bugNotes.size} bug${this.bugNotes.size > 1 ? 'er' : ''} står mellom deg og final_v${2 + this.level}`, 18, CSS.comment).setDepth(2);
    this.countText = termText(this, c.right - 8, c.bottom - STATUS_H + 2, '', 18, CSS.warn).setOrigin(1, 0).setDepth(2);
    this.updateCount();

    this.cursor = Math.floor(n / 2);
    this.cursorBox = this.add.rectangle(c.x, this.rowY(this.cursor), c.width, this.rowH, COLORS.accent, 0.13).setOrigin(0).setDepth(1);

    for (let i = 0; i < n; i++) {
      const y = this.rowY(i);
      termText(this, c.x + GUTTER - 14, y + this.textOffset(), String(i + 1), this.fontSize, CSS.muted).setOrigin(1, 0).setDepth(2);
      this.drawCode(this.lines[i], c.x + GUTTER, y + this.textOffset());

      const hit = this.add.rectangle(c.x, y, c.width, this.rowH, 0xffffff, 0).setOrigin(0).setDepth(4).setInteractive({ useHandCursor: true });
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
      termText(this, x, y, s, this.fontSize, color).setDepth(2);
      x += s.length * this.charW;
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
    const note = this.bugNotes.get(i);

    if (note === undefined) {
      Audio.sfx('error');
      this.timeLeft -= 2;
      const flash = this.add.rectangle(c.x, y, c.width, this.rowH, COLORS.bad, 0.45).setOrigin(0).setDepth(3);
      this.tweens.add({ targets: flash, alpha: 0, duration: 450, onComplete: () => flash.destroy() });
      this.statusText?.setText(`// linje ${i + 1} er grei. -2 sek. Thorvald noterer.`).setColor(CSS.bad);
      this.cameras.main.shake(120, 0.003);
      return;
    }

    this.found.add(i);
    Audio.sfx('blip');
    this.add.rectangle(c.x, y, c.width, this.rowH, COLORS.good, 0.2).setOrigin(0).setDepth(1);
    this.add.rectangle(c.x + GUTTER - 6, y, 3, this.rowH, COLORS.good, 1).setOrigin(0).setDepth(2);

    // Inline comment after the code if it fits, otherwise right-aligned on a solid box.
    const noteSize = 16;
    const codeEnd = c.x + GUTTER + this.lines[i].length * this.charW;
    const label = termText(this, 0, 0, `// ${note}`, noteSize, CSS.good).setDepth(3);
    const ny = y + Math.round((this.rowH - label.height) / 2);
    if (codeEnd + 14 + label.width <= c.right - 6) {
      label.setPosition(codeEnd + 14, ny);
    } else {
      const lx = c.right - 6 - label.width;
      label.setPosition(lx, ny);
      this.add.rectangle(lx - 6, y + 1, label.width + 10, this.rowH - 2, 0x173a22, 0.95).setOrigin(0).setDepth(2.5);
    }

    this.statusText?.setText(`// linje ${i + 1}: ${note}`).setColor(CSS.good);
    this.updateCount();
    this.clearGlow();

    if (this.found.size >= this.bugNotes.size) {
      this.win();
    } else {
      this.showHint();
    }
  }

  private updateCount(): void {
    this.countText?.setText(`Bugs: ${this.found.size}/${this.bugNotes.size}`);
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
    const remaining = [...this.bugNotes.keys()].filter((l) => !this.found.has(l)).sort((a, b) => a - b);
    const next = remaining[0];
    if (next === undefined || !this.takeHint()) return;
    const n = this.lines.length;
    const span = Math.min(3, n);
    let start = next - Math.floor(Math.random() * span);
    start = Phaser.Math.Clamp(start, 0, n - span);
    const c = this.content;
    for (let i = start; i < start + span; i++) {
      if (this.found.has(i)) continue;
      const r = this.add.rectangle(c.x + GUTTER - 6, this.rowY(i), c.width - GUTTER + 6, this.rowH, COLORS.warn, 0.05).setOrigin(0).setDepth(1);
      this.tweens.add({ targets: r, fillAlpha: 0.17, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.glow.push(r);
    }
  }
}

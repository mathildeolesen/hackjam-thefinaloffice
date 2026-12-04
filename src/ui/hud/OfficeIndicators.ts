import Phaser from 'phaser';
import { LAYOUT } from '../../config';
import { boosterKey } from '../../office/textures';
import type { OfficeTarget } from '../../scenes/OfficeScene';
import { COLORS, termText } from '../theme';
import { HUD_DEPTH } from './hudUtil';

const BADGE_W = 58;
const BADGE_H = 24;
const GAP = 4;
const PADDING = 8;
const viewport = LAYOUT.office;
const centerX = viewport.x + viewport.w / 2;
const centerY = viewport.y + viewport.h / 2;
const edgeX = viewport.w / 2 - BADGE_W / 2 - PADDING;
const edgeY = viewport.h / 2 - BADGE_H / 2 - PADDING;

interface ProjectedTarget {
  target: OfficeTarget;
  x: number;
  y: number;
  alongEdge: number;
}

interface Badge {
  icon: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
}

/** Screen-space markers that keep the same size while the office camera moves. */
export class OfficeIndicators {
  private readonly root: Phaser.GameObjects.Container;
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly badges: Badge[] = [];

  constructor(private readonly scene: Phaser.Scene) {
    this.graphics = scene.add.graphics();
    this.root = scene.add.container(0, 0, [this.graphics]).setDepth(HUD_DEPTH.indicators).setVisible(false);
  }

  update(view?: Phaser.Geom.Rectangle, targets: readonly OfficeTarget[] = []): void {
    this.root.setVisible(false);
    if (!view || targets.length === 0 || view.width <= 0 || view.height <= 0) return;

    const edges: ProjectedTarget[][] = [[], [], [], []];
    for (const target of targets) {
      if (Phaser.Geom.Rectangle.Contains(view, target.x, target.y)) continue;
      const dx = (target.x - view.centerX) * viewport.w / view.width;
      const dy = (target.y - view.centerY) * viewport.h / view.height;
      const xRatio = Math.abs(dx) / edgeX;
      const yRatio = Math.abs(dy) / edgeY;
      // Project from the viewport center onto the inset edge.
      const leftOrRight = xRatio >= yRatio;
      const edge = leftOrRight ? (dx < 0 ? 0 : 1) : (dy < 0 ? 2 : 3);
      edges[edge].push({
        target,
        x: centerX + dx,
        y: centerY + dy,
        alongEdge: leftOrRight ? centerY + dy / xRatio : centerX + dx / yRatio,
      });
    }

    this.graphics.clear();
    let used = 0;
    edges.forEach((group, edge) => {
      const vertical = edge < 2;
      const spacing = (vertical ? BADGE_H : BADGE_W) + GAP;
      // Leave room at the corners for badges on the horizontal edges.
      const min = vertical ? centerY - edgeY + spacing : centerX - edgeX;
      const max = vertical ? centerY + edgeY - spacing : centerX + edgeX;
      const fixed = (vertical ? centerX : centerY) + (edge % 2 === 0 ? -1 : 1) * (vertical ? edgeX : edgeY);
      let next = min;
      group.sort((a, b) => a.alongEdge - b.alongEdge).forEach((point, index) => {
        const limit = max - (group.length - index - 1) * spacing;
        const position = Math.round(Phaser.Math.Clamp(point.alongEdge, next, limit));
        this.drawBadge(used++, point, vertical ? fixed : position, vertical ? position : fixed);
        next = position + spacing;
      });
    });
    for (let i = used; i < this.badges.length; i++) {
      this.badges[i].icon.setVisible(false);
      this.badges[i].label.setVisible(false);
    }
    this.root.setVisible(used > 0);
  }

  private drawBadge(index: number, point: ProjectedTarget, x: number, y: number): void {
    const target = point.target;
    const color = target.kind === 'issue' ? COLORS.warn : target.kind === 'teammate' ? COLORS.good : COLORS.accent;
    const boxX = x - BADGE_W / 2;
    const boxY = y - BADGE_H / 2;
    const g = this.graphics;
    g.fillStyle(COLORS.bg, 0.95).fillRoundedRect(boxX, boxY, BADGE_W, BADGE_H, 4);
    g.lineStyle(1, color).strokeRoundedRect(boxX + 0.5, boxY + 0.5, BADGE_W - 1, BADGE_H - 1, 4);

    const angle = Math.atan2(point.y - y, point.x - x);
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const arrowX = x - 18;
    g.fillStyle(color).fillTriangle(
      arrowX + dx * 6, y + dy * 6,
      arrowX - dx * 4 - dy * 4, y - dy * 4 + dx * 4,
      arrowX - dx * 4 + dy * 4, y - dy * 4 - dx * 4,
    );

    let badge = this.badges[index];
    if (!badge) {
      badge = {
        icon: this.scene.add.image(0, 0, '__MISSING'),
        label: termText(this.scene, 0, 0, '', 18).setOrigin(0.5),
      };
      this.root.add([badge.icon, badge.label]);
      this.badges.push(badge);
    }
    badge.label.setVisible(target.kind === 'issue');
    badge.icon.setVisible(target.kind !== 'issue');
    if (target.kind === 'issue') {
      badge.label.setText(`#${target.number}`).setPosition(x + 8, y);
    } else {
      const key = boosterKey(target.id);
      if (badge.icon.texture.key !== key) badge.icon.setTexture(key).setDisplaySize(17, 17);
      badge.icon.setPosition(x + 8, y);
    }
  }
}

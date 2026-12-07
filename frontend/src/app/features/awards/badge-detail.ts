import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { Achievement } from '../../core/api/models';
import { AchievementsStore } from '../../core/achievements-store';
import { TPipe, tr } from '../../core/i18n/i18n';
import { formatDayFull } from '../../core/util/dates';
import { CATEGORY_LABEL, badgeArt, progressOf, progressText, remainingText } from '../../shared/badge-art';
import { MEDAL_SHAPES, Medal } from '../../shared/medal';
import { CHALLENGE_FX } from '../../shared/ring-variants';
import { Sheet } from '../../shared/sheet';

const SIZE = 210;

/** Coupe un texte en lignes courtes pour la gravure au dos de la médaille. */
function wrap(text: string, max = 16): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && (line + ' ' + word).length > max) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

/**
 * Fiche d'un trophée : la médaille tourne à l'ouverture et se fait pivoter au doigt (ou aux flèches) ;
 * au dos, la date d'obtention gravée, ou la progression pour un trophée à gagner.
 */
@Component({
  selector: 'app-badge-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Sheet, Medal, TPipe],
  template: `
    <app-sheet [title]="badge().title" [cancelLabel]="'Fermer' | t" (closed)="closed.emit()">
      <div class="detail">
        <div
          class="stage"
          tabindex="0"
          role="img"
          [attr.aria-label]="ariaLabel()"
          (pointerdown)="grab($event)"
          (pointermove)="drag($event)"
          (pointerup)="release()"
          (pointercancel)="release()"
          (keydown.arrowleft)="turn(-180)"
          (keydown.arrowright)="turn(180)"
        >
          <div class="spin-in">
            <div class="coin" [class.settling]="!dragging()" [style.transform]="'rotateY(' + angle() + 'deg)'">
              <app-medal class="face front" [art]="art()" [earned]="badge().earned" [size]="size" [shine]="badge().earned" />
              <!-- Tranche de la pièce : des couches de métal empilées en profondeur, visibles quand elle tourne -->
              @for (z of edges; track z) {
                <svg class="edge" viewBox="0 0 100 100" [attr.width]="size" [attr.height]="size" [style.transform]="'translateZ(' + z + 'px)'" aria-hidden="true">
                  <path [attr.d]="shape()" [attr.fill]="edgeColor()" />
                </svg>
              }
              <svg class="face back" [class.gold]="art().metal === 'gold'" viewBox="0 0 100 100" [attr.width]="size" [attr.height]="size" aria-hidden="true">
                <defs>
                  <linearGradient id="backMetal" x1="1" y1="0" x2="0" y2="1">
                    @for (c of backStops(); track $index) {
                      <stop [attr.offset]="$index / (backStops().length - 1)" [attr.stop-color]="c" />
                    }
                  </linearGradient>
                </defs>
                <path [attr.d]="shape()" [attr.fill]="badge().earned ? 'url(#backMetal)' : '#0c0c0d'" [attr.stroke]="badge().earned ? 'rgba(0,0,0,.3)' : '#3a3a3c'" stroke-width="1.5" />
                @for (l of engraving(); track $index) {
                  <text x="50" [attr.y]="engravingTop() + $index * 9" text-anchor="middle" [class.lead]="$index === 0" [class.dim]="!badge().earned">{{ l }}</text>
                }
              </svg>
            </div>
          </div>
        </div>
        <p class="hint muted">{{ 'Faites glisser la médaille pour la retourner.' | t }}</p>

        <div class="eyebrow family">{{ family() }}</div>
        <h2>{{ badge().title }}</h2>
        <p class="desc">{{ badge().description }}</p>

        @if (badge().earned) {
          <div class="status ok">{{ 'Obtenu le {date}' | t: { date: earnedOn() } }}</div>
          @if (badge().count > 1) {
            <div class="muted">{{ 'Gagné {n} fois' | t: { n: badge().count } }}</div>
          }
        } @else {
          <div class="status">{{ progressText(badge()) }}</div>
          <div class="meter" role="progressbar" [attr.aria-label]="'Progression' | t" [attr.aria-valuenow]="pct()" aria-valuemin="0" aria-valuemax="100">
            <span [style.width.%]="pct()" [style.background]="art().to"></span>
          </div>
          <div class="muted">{{ remainingText(badge()) }}</div>
        }

        <div class="fx" [class.locked]="!badge().earned">
          @if (fx(); as f) {
            <span class="fx-chip" [class.dark]="f.dark" [style.background]="f.chip">{{ f.rarity | t }} · {{ f.name | t }}</span>
          }
          @if (badge().earned) {
            <button type="button" class="btn secondary" (click)="playFx()">✦ {{ "Voir l'animation" | t }}</button>
          } @else if (fx()) {
            <span class="muted small">{{ 'Animation rare débloquée avec ce défi' | t }}</span>
          }
        </div>
      </div>
    </app-sheet>
  `,
  styles: `
    .fx {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
      width: 100%;
      margin-top: 22px;
    }
    .fx .btn {
      max-width: 280px;
    }
    .fx-chip {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      padding: 5px 11px;
      border-radius: 999px;
      color: #fff;
    }
    .fx-chip.dark {
      color: #1a1205;
    }
    .fx.locked .fx-chip {
      filter: grayscale(1);
      opacity: 0.5;
    }
    .small {
      font-size: 13px;
    }
    .detail {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      padding: 8px 8px 28px;
    }
    .stage {
      perspective: 900px;
      padding: 16px;
      touch-action: pan-y;
      cursor: grab;
      border-radius: 24px;
      outline-offset: 4px;
    }
    .stage:active {
      cursor: grabbing;
    }
    .spin-in {
      animation: medal-spin 1.3s cubic-bezier(0.16, 0.9, 0.3, 1.04) both;
    }
    .coin {
      position: relative;
      transform-style: preserve-3d;
      -webkit-transform-style: preserve-3d;
    }
    .coin.settling {
      transition: transform 0.9s var(--spring);
    }
    .face {
      display: block;
      backface-visibility: hidden;
      -webkit-backface-visibility: hidden;
    }
    .front {
      transform: translateZ(5px);
    }
    .back {
      position: absolute;
      inset: 0;
      transform: rotateY(180deg) translateZ(5px);
    }
    .edge {
      position: absolute;
      inset: 0;
    }
    .back text {
      font-family: var(--font-rounded);
      font-size: 6.5px;
      font-weight: 600;
      fill: #5b5b63;
      letter-spacing: 0.3px;
    }
    .back text.lead {
      font-size: 8px;
      font-weight: 800;
    }
    .back.gold text {
      fill: #6e4c0c;
    }
    .back text.dim {
      fill: #6e6e73;
    }
    .hint {
      font-size: 13px;
      margin: 0 0 14px;
    }
    .family {
      margin-top: 4px;
    }
    h2 {
      font-size: 24px;
      font-weight: 700;
      margin: 4px 0 6px;
    }
    .desc {
      margin: 0 0 14px;
      font-size: 17px;
      color: var(--text-2);
      max-width: 340px;
    }
    .status {
      font-family: var(--font-rounded);
      font-size: 20px;
      font-weight: 700;
      margin-bottom: 6px;
    }
    .status.ok {
      color: var(--ok);
    }
    .meter {
      width: 220px;
      height: 6px;
      border-radius: 3px;
      background: var(--surface-2);
      overflow: hidden;
      margin: 4px 0 8px;
    }
    .meter span {
      display: block;
      height: 100%;
      border-radius: 3px;
    }
    @keyframes medal-spin {
      from {
        opacity: 0;
        transform: rotateY(-360deg) scale(0.6);
      }
      to {
        opacity: 1;
        transform: none;
      }
    }
  `,
})
export class BadgeDetail {
  readonly badge = input.required<Achievement>();
  readonly closed = output<void>();

  protected readonly size = SIZE;
  /** Profondeurs des couches de la tranche (px), entre les deux faces. */
  protected readonly edges = [-4.5, -3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5, 4.5];
  protected readonly angle = signal(0);
  protected readonly dragging = signal(false);
  private startX = 0;
  private startAngle = 0;

  private readonly achievements = inject(AchievementsStore);
  protected readonly art = computed(() => badgeArt(this.badge()));
  /** Animation rare liée au défi, s'il y en a une. */
  protected readonly fx = computed(() => CHALLENGE_FX[this.badge().id] ?? null);
  protected readonly shape = computed(() => MEDAL_SHAPES[this.art().shape]);
  /** Le dos est du même métal que la face. */
  protected readonly backStops = computed(() =>
    this.art().metal === 'gold' ? ['#fff3c9', '#c99b3c', '#f4dc93', '#9c6d17'] : ['#f4f4f7', '#a9a9b1', '#e4e4e8', '#8b8b93'],
  );
  protected readonly edgeColor = computed(() => (!this.badge().earned ? '#1c1c1e' : this.art().metal === 'gold' ? '#8a6216' : '#74747c'));
  protected readonly family = computed(() => tr(CATEGORY_LABEL[this.badge().category]));
  protected readonly pct = computed(() => Math.round(progressOf(this.badge()) * 100));
  protected readonly earnedOn = computed(() => (this.badge().earnedOn ? formatDayFull(this.badge().earnedOn!) : ''));

  protected readonly engraving = computed(() => {
    const b = this.badge();
    const title = wrap(b.title.toUpperCase());
    return b.earned ? [...title, '', b.earnedOn ? formatDayFull(b.earnedOn) : ''] : [...title, '', progressText(b)];
  });
  protected readonly engravingTop = computed(() => 50 - ((this.engraving().length - 1) * 9) / 2 + 2);

  protected readonly ariaLabel = computed(() => {
    const b = this.badge();
    return b.earned
      ? tr('Médaille {title}, obtenue', { title: b.title })
      : tr('Médaille {title}, à gagner : {progress}', { title: b.title, progress: progressText(b) });
  });

  protected readonly progressText = progressText;
  protected readonly remainingText = remainingText;

  protected grab(e: PointerEvent): void {
    this.dragging.set(true);
    this.startX = e.clientX;
    this.startAngle = this.angle();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  protected drag(e: PointerEvent): void {
    if (this.dragging()) this.angle.set(this.startAngle + (e.clientX - this.startX) * 0.9);
  }

  /** Au relâché, la médaille se pose sur la face la plus proche, avec un ressort. */
  protected release(): void {
    if (!this.dragging()) return;
    this.dragging.set(false);
    this.angle.set(Math.round(this.angle() / 180) * 180);
  }

  protected playFx(): void {
    this.achievements.replay(this.badge());
  }

  protected turn(delta: number): void {
    this.angle.update(a => a + delta);
  }
}

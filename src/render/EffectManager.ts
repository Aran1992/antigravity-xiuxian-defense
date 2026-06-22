import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { Camera } from './Camera';
import { GameEngine } from '../core/GameEngine';
import type { TriggerContext } from '../core/tca/TriggerManager';

interface TrailParticle {
  graphics: Graphics;
  x: number;
  y: number;
  size: number;
  alpha: number;
  color: number;
}

interface FloatingText {
  textNode: Text;
  vy: number;
  timer: number;
}

interface VisualEffect {
  graphics: Graphics;
  update: (dt: number) => boolean; // returns false when effect ends and needs cleanup
}

export class EffectManager {
  private trailParticles: TrailParticle[] = [];
  private floatingTexts: FloatingText[] = [];
  private activeEffects: VisualEffect[] = [];

  constructor(
    private effectContainer: Container,
    private camera: Camera
  ) {}

  /**
   * Registers global triggers that create visual effects.
   */
  public registerListeners(engine: GameEngine): void {
    // Splash Wave effect
    engine.triggerManager.subscribe('ON_SPLASH_EFFECT', (ctx: TriggerContext) => {
      const splashRing = new Graphics();
      this.effectContainer.addChild(splashRing);

      let currentRadius = 10;
      const targetRadius = ctx.radius || 110;

      this.activeEffects.push({
        graphics: splashRing,
        update: (dt) => {
          currentRadius += (targetRadius - currentRadius) * dt * 8;
          const alpha = 1.0 - (currentRadius / targetRadius);
          
          splashRing.clear();
          splashRing.circle(0, 0, currentRadius).stroke({ color: 0xff8c00, width: 2, alpha });
          
          const screenPos = this.camera.toScreen(ctx.x || 0, ctx.y || 0);
          splashRing.x = screenPos.x;
          splashRing.y = screenPos.y;

          return currentRadius < targetRadius - 1;
        }
      });
    });

    // Chain Lightning line effect
    engine.triggerManager.subscribe('ON_CHAIN_EFFECT', (ctx: TriggerContext) => {
      const lightning = new Graphics();
      this.effectContainer.addChild(lightning);

      let life = 0.15; // 0.15s duration
      
      // Calculate mid points to draw a jagged line
      const startX = ctx.startX || 0;
      const startY = ctx.startY || 0;
      const endX = ctx.endX || 0;
      const endY = ctx.endY || 0;
      
      const midX = (startX + endX) / 2 + (Math.random() - 0.5) * 40;
      const midY = (startY + endY) / 2 + (Math.random() - 0.5) * 40;

      this.activeEffects.push({
        graphics: lightning,
        update: (dt) => {
          life -= dt;
          if (life <= 0) return false;

          const screenStart = this.camera.toScreen(startX, startY);
          const screenMid = this.camera.toScreen(midX, midY);
          const screenEnd = this.camera.toScreen(endX, endY);

          lightning.clear();
          // Glow effect (wide line with high alpha)
          lightning.moveTo(screenStart.x, screenStart.y)
                   .lineTo(screenMid.x, screenMid.y)
                   .lineTo(screenEnd.x, screenEnd.y)
                   .stroke({ color: 0x00ffff, width: 4, alpha: life / 0.15 });

          // Center bright bolt
          lightning.moveTo(screenStart.x, screenStart.y)
                   .lineTo(screenMid.x, screenMid.y)
                   .lineTo(screenEnd.x, screenEnd.y)
                   .stroke({ color: 0xffffff, width: 1.5, alpha: life / 0.15 });

          return true;
        }
      });
    });
  }

  /**
   * Spawns a floating text that floats upward and fades away.
   */
  public spawnFloatingText(text: string, worldX: number, worldY: number, color: number, fontSize: number = 20): void {
    const style = new TextStyle({
      fontFamily: 'Outfit, Inter, sans-serif',
      fontSize,
      fontWeight: '900',
      fill: color,
      stroke: { color: 0x000000, width: 4 },
      dropShadow: {
        color: 0x000000,
        alpha: 0.5,
        blur: 4,
        distance: 2
      }
    });

    const pixiText = new Text({ text, style });
    pixiText.anchor.set(0.5);

    const screenPos = this.camera.toScreen(worldX, worldY - 20);
    pixiText.x = screenPos.x;
    pixiText.y = screenPos.y;

    this.effectContainer.addChild(pixiText);
    this.floatingTexts.push({
      textNode: pixiText,
      vy: -75 - Math.random() * 50, // Float speed pixels/sec
      timer: 0.6 // 0.6s lifetime
    });
  }

  /**
   * Helper to spawn a trail particle at specific position.
   */
  public spawnTrailParticle(screenX: number, screenY: number): void {
    // Spawn trails periodically (e.g. 35% chance per frame to look soft)
    if (Math.random() > 0.35) return;

    const g = new Graphics();
    const size = Math.random() * 3 + 2;
    const color = 0x00ffff; // Cyan flare
    const alpha = 0.6;

    g.circle(0, 0, size).fill({ color, alpha });
    g.x = screenX;
    g.y = screenY;

    this.effectContainer.addChild(g);
    this.trailParticles.push({
      graphics: g,
      x: screenX,
      y: screenY,
      size,
      alpha,
      color
    });
  }

  /**
   * Updates all active effects, trail particles, and floating texts.
   */
  public update(dt: number): void {
    // 1. Update Trail Particles
    for (let i = this.trailParticles.length - 1; i >= 0; i--) {
      const p = this.trailParticles[i];
      p.alpha -= dt * 2.2;
      p.size -= dt * 10;

      if (p.alpha <= 0 || p.size <= 0) {
        p.graphics.destroy();
        this.trailParticles.splice(i, 1);
      } else {
        p.graphics.clear();
        p.graphics.circle(0, 0, p.size).fill({ color: p.color, alpha: p.alpha });
        // Drift particle slightly downward (scrolling illusion)
        p.y += dt * 30;
        p.graphics.x = p.x;
        p.graphics.y = p.y;
      }
    }

    // 2. Update Floating Texts
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const f = this.floatingTexts[i];
      f.timer -= dt;
      if (f.timer <= 0) {
        f.textNode.destroy();
        this.floatingTexts.splice(i, 1);
      } else {
        f.textNode.y += f.vy * dt;
        f.textNode.alpha = f.timer / 0.6;
      }
    }

    // 3. Update Active Visual Effects (splash ring, lightning)
    for (let i = this.activeEffects.length - 1; i >= 0; i--) {
      const effect = this.activeEffects[i];
      const keepAlive = effect.update(dt);
      if (!keepAlive) {
        effect.graphics.destroy();
        this.activeEffects.splice(i, 1);
      }
    }
  }

  /**
   * Clean up all visual elements managed by EffectManager
   */
  public destroy(): void {
    for (const p of this.trailParticles) {
      p.graphics.destroy();
    }
    this.trailParticles = [];

    for (const f of this.floatingTexts) {
      f.textNode.destroy();
    }
    this.floatingTexts = [];

    for (const e of this.activeEffects) {
      e.graphics.destroy();
    }
    this.activeEffects = [];
  }
}

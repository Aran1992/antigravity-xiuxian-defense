import { Application, Container, Graphics, Text, TextStyle } from 'pixi.js';
import { GameEngine } from '../core/GameEngine';
import { Camera } from './Camera';
import { TransformComponent } from '../core/components/TransformComponent';
import { HealthComponent } from '../core/components/HealthComponent';
import { ProjectileComponent } from '../core/components/ProjectileComponent';
import { HeroTag } from '../core/components/HeroTag';
import { EnemyTag } from '../core/components/EnemyTag';
import { TriggerType } from '../core/tca/TriggerManager';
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

export class GameView {
  private app!: Application;
  private camera!: Camera;
  
  // Containers mapping logic entity ID -> Pixi Container
  private visualEntities: Map<string, Container> = new Map();
  private tintResetTimers: Map<string, number> = new Map(); // entityId -> timer

  // Layers
  private bgContainer!: Container;
  private gameContainer!: Container;
  private effectContainer!: Container;

  // Effects & Particles lists
  private trailParticles: TrailParticle[] = [];
  private floatingTexts: FloatingText[] = [];
  private activeEffects: VisualEffect[] = [];

  // Background stars for parallax scrolling
  private bgStars: { graphics: Graphics; worldY: number; speedFactor: number; initialX: number }[] = [];

  // Camera Shake
  private shakeTimer: number = 0;
  private shakeIntensity: number = 0;

  constructor(private engine: GameEngine) {
    this.camera = new Camera(450, 800);
  }

  /**
   * Initializes PixiJS Canvas and registers event hooks.
   */
  public async init(parentElement: HTMLElement): Promise<void> {
    this.app = new Application();
    
    // PixiJS v8 Async Initialization
    await this.app.init({
      width: 450,
      height: 800,
      antialias: true,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
      background: '#0a0f1d' // Deep cosmic navy background
    });

    parentElement.appendChild(this.app.canvas);

    // Setup visual containers for layering
    this.bgContainer = new Container();
    this.gameContainer = new Container();
    this.effectContainer = new Container();

    this.app.stage.addChild(this.bgContainer);
    this.app.stage.addChild(this.gameContainer);
    this.app.stage.addChild(this.effectContainer);

    this.createBackgroundStars();
    this.setupLogicListeners();

    // Start Pixi Ticker loop
    this.app.ticker.add((ticker) => {
      // ticker.deltaTime is normally around 1.0 at 60fps. Convert to elapsed seconds
      const dt = ticker.elapsedMS / 1000;
      this.update(dt);
    });
  }

  /**
   * Spawns stars of random sizes and layers to build visual depth when scrolling.
   */
  private createBackgroundStars(): void {
    const numStars = 60;
    for (let i = 0; i < numStars; i++) {
      const starG = new Graphics();
      const radius = Math.random() * 2 + 0.5;
      
      // Choose star colors (light cyan, soft yellow, purple, white)
      const colors = [0xffffff, 0xa5f3fc, 0xfef08a, 0xc084fc];
      const color = colors[Math.floor(Math.random() * colors.length)];
      
      starG.circle(0, 0, radius).fill({ color, alpha: Math.random() * 0.7 + 0.3 });
      
      const initialX = (Math.random() - 0.5) * 600; // wide span
      const worldY = Math.random() * 1200 - 400;     // distributed Y
      const speedFactor = Math.random() * 0.4 + 0.2; // parallax speed
      
      this.bgContainer.addChild(starG);
      this.bgStars.push({ graphics: starG, worldY, speedFactor, initialX });
    }
  }

  private setupLogicListeners(): void {
    // 1. Logic entity created hook
    this.engine.world.onEntityCreated((entity) => {
      this.createVisualRepresentation(entity);
    });

    // 2. Logic entity destroyed hook
    this.engine.world.onEntityDestroyed((entity) => {
      const container = this.visualEntities.get(entity.id);
      if (container) {
        container.destroy({ children: true });
        this.visualEntities.delete(entity.id);
        this.tintResetTimers.delete(entity.id);
      }
    });

    // 3. Melee damage (ON_HERO_HIT) -> Trigger Screen Shake
    this.engine.triggerManager.subscribe(TriggerType.ON_HERO_HIT, (ctx: TriggerContext) => {
      this.triggerCameraShake(0.25, 12);
      this.spawnFloatingText(`-${ctx.damage}`, ctx.hero!, 0xff3344);
    });

    // 4. Bullet Hit (ON_ENEMY_HIT) -> Flash enemy red & float damage numbers
    this.engine.triggerManager.subscribe(TriggerType.ON_ENEMY_HIT, (ctx: TriggerContext) => {
      if (ctx.enemy) {
        //受击红闪
        const container = this.visualEntities.get(ctx.enemy.id);
        if (container) {
          // Set tinting on child graphics objects
          container.children.forEach(child => {
            if (child instanceof Graphics) {
              child.tint = 0xff3b3b;
            }
          });
          this.tintResetTimers.set(ctx.enemy.id, 0.08); // reset in 0.08s
        }
        
        // Float damage number at enemy position
        const isSplash = ctx.isSecondary;
        this.spawnFloatingText(
          `-${ctx.damage?.toFixed(0)}`, 
          ctx.enemy, 
          isSplash ? 0xffbe1a : 0xffffff, // Orange float for splash, white for standard
          isSplash ? 16 : 20
        );
      }
    });

    // 5. Upgrade Heal Float
    this.engine.triggerManager.subscribe('ON_HERO_HEAL', (ctx: TriggerContext) => {
      if (ctx.hero) {
        this.spawnFloatingText(`+${ctx.damage}`, ctx.hero, 0x10b981, 22);
      }
    });

    // 6. Splash Wave effect
    this.engine.triggerManager.subscribe('ON_SPLASH_EFFECT', (ctx: TriggerContext) => {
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

    // 7. Chain Lightning line effect
    this.engine.triggerManager.subscribe('ON_CHAIN_EFFECT', (ctx: TriggerContext) => {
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
  private spawnFloatingText(text: string, entity: Container | any, color: number, fontSize: number = 20): void {
    const transform = entity.getComponent ? entity.getComponent(TransformComponent) : null;
    if (!transform) return;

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

    const screenPos = this.camera.toScreen(transform.x, transform.y - 20);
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
   * Triggers a Camera Shake.
   */
  public triggerCameraShake(duration: number, intensity: number): void {
    this.shakeTimer = duration;
    this.shakeIntensity = intensity;
  }

  /**
   * Creates Pixi graphic wrappers for logic entities.
   */
  private createVisualRepresentation(entity: any): void {
    const container = new Container();
    this.gameContainer.addChild(container);
    this.visualEntities.set(entity.id, container);

    const transform = entity.getComponent(TransformComponent);
    if (!transform) return;

    if (entity.hasComponent(HeroTag)) {
      // 1. HERO GRAPHICS (Player)
      // Light blue aura circle
      const aura = new Graphics();
      aura.circle(0, 0, 24).fill({ color: 0x0ea5e9, alpha: 0.25 });
      container.addChild(aura);

      // Rotating Rune Ring (Sword magic circle)
      const runeRing = new Graphics();
      runeRing.circle(0, 0, 20).stroke({ color: 0x0ea5e9, width: 1.5, alpha: 0.6 });
      // Draw 4 tick marks around it
      for (let r = 0; r < 4; r++) {
        const ang = (r * Math.PI) / 2;
        runeRing.moveTo(Math.cos(ang) * 16, Math.sin(ang) * 16)
                .lineTo(Math.cos(ang) * 22, Math.sin(ang) * 22)
                .stroke({ color: 0x38bdf8, width: 2 });
      }
      runeRing.name = 'runeRing';
      container.addChild(runeRing);

      // Main core
      const core = new Graphics();
      core.circle(0, 0, 12).fill({ color: 0xffffff }).stroke({ color: 0x0284c7, width: 3 });
      container.addChild(core);

      // Pointer direction pointer (劍氣)
      const pointer = new Graphics();
      pointer.moveTo(0, 0).lineTo(15, 0).stroke({ color: 0xffffff, width: 3 });
      pointer.moveTo(15, 0).lineTo(10, -5).lineTo(10, 5).lineTo(15, 0).fill({ color: 0xffffff });
      pointer.name = 'pointer';
      container.addChild(pointer);

    } else if (entity.hasComponent(EnemyTag)) {
      // 2. ENEMY GRAPHICS
      // Melee weapon reach indicator circle (very faint)
      const reach = new Graphics();
      reach.circle(0, 0, 20).fill({ color: 0xef4444, alpha: 0.15 });
      container.addChild(reach);

      // Spiky monster shell
      const body = new Graphics();
      body.circle(0, 0, 14)
          .fill({ color: 0x1e1b4b }) // Deep dark purple
          .stroke({ color: 0xef4444, width: 2 }); // red outline
      
      // Draw eyes
      body.circle(-5, -4, 2.5).fill({ color: 0xff2222 });
      body.circle(-5, 4, 2.5).fill({ color: 0xff2222 });
      
      // Spikes
      body.moveTo(14, 0).lineTo(18, -3).lineTo(14, -6).fill({ color: 0xef4444 });
      body.moveTo(14, 0).lineTo(18, 3).lineTo(14, 6).fill({ color: 0xef4444 });

      body.name = 'body';
      container.addChild(body);

      // Floating HP Bar background
      const hpBg = new Graphics();
      hpBg.rect(-16, -26, 32, 4).fill({ color: 0x334155 });
      hpBg.name = 'hpBg';
      container.addChild(hpBg);

      // Floating HP Bar value
      const hpFill = new Graphics();
      hpFill.rect(-16, -26, 32, 4).fill({ color: 0xef4444 });
      hpFill.name = 'hpFill';
      container.addChild(hpFill);

    } else if (entity.hasComponent(ProjectileComponent)) {
      // 3. PROJECTILE GRAPHICS
      // Projectile Shadow (drawn on ground plane)
      const shadow = new Graphics();
      shadow.ellipse(0, 0, 8, 3).fill({ color: 0x000000, alpha: 0.35 });
      shadow.name = 'shadow';
      container.addChild(shadow);

      // Actual Bullet core (offsets vertically on Y to represent trajectory)
      const bulletCore = new Container();
      bulletCore.name = 'bulletCore';
      
      const fireG = new Graphics();
      // Glowing bullet bead
      fireG.circle(0, 0, 6).fill({ color: 0x00ffff }).stroke({ color: 0xffffff, width: 1.5 });
      // Inner star aura
      fireG.circle(0, 0, 2.5).fill({ color: 0xffffff });
      
      bulletCore.addChild(fireG);
      container.addChild(bulletCore);
    }
  }

  /**
   * Main render update function called every tick.
   * Drives physics engine, aligns screen positions, updates effects.
   */
  public update(dt: number): void {
    // 1. Tick engine logic
    this.engine.tick(dt);

    const hero = this.engine.getHero();
    if (hero) {
      const heroTrans = hero.getComponent(TransformComponent)!;
      // Smooth Camera tracking target Y position
      const targetY = heroTrans.y;
      const followSpeed = 6; // Interpolation speed
      this.camera.targetY += (targetY - this.camera.targetY) * dt * followSpeed;
      this.camera.targetX = 0; // Hero stays X-centered
    }

    // Apply Camera Shake offsets
    let camOffsetX = 0;
    let camOffsetY = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer -= dt;
      camOffsetX = (Math.random() - 0.5) * this.shakeIntensity;
      camOffsetY = (Math.random() - 0.5) * this.shakeIntensity;
    }

    // 2. Parallax Scroll Background Stars
    for (const star of this.bgStars) {
      // Background scroll coordinate
      const worldY = star.worldY;
      const screenPos = this.camera.toScreen(star.initialX, worldY * star.speedFactor);
      
      star.graphics.x = screenPos.x;
      star.graphics.y = screenPos.y;

      // Wrap-around logic: if stars scroll out of bottom screen, wrap to top
      const screenBottom = this.camera.viewHeight;
      if (star.graphics.y > screenBottom + 50) {
        // Teleport star further ahead in world coordinate
        star.worldY = (this.camera.targetY / star.speedFactor) + (this.camera.viewHeight + 100);
      }
    }

    // 3. Update Visual Entities Position/Animations
    const entities = this.engine.world.getEntities();
    for (const entity of entities) {
      const transform = entity.getComponent(TransformComponent);
      const container = this.visualEntities.get(entity.id);

      if (!transform || !container) continue;

      // Map world coords to screen, adding screen shake
      const screenPos = this.camera.toScreen(transform.x, transform.y);
      container.x = screenPos.x + camOffsetX;
      container.y = screenPos.y + camOffsetY;

      // Update unit-specific behaviors/animations
      if (entity.hasComponent(HeroTag)) {
        // Rotate Hero's rune ring
        const runeRing = container.getChildByName('runeRing');
        if (runeRing) {
          runeRing.rotation += dt * 1.5;
        }

        // Align hero's weapon sword pointer rotation
        const pointer = container.getChildByName('pointer');
        if (pointer) {
          // Smooth rotation transition towards logic look angle
          let diff = transform.angle - pointer.rotation;
          // Normalise angles
          diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          pointer.rotation += diff * dt * 10;
        }

      } else if (entity.hasComponent(EnemyTag)) {
        // Align enemy sprite direction
        const body = container.getChildByName('body');
        if (body) {
          // Adjust sprite angle to match logic movement angle
          let diff = transform.angle - body.rotation;
          diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          body.rotation += diff * dt * 10;
        }

        // Update health bar percentage
        const health = entity.getComponent(HealthComponent)!;
        const hpFill = container.getChildByName('hpFill') as Graphics;
        const hpBg = container.getChildByName('hpBg') as Graphics;
        
        if (hpFill && hpBg) {
          // Hide HP bar if full health
          if (health.hp >= health.maxHp) {
            hpFill.visible = false;
            hpBg.visible = false;
          } else {
            hpFill.visible = true;
            hpBg.visible = true;
            const hpRatio = health.hp / health.maxHp;
            hpFill.clear().rect(-16, -26, 32 * hpRatio, 4).fill({ color: 0xef4444 });
          }
        }

        // Recovery flash tinting
        if (this.tintResetTimers.has(entity.id)) {
          let time = this.tintResetTimers.get(entity.id)! - dt;
          if (time <= 0) {
            this.tintResetTimers.delete(entity.id);
            if (body instanceof Graphics) body.tint = 0xffffff;
            container.children.forEach(c => {
              if (c instanceof Graphics && c.name === 'body') {
                c.tint = 0xffffff;
              }
            });
          } else {
            this.tintResetTimers.set(entity.id, time);
          }
        }

      } else if (entity.hasComponent(ProjectileComponent)) {
        // Projectile arc trajectory offset calculation
        const proj = entity.getComponent(ProjectileComponent)!;
        const bulletCore = container.getChildByName('bulletCore') as Container;
        const shadow = container.getChildByName('shadow') as Graphics;

        // Visual Parabolic height offset: h = 4 * H_max * t * (1 - t)
        const h = 4 * proj.maxHeight * proj.progress * (1 - proj.progress);
        
          if (bulletCore) {
            bulletCore.y = -h; // Offset upward on screen Y
            
            // Generate particle trails
            this.spawnTrailParticle(
              container.x, 
              container.y - h
            );
          }

        // Scale shadow size relative to projectile height
        if (shadow) {
          const shadowScale = Math.max(0.2, 1.0 - (h / proj.maxHeight) * 0.5);
          shadow.scale.set(shadowScale);
          shadow.alpha = Math.max(0.1, 0.35 - (h / proj.maxHeight) * 0.25);
        }
      }
    }

    // 4. Update Trail Particles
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

    // 5. Update Floating Texts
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

    // 6. Update Active Visual Effects (splash ring, lightning)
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
   * Helper to spawn a trail particle at specific position.
   */
  private spawnTrailParticle(screenX: number, screenY: number): void {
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
   * Cleanup everything.
   */
  public destroy(): void {
    if (this.app) {
      this.app.destroy(true, { children: true, texture: true });
    }
    this.trailParticles = [];
    this.floatingTexts = [];
    this.activeEffects = [];
    this.visualEntities.clear();
  }
}

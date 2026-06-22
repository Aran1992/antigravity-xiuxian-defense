import { Application, Container } from 'pixi.js';
import { GameEngine } from '../core/GameEngine';
import { Camera } from './Camera';
import { TransformComponent } from '../core/components/TransformComponent';
import { HeroTag } from '../core/components/HeroTag';
import { EnemyTag } from '../core/components/EnemyTag';
import { ProjectileComponent } from '../core/components/ProjectileComponent';
import { TriggerType } from '../core/tca/TriggerManager';
import type { TriggerContext } from '../core/tca/TriggerManager';
import { Entity } from '../core/ecs/Entity';

import { BackgroundView } from './BackgroundView';
import { EffectManager } from './EffectManager';
import { VisualEntity } from './entity/VisualEntity';
import { HeroView } from './entity/HeroView';
import { EnemyView } from './entity/EnemyView';
import { ProjectileView } from './entity/ProjectileView';

export class GameView {
  private app!: Application;
  private camera!: Camera;

  // Containers mapping logic entity ID -> Visual Entity wrapper
  private visualEntities: Map<string, VisualEntity> = new Map();

  // Layers
  private bgContainer!: Container;
  private gameContainer!: Container;
  private effectContainer!: Container;

  // Sub-systems
  private backgroundView!: BackgroundView;
  private effectManager!: EffectManager;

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

    // Instantiate sub-systems
    this.backgroundView = new BackgroundView(this.bgContainer);
    this.effectManager = new EffectManager(this.effectContainer, this.camera);
    this.effectManager.registerListeners(this.engine);

    this.setupLogicListeners();

    // Start Pixi Ticker loop
    this.app.ticker.add((ticker) => {
      // ticker.deltaTime is normally around 1.0 at 60fps. Convert to elapsed seconds
      const dt = ticker.elapsedMS / 1000;
      this.update(dt);
    });
  }

  private setupLogicListeners(): void {
    // 1. Logic entity created hook
    this.engine.world.onEntityCreated((entity) => {
      this.createVisualRepresentation(entity);
    });

    // 2. Logic entity destroyed hook
    this.engine.world.onEntityDestroyed((entity) => {
      const visualEntity = this.visualEntities.get(entity.id);
      if (visualEntity) {
        visualEntity.destroy();
        this.visualEntities.delete(entity.id);
      }
    });

    // 3. Melee damage (ON_HERO_HIT) -> Trigger Screen Shake & floating text
    this.engine.triggerManager.subscribe(TriggerType.ON_HERO_HIT, (ctx: TriggerContext) => {
      this.triggerCameraShake(0.25, 12);
      if (ctx.hero) {
        const trans = ctx.hero.getComponent(TransformComponent);
        if (trans) {
          this.effectManager.spawnFloatingText(`-${ctx.damage}`, trans.x, trans.y, 0xff3344);
        }
      }
    });

    // 4. Bullet Hit (ON_ENEMY_HIT) -> Flash enemy red & float damage numbers
    this.engine.triggerManager.subscribe(TriggerType.ON_ENEMY_HIT, (ctx: TriggerContext) => {
      if (ctx.enemy) {
        //受击红闪
        const visualEntity = this.visualEntities.get(ctx.enemy.id);
        if (visualEntity && visualEntity instanceof EnemyView) {
          visualEntity.flashRed();
        }

        // Float damage number at enemy position
        const trans = ctx.enemy.getComponent(TransformComponent);
        if (trans) {
          const isSplash = ctx.isSecondary;
          this.effectManager.spawnFloatingText(
            `-${ctx.damage?.toFixed(0)}`,
            trans.x,
            trans.y,
            isSplash ? 0xffbe1a : 0xffffff, // Orange float for splash, white for standard
            isSplash ? 16 : 20
          );
        }
      }
    });

    // 5. Upgrade Heal Float
    this.engine.triggerManager.subscribe('ON_HERO_HEAL', (ctx: TriggerContext) => {
      if (ctx.hero) {
        const trans = ctx.hero.getComponent(TransformComponent);
        if (trans) {
          this.effectManager.spawnFloatingText(`+${ctx.damage}`, trans.x, trans.y, 0x10b981, 22);
        }
      }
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
  private createVisualRepresentation(entity: Entity): void {
    const transform = entity.getComponent(TransformComponent);
    if (!transform) return;

    let visualEntity: VisualEntity | null = null;

    if (entity.hasComponent(HeroTag)) {
      visualEntity = new HeroView(this.gameContainer, entity);
    } else if (entity.hasComponent(EnemyTag)) {
      visualEntity = new EnemyView(this.gameContainer, entity);
    } else if (entity.hasComponent(ProjectileComponent)) {
      visualEntity = new ProjectileView(this.gameContainer, entity, this.effectManager);
    }

    if (visualEntity) {
      this.visualEntities.set(entity.id, visualEntity);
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
    const shakeOffset = { x: camOffsetX, y: camOffsetY };

    // 2. Parallax Scroll Background Stars
    if (this.backgroundView) {
      this.backgroundView.update(dt, this.camera);
    }

    // 3. Update Visual Entities Position/Animations
    const entities = this.engine.world.getEntities();
    for (const entity of entities) {
      const visualEntity = this.visualEntities.get(entity.id);
      if (visualEntity) {
        visualEntity.update(dt, this.camera, shakeOffset);
      }
    }

    // 4. Update effects and particles
    if (this.effectManager) {
      this.effectManager.update(dt);
    }
  }

  /**
   * Cleanup everything.
   */
  public destroy(): void {
    if (this.backgroundView) {
      this.backgroundView.destroy();
    }
    if (this.effectManager) {
      this.effectManager.destroy();
    }
    for (const visualEntity of this.visualEntities.values()) {
      visualEntity.destroy();
    }
    this.visualEntities.clear();

    if (this.app) {
      this.app.destroy(true, { children: true, texture: true });
    }
  }
}

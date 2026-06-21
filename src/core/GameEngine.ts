import { World } from './ecs/World';
import { Entity } from './ecs/Entity';
import { TransformComponent } from './components/TransformComponent';
import { MovementComponent } from './components/MovementComponent';
import { HealthComponent } from './components/HealthComponent';
import { CombatComponent } from './components/CombatComponent';
import { StateComponent } from './components/StateComponent';
import { TcaComponent } from './components/TcaComponent';
import type { TcaEffect } from './components/TcaComponent';
import { HeroTag } from './components/HeroTag';
import { EnemyTag } from './components/EnemyTag';

import { MovementSystem } from './systems/MovementSystem';
import { BehaviorSystem } from './systems/BehaviorSystem';
import { ProjectileSystem } from './systems/ProjectileSystem';
import { CombatSystem } from './systems/CombatSystem';
import { StateSystem } from './systems/StateSystem';

import { TriggerManager, TriggerType } from './tca/TriggerManager';

export interface CardUpgrade {
  id: string;
  name: string;
  description: string;
  effect?: TcaEffect;
  statModifier?: (hero: Entity) => void;
}

export class GameEngine {
  public world: World;
  public triggerManager: TriggerManager;

  public score: number = 0;
  public kills: number = 0;
  public xp: number = 0;
  public level: number = 1;
  public xpNeeded: number = 100;
  public wave: number = 1;
  public waveTimer: number = 0;
  
  public isPaused: boolean = false;
  public isGameOver: boolean = false;

  private spawnTimer: number = 0;
  private spawnInterval: number = 2.5; // Seconds between spawns

  // Upgrade card library
  public readonly CARD_POOL: CardUpgrade[] = [
    {
      id: 'splash_fire',
      name: 'Splashing Flame',
      description: 'Attacks deal 50% splash damage to nearby enemies on hit.',
      effect: {
        id: 'splash_fire',
        name: 'Splash Damage',
        trigger: TriggerType.ON_ENEMY_HIT,
        conditionType: 'NONE',
        conditionParams: {},
        actionType: 'SPLASH_DAMAGE',
        actionParams: { radius: 110, factor: 0.5 }
      }
    },
    {
      id: 'chain_lightning',
      name: 'Chain Lightning',
      description: '35% chance on hit to chain 70% damage to another enemy.',
      effect: {
        id: 'chain_lightning',
        name: 'Chain Lightning',
        trigger: TriggerType.ON_ENEMY_HIT,
        conditionType: 'CHANCE',
        conditionParams: { probability: 0.35 },
        actionType: 'CHAIN_LIGHTNING',
        actionParams: { range: 180, factor: 0.7 }
      }
    },
    {
      id: 'healing_strike',
      name: 'Soul Devour',
      description: '50% chance to restore 12 HP when defeating an enemy.',
      effect: {
        id: 'healing_strike',
        name: 'Heal on Kill',
        trigger: TriggerType.ON_ENEMY_KILLED,
        conditionType: 'CHANCE',
        conditionParams: { probability: 0.5 },
        actionType: 'HEAL_HERO',
        actionParams: { amount: 12 }
      }
    },
    {
      id: 'multishot',
      name: 'Double Shot',
      description: 'Fires an extra bullet at a wide angle for spread combat.',
      effect: {
        id: 'multishot',
        name: 'Double Projectile',
        trigger: TriggerType.ON_ATTACK,
        conditionType: 'NONE',
        conditionParams: {},
        actionType: 'MULTISHOT_ADD',
        actionParams: { amount: 1 }
      }
    },
    {
      id: 'atk_speed',
      name: 'Wind Walker',
      description: 'Increases attack speed by 25%.',
      statModifier: (hero: Entity) => {
        const combat = hero.getComponent(CombatComponent);
        if (combat) {
          combat.attackCooldown *= 0.8; // reduces delay
        }
      }
    },
    {
      id: 'dmg_boost',
      name: 'Heavenly Might',
      description: 'Increases attack damage by 6.',
      statModifier: (hero: Entity) => {
        const combat = hero.getComponent(CombatComponent);
        if (combat) {
          combat.damage += 6;
        }
      }
    },
    {
      id: 'hp_boost',
      name: 'Iron Skin',
      description: 'Increases maximum Health by 40 and heals 40 HP.',
      statModifier: (hero: Entity) => {
        const hp = hero.getComponent(HealthComponent);
        if (hp) {
          hp.maxHp += 40;
          hp.heal(40);
        }
      }
    }
  ];

  // Callback to inform UI when card selection is needed
  public onLevelUpCallback: ((options: CardUpgrade[]) => void) | null = null;
  public onGameOverCallback: (() => void) | null = null;

  constructor() {
    this.world = new World();
    this.triggerManager = new TriggerManager();

    // Register systems
    this.world.addSystem(new MovementSystem());
    this.world.addSystem(new BehaviorSystem());
    this.world.addSystem(new ProjectileSystem(this.triggerManager));
    this.world.addSystem(new CombatSystem(this.triggerManager));
    this.world.addSystem(new StateSystem());

    this.setupTriggers();
  }

  /**
   * Initializes or restarts the game.
   */
  public start(): void {
    this.world.clear();
    
    this.score = 0;
    this.kills = 0;
    this.xp = 0;
    this.level = 1;
    this.xpNeeded = 100;
    this.wave = 1;
    this.waveTimer = 0;
    this.spawnInterval = 2.5;
    this.spawnTimer = 0;
    this.isPaused = false;
    this.isGameOver = false;

    // Register systems again since clear resets them
    this.world.addSystem(new MovementSystem());
    this.world.addSystem(new BehaviorSystem());
    this.world.addSystem(new ProjectileSystem(this.triggerManager));
    this.world.addSystem(new CombatSystem(this.triggerManager));
    this.world.addSystem(new StateSystem());

    // Spawn Hero
    const hero = this.world.createEntity('hero');
    hero.addComponent(new HeroTag());
    hero.addComponent(new TransformComponent(0, 0, Math.PI / 2));
    hero.addComponent(new MovementComponent(0, 0, 50)); // moves upward at 50 units/sec
    hero.addComponent(new HealthComponent(100, 100));
    hero.addComponent(new CombatComponent(240, 0.9, 0, 12)); // attack range 240, cooldown 0.9s, dmg 12
    hero.addComponent(new StateComponent());
    hero.addComponent(new TcaComponent());
  }

  private setupTriggers(): void {
    // 1. Enemy Defeated Trigger
    this.triggerManager.subscribe(TriggerType.ON_ENEMY_KILLED, () => {
      this.kills++;
      this.score += 10 * this.wave;
      this.gainXp(25); // Gain 25 XP per enemy kill
    });

    // 2. Hero Hit Trigger
    this.triggerManager.subscribe(TriggerType.ON_HERO_HIT, (ctx) => {
      if (ctx.hero) {
        const hp = ctx.hero.getComponent(HealthComponent);
        if (hp && hp.isDead()) {
          this.isGameOver = true;
          if (this.onGameOverCallback) {
            this.onGameOverCallback();
          }
        }
      }
    });
  }

  public getHero(): Entity | undefined {
    return this.world.getEntity('hero');
  }

  public gainXp(amount: number): void {
    if (this.isGameOver) return;
    this.xp += amount;
    if (this.xp >= this.xpNeeded) {
      this.xp -= this.xpNeeded;
      this.level++;
      this.xpNeeded = Math.floor(this.xpNeeded * 1.3);
      
      // Pause game and trigger level up card draft
      this.triggerLevelUp();
    }
  }

  private triggerLevelUp(): void {
    this.isPaused = true;
    
    // Choose 3 random unique upgrades from card pool
    const options: CardUpgrade[] = [];
    const poolCopy = [...this.CARD_POOL];
    
    while (options.length < 3 && poolCopy.length > 0) {
      const idx = Math.floor(Math.random() * poolCopy.length);
      options.push(poolCopy.splice(idx, 1)[0]);
    }

    if (this.onLevelUpCallback) {
      this.onLevelUpCallback(options);
    }
  }

  /**
   * Applies selected card and resumes gameplay.
   */
  public selectUpgrade(card: CardUpgrade): void {
    const hero = this.getHero();
    if (!hero) return;

    if (card.effect) {
      const tca = hero.getComponent(TcaComponent);
      if (tca) {
        // Deep copy the effect to avoid sharing references
        tca.addEffect({ ...card.effect, id: card.id + '_' + Math.random().toString(36).substring(2, 5) });
      }
    }

    if (card.statModifier) {
      card.statModifier(hero);
    }

    this.isPaused = false;
  }

  /**
   * Updates game time and ticks logic.
   */
  public tick(dt: number): void {
    if (this.isPaused || this.isGameOver) return;

    const hero = this.getHero();
    if (!hero) return;

    const heroTrans = hero.getComponent(TransformComponent)!;

    // Increment Wave Difficulty over time
    this.waveTimer += dt;
    if (this.waveTimer >= 30) {
      this.wave++;
      this.waveTimer = 0;
      this.spawnInterval = Math.max(0.8, this.spawnInterval - 0.2); // Faster spawn intervals
    }

    // Spawn enemies
    this.spawnTimer += dt;
    if (this.spawnTimer >= this.spawnInterval) {
      this.spawnTimer = 0;
      this.spawnEnemyAhead(heroTrans.y);
    }

    // World system updates
    this.world.update(dt);
  }

  private spawnEnemyAhead(heroY: number): void {
    const enemy = this.world.createEntity();
    enemy.addComponent(new EnemyTag());
    
    // Spawn in a horizontal band above the hero
    const spawnX = (Math.random() - 0.5) * 360; // Spawn within screen horizontal limits
    const spawnY = heroY + 500; // 500 units ahead of the hero (above on screen)
    
    enemy.addComponent(new TransformComponent(spawnX, spawnY));
    
    // Scale enemy stats with current wave difficulty
    const speed = 25 + Math.min(20, this.wave * 2);
    const maxHp = 20 + (this.wave - 1) * 8;
    const damage = 8 + (this.wave - 1) * 3;
    const attackCooldown = Math.max(0.6, 1.5 - (this.wave - 1) * 0.05);

    enemy.addComponent(new MovementComponent(0, 0, speed));
    enemy.addComponent(new HealthComponent(maxHp, maxHp));
    enemy.addComponent(new CombatComponent(40, attackCooldown, 0, damage)); // range 40 (melee)
    enemy.addComponent(new StateComponent());
  }
}

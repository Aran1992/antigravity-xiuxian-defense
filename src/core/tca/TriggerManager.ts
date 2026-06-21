import { World } from '../ecs/World';
import { Entity } from '../ecs/Entity';
import { TcaComponent } from '../components/TcaComponent';
import type { TcaEffect } from '../components/TcaComponent';
import { HealthComponent } from '../components/HealthComponent';
import { TransformComponent } from '../components/TransformComponent';
import { EnemyTag } from '../components/EnemyTag';

export enum TriggerType {
  ON_HERO_HIT = 'ON_HERO_HIT',
  ON_ENEMY_HIT = 'ON_ENEMY_HIT',
  ON_ENEMY_KILLED = 'ON_ENEMY_KILLED',
  ON_ATTACK = 'ON_ATTACK'
}

export interface TriggerContext {
  world: World;
  damage?: number;
  hero?: Entity;
  enemy?: Entity;
  projectile?: Entity;
  sourceEntity?: Entity; // The entity that triggered it (usually Hero)
  isSecondary?: boolean; // True if this damage was caused by another TCA effect (prevents infinite loops)
  x?: number;
  y?: number;
  radius?: number;
  startX?: number;
  startY?: number;
  endX?: number;
  endY?: number;
}

export class TriggerManager {
  private listeners: Map<string, ((context: TriggerContext) => void)[]> = new Map();

  /**
   * Subscribe to game events (useful for rendering bridge, analytics, logging, etc.).
   */
  public subscribe(event: string, callback: (context: TriggerContext) => void): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event)!.push(callback);
  }

  /**
   * Dispatches an event and evaluates TCA effects present on active entities.
   */
  public emit(event: string, context: TriggerContext): void {
    // 1. Trigger registered system callbacks (e.g. Render Bridge)
    const list = this.listeners.get(event);
    if (list) {
      for (const cb of list) {
        cb(context);
      }
    }

    // 2. If it's a secondary damage trigger, do not trigger passive TCA effects to avoid infinite loops
    if (context.isSecondary) {
      return;
    }

    // 3. Scan all entities with TcaComponent and evaluate their passive effects
    const tcaEntities = context.world.getEntitiesWith(TcaComponent);
    for (const entity of tcaEntities) {
      const tca = entity.getComponent(TcaComponent)!;
      for (const effect of tca.effects) {
        if (effect.trigger === event) {
          // Evaluate condition
          if (this.evaluateCondition(effect, context)) {
            // Execute action
            this.executeAction(effect, context);
          }
        }
      }
    }
  }

  private evaluateCondition(effect: TcaEffect, context: TriggerContext): boolean {
    switch (effect.conditionType) {
      case 'CHANCE':
        const prob = effect.conditionParams?.probability ?? 1.0;
        return Math.random() < prob;
      case 'HP_LESS_THAN':
        if (context.hero) {
          const hpComp = context.hero.getComponent(HealthComponent);
          if (hpComp) {
            return (hpComp.hp / hpComp.maxHp) < (effect.conditionParams?.threshold ?? 0.5);
          }
        }
        return false;
      case 'NONE':
      default:
        return true;
    }
  }

  private executeAction(effect: TcaEffect, context: TriggerContext): void {
    const { world, enemy, hero, damage } = context;

    switch (effect.actionType) {
      case 'HEAL_HERO': {
        if (hero) {
          const hpComp = hero.getComponent(HealthComponent);
          if (hpComp) {
            const amount = effect.actionParams?.amount ?? 10;
            hpComp.heal(amount);
            
            // Emit a mock event for UI to display heal numbers
            this.emit('ON_HERO_HEAL', { world, hero, damage: amount });
          }
        }
        break;
      }
      case 'SPLASH_DAMAGE': {
        // Splash damage centered around the hit enemy
        if (enemy && damage) {
          const enemyTrans = enemy.getComponent(TransformComponent);
          if (enemyTrans) {
            const radius = effect.actionParams?.radius ?? 120;
            const factor = effect.actionParams?.factor ?? 0.5;
            const splashDamage = damage * factor;

            const allEnemies = world.getEntitiesWith(EnemyTag, TransformComponent, HealthComponent);
            for (const otherEnemy of allEnemies) {
              if (otherEnemy.id === enemy.id) continue;
              const otherTrans = otherEnemy.getComponent(TransformComponent)!;
              const dx = otherTrans.x - enemyTrans.x;
              const dy = otherTrans.y - enemyTrans.y;
              const dist = Math.sqrt(dx * dx + dy * dy);

              if (dist <= radius) {
                const otherHp = otherEnemy.getComponent(HealthComponent)!;
                otherHp.takeDamage(splashDamage);
                
                // Trigger damage event for visuals (so floats damage numbers spawn)
                this.emit(TriggerType.ON_ENEMY_HIT, {
                  world,
                  enemy: otherEnemy,
                  damage: splashDamage,
                  sourceEntity: hero,
                  isSecondary: true
                });
              }
            }
            
            // Trigger visual splash effect event
            this.emit('ON_SPLASH_EFFECT', {
              world,
              x: enemyTrans.x,
              y: enemyTrans.y,
              radius
            });
          }
        }
        break;
      }
      case 'CHAIN_LIGHTNING': {
        // Chains to nearest enemy
        if (enemy && hero && damage) {
          const enemyTrans = enemy.getComponent(TransformComponent);
          if (enemyTrans) {
            const range = effect.actionParams?.range ?? 200;
            const bounceDamage = damage * (effect.actionParams?.factor ?? 0.7);

            // Find closest active enemy
            const allEnemies = world.getEntitiesWith(EnemyTag, TransformComponent, HealthComponent);
            let nextEnemy: Entity | null = null;
            let closestDist = range;

            for (const otherEnemy of allEnemies) {
              if (otherEnemy.id === enemy.id) continue;
              const otherHp = otherEnemy.getComponent(HealthComponent)!;
              if (otherHp.isDead()) continue;

              const otherTrans = otherEnemy.getComponent(TransformComponent)!;
              const dx = otherTrans.x - enemyTrans.x;
              const dy = otherTrans.y - enemyTrans.y;
              const dist = Math.sqrt(dx * dx + dy * dy);

              if (dist < closestDist) {
                closestDist = dist;
                nextEnemy = otherEnemy;
              }
            }

            if (nextEnemy) {
              const nextHp = nextEnemy.getComponent(HealthComponent)!;
              nextHp.takeDamage(bounceDamage);

              // Notify hit for view effects
              this.emit(TriggerType.ON_ENEMY_HIT, {
                world,
                enemy: nextEnemy,
                damage: bounceDamage,
                sourceEntity: hero,
                isSecondary: true
              });

              // Emit chain event for renderer to draw lightning line
              const nextTrans = nextEnemy.getComponent(TransformComponent)!;
              this.emit('ON_CHAIN_EFFECT', {
                world,
                startX: enemyTrans.x,
                startY: enemyTrans.y,
                endX: nextTrans.x,
                endY: nextTrans.y
              });
            }
          }
        }
        break;
      }
      case 'MULTISHOT_ADD': {
        // Note: Multishot is usually applied when shooting.
        // Handled in CombatSystem by spawning extra offset projectiles if Hero has this card.
        break;
      }
      default:
        console.warn(`Unknown action type: ${effect.actionType}`);
        break;
    }
  }
}

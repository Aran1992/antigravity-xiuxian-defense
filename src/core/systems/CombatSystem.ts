import { System } from '../ecs/System';
import { World } from '../ecs/World';
import { CombatComponent } from '../components/CombatComponent';
import { StateComponent, UnitState } from '../components/StateComponent';
import { TransformComponent } from '../components/TransformComponent';
import { HealthComponent } from '../components/HealthComponent';
import { ProjectileComponent } from '../components/ProjectileComponent';
import { HeroTag } from '../components/HeroTag';
import { EnemyTag } from '../components/EnemyTag';
import { TcaComponent } from '../components/TcaComponent';
import { TriggerManager, TriggerType } from '../tca/TriggerManager';

export class CombatSystem extends System {
  constructor(private triggerManager: TriggerManager) {
    super();
  }

  public update(world: World, dt: number): void {
    const entities = world.getEntitiesWith(CombatComponent, StateComponent, TransformComponent);

    for (const entity of entities) {
      const combat = entity.getComponent(CombatComponent)!;
      const state = entity.getComponent(StateComponent)!;
      const transform = entity.getComponent(TransformComponent)!;

      // Cooldown ticker
      if (combat.cooldownTimer > 0) {
        combat.cooldownTimer -= dt;
      }

      // If dead, skip attacking
      const health = entity.getComponent(HealthComponent);
      if (health && health.isDead()) continue;

      if (combat.cooldownTimer <= 0 && state.state === UnitState.ATTACKING) {
        if (!combat.targetEntityId) continue;

        const target = world.getEntity(combat.targetEntityId);
        if (!target || target.isDestroyed) {
          combat.targetEntityId = null;
          continue;
        }

        const targetHealth = target.getComponent(HealthComponent);
        if (!targetHealth || targetHealth.isDead()) {
          combat.targetEntityId = null;
          continue;
        }

        // Executing Attack
        if (entity.hasComponent(HeroTag)) {
          // HERO RANGED ATTACK (Spawn Projectile)
          const targetTrans = target.getComponent(TransformComponent)!;

          // Determine if Hero has Multi-shot from TCA upgrades
          let multishotCount = 0;
          const tca = entity.getComponent(TcaComponent);
          if (tca) {
            for (const effect of tca.effects) {
              if (effect.actionType === 'MULTISHOT_ADD') {
                multishotCount += effect.actionParams?.amount ?? 1;
              }
            }
          }

          // Main projectile
          this.spawnProjectile(world, transform, targetTrans, combat.damage, target.id, 0);

          // Spawn extra projectiles for multishot
          if (multishotCount > 0) {
            for (let i = 1; i <= multishotCount; i++) {
              // Offset targets visually (left and right) to give spread effect
              const angleOffset = 0.15 * i; // Radians offset
              const dist = Math.sqrt(
                Math.pow(targetTrans.x - transform.x, 2) + Math.pow(targetTrans.y - transform.y, 2)
              );
              const angleBase = Math.atan2(
                targetTrans.y - transform.y,
                targetTrans.x - transform.x
              );

              // Left spread
              const targetXLeft = transform.x + Math.cos(angleBase - angleOffset) * dist;
              const targetYLeft = transform.y + Math.sin(angleBase - angleOffset) * dist;
              this.spawnProjectile(
                world,
                transform,
                { x: targetXLeft, y: targetYLeft },
                combat.damage,
                target.id,
                i * 15
              );

              // Right spread
              const targetXRight = transform.x + Math.cos(angleBase + angleOffset) * dist;
              const targetYRight = transform.y + Math.sin(angleBase + angleOffset) * dist;
              this.spawnProjectile(
                world,
                transform,
                { x: targetXRight, y: targetYRight },
                combat.damage,
                target.id,
                i * 15 + 5
              );
            }
          }

          combat.cooldownTimer = combat.attackCooldown;
          this.triggerManager.emit(TriggerType.ON_ATTACK, {
            world,
            hero: entity,
            projectile: undefined
          });
        } else if (entity.hasComponent(EnemyTag)) {
          // ENEMY MELEE ATTACK (Melee damage Hero)
          targetHealth.takeDamage(combat.damage);
          combat.cooldownTimer = combat.attackCooldown;

          this.triggerManager.emit(TriggerType.ON_HERO_HIT, {
            world,
            damage: combat.damage,
            hero: target,
            enemy: entity
          });
        }
      }
    }
  }

  private spawnProjectile(
    world: World,
    sourceTrans: TransformComponent,
    targetTrans: { x: number; y: number },
    damage: number,
    targetId: string,
    arcHeightOffset: number
  ): void {
    const proj = world.createEntity();
    proj.addComponent(new TransformComponent(sourceTrans.x, sourceTrans.y));
    proj.addComponent(
      new ProjectileComponent(
        targetId,
        sourceTrans.x,
        sourceTrans.y,
        targetTrans.x,
        targetTrans.y,
        0, // progress
        0.7, // duration
        damage,
        70 + arcHeightOffset // maxHeight of arc
      )
    );
  }
}

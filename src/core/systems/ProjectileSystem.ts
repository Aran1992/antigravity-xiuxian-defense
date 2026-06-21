import { System } from '../ecs/System';
import { World } from '../ecs/World';
import { TransformComponent } from '../components/TransformComponent';
import { ProjectileComponent } from '../components/ProjectileComponent';
import { HealthComponent } from '../components/HealthComponent';
import { HeroTag } from '../components/HeroTag';
import { TriggerManager, TriggerType } from '../tca/TriggerManager';

export class ProjectileSystem extends System {
  constructor(private triggerManager: TriggerManager) {
    super();
  }

  public update(world: World, dt: number): void {
    const projectiles = world.getEntitiesWith(ProjectileComponent, TransformComponent);
    
    // Find Hero entity for TriggerContext
    const heroes = world.getEntitiesWith(HeroTag);
    const hero = heroes.length > 0 ? heroes[0] : undefined;

    for (const proj of projectiles) {
      const comp = proj.getComponent(ProjectileComponent)!;
      const trans = proj.getComponent(TransformComponent)!;

      // Tick progress
      comp.progress += dt / comp.duration;
      if (comp.progress > 1.0) {
        comp.progress = 1.0;
      }

      // Homing tracking: If the target is still alive, update target coords
      const target = world.getEntity(comp.targetEntityId);
      if (target && !target.isDestroyed) {
        const targetHp = target.getComponent(HealthComponent);
        if (targetHp && !targetHp.isDead()) {
          const targetTrans = target.getComponent(TransformComponent);
          if (targetTrans) {
            comp.targetX = targetTrans.x;
            comp.targetY = targetTrans.y;
          }
        }
      }

      // Logic movement (linear interpolation along X and Y ground plane)
      trans.x = comp.startX + (comp.targetX - comp.startX) * comp.progress;
      trans.y = comp.startY + (comp.targetY - comp.startY) * comp.progress;

      // Check hit
      if (comp.progress >= 1.0) {
        if (target && !target.isDestroyed) {
          const targetHp = target.getComponent(HealthComponent);
          if (targetHp && !targetHp.isDead()) {
            // Apply damage
            targetHp.takeDamage(comp.damage);

            // Trigger ON_ENEMY_HIT event (which evaluates splash damage, chain lightning, etc.)
            this.triggerManager.emit(TriggerType.ON_ENEMY_HIT, {
              world,
              damage: comp.damage,
              enemy: target,
              projectile: proj,
              sourceEntity: hero
            });

            // Check if killed
            if (targetHp.isDead()) {
              this.triggerManager.emit(TriggerType.ON_ENEMY_KILLED, {
                world,
                enemy: target,
                sourceEntity: hero
              });
            }
          }
        }

        // Projectile hit completes. Destroy entity
        world.destroyEntity(proj.id);
      }
    }
  }
}

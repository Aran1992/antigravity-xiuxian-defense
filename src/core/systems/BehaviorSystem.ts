import { System } from '../ecs/System';
import { World } from '../ecs/World';
import { Entity } from '../ecs/Entity';
import { TransformComponent } from '../components/TransformComponent';
import { MovementComponent } from '../components/MovementComponent';
import { StateComponent, UnitState } from '../components/StateComponent';
import { CombatComponent } from '../components/CombatComponent';
import { HealthComponent } from '../components/HealthComponent';
import { HeroTag } from '../components/HeroTag';
import { EnemyTag } from '../components/EnemyTag';

export class BehaviorSystem extends System {
  public update(world: World, _dt: number): void {
    const heroes = world.getEntitiesWith(
      HeroTag,
      TransformComponent,
      MovementComponent,
      CombatComponent,
      StateComponent
    );
    if (heroes.length === 0) return;

    const hero = heroes[0];
    const heroTransform = hero.getComponent(TransformComponent)!;
    const heroMovement = hero.getComponent(MovementComponent)!;
    const heroCombat = hero.getComponent(CombatComponent)!;
    const heroState = hero.getComponent(StateComponent)!;
    const heroHealth = hero.getComponent(HealthComponent)!;

    if (heroHealth && heroHealth.isDead()) {
      heroState.changeState(UnitState.DEAD);
      heroMovement.vx = 0;
      heroMovement.vy = 0;
      return;
    }

    // 1. HERO BEHAVIOR
    // Hero constantly moves forward (Y increases) unless dead
    heroMovement.vx = 0;
    heroMovement.vy = heroMovement.speed; // Moving in positive Y direction

    // Scan for enemies
    const enemies = world.getEntitiesWith(
      EnemyTag,
      TransformComponent,
      HealthComponent,
      StateComponent
    );

    let targetEnemy: Entity | null = null;
    if (heroCombat.targetEntityId) {
      const existingTarget = world.getEntity(heroCombat.targetEntityId);
      if (existingTarget && !existingTarget.isDestroyed) {
        const targetHealth = existingTarget.getComponent(HealthComponent)!;
        if (!targetHealth.isDead()) {
          targetEnemy = existingTarget;
        }
      }
    }

    // If no target or target is dead, find closest enemy in range
    if (!targetEnemy) {
      let closestDist = Infinity;
      for (const enemy of enemies) {
        const enemyHealth = enemy.getComponent(HealthComponent)!;
        if (enemyHealth.isDead()) continue;

        const enemyTransform = enemy.getComponent(TransformComponent)!;
        const dx = enemyTransform.x - heroTransform.x;
        const dy = enemyTransform.y - heroTransform.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < closestDist) {
          closestDist = dist;
          targetEnemy = enemy;
        }
      }

      if (targetEnemy) {
        heroCombat.targetEntityId = targetEnemy.id;
      } else {
        heroCombat.targetEntityId = null;
      }
    }

    // Determine Hero State based on target range
    if (targetEnemy) {
      const enemyTransform = targetEnemy.getComponent(TransformComponent)!;
      const dx = enemyTransform.x - heroTransform.x;
      const dy = enemyTransform.y - heroTransform.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist <= heroCombat.attackRange) {
        // Face target
        heroTransform.angle = Math.atan2(dy, dx);

        // If not attacking, transition state to ATTACKING (but keep moving forward)
        if (heroState.state !== UnitState.ATTACKING) {
          heroState.changeState(UnitState.ATTACKING);
        }
      } else {
        // Target is out of range, move forward
        heroTransform.angle = Math.PI / 2; // face forward (upwards)
        if (heroState.state !== UnitState.MOVING) {
          heroState.changeState(UnitState.MOVING);
        }
      }
    } else {
      // No targets, face forward
      heroTransform.angle = Math.PI / 2;
      if (heroState.state !== UnitState.MOVING) {
        heroState.changeState(UnitState.MOVING);
      }
    }

    // 2. ENEMY BEHAVIOR
    const meleeRange = 40; // distance at which enemy attacks hero

    for (const enemy of enemies) {
      const enemyHealth = enemy.getComponent(HealthComponent)!;
      const enemyState = enemy.getComponent(StateComponent)!;
      const enemyMovement = enemy.getComponent(MovementComponent)!;
      const enemyTransform = enemy.getComponent(TransformComponent)!;
      const enemyCombat = enemy.getComponent(CombatComponent)!;

      if (enemyHealth.isDead()) {
        enemyState.changeState(UnitState.DEAD);
        enemyMovement.vx = 0;
        enemyMovement.vy = 0;
        continue;
      }

      // Calculate direction to Hero
      const dx = heroTransform.x - enemyTransform.x;
      const dy = heroTransform.y - enemyTransform.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist > meleeRange) {
        // Chase hero
        const nx = dx / dist;
        const ny = dy / dist;
        enemyMovement.vx = nx * enemyMovement.speed;
        enemyMovement.vy = ny * enemyMovement.speed;

        // Face the hero
        enemyTransform.angle = Math.atan2(dy, dx);

        enemyState.changeState(UnitState.MOVING);
        enemyCombat.targetEntityId = hero.id;
      } else {
        // Melee attack range reached
        enemyMovement.vx = 0;
        enemyMovement.vy = 0;
        enemyTransform.angle = Math.atan2(dy, dx);

        enemyState.changeState(UnitState.ATTACKING);
        enemyCombat.targetEntityId = hero.id;
      }
    }
  }
}

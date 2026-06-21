import { System } from '../ecs/System';
import { World } from '../ecs/World';
import { TransformComponent } from '../components/TransformComponent';
import { MovementComponent } from '../components/MovementComponent';

export class MovementSystem extends System {
  public update(world: World, dt: number): void {
    const entities = world.getEntitiesWith(TransformComponent, MovementComponent);
    for (const entity of entities) {
      const transform = entity.getComponent(TransformComponent)!;
      const movement = entity.getComponent(MovementComponent)!;

      transform.x += movement.vx * dt;
      transform.y += movement.vy * dt;
    }
  }
}

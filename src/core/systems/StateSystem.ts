import { System } from '../ecs/System';
import { World } from '../ecs/World';
import { StateComponent } from '../components/StateComponent';

export class StateSystem extends System {
  public update(world: World, dt: number): void {
    const entities = world.getEntitiesWith(StateComponent);
    for (const entity of entities) {
      const state = entity.getComponent(StateComponent)!;
      state.duration += dt;
    }
  }
}

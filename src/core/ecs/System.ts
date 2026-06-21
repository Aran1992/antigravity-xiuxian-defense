import { World } from './World';

export abstract class System {
  /**
   * The update method is called every frame/tick by the World.
   * @param world Reference to the ECS World.
   * @param dt Elapsed time in seconds since the last frame.
   */
  public abstract update(world: World, dt: number): void;
}

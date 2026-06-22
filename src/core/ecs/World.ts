import { Entity } from './Entity';
import type { ComponentConstructor } from './Entity';
import { System } from './System';
import { Component } from './Component';

export class World {
  private entities: Map<string, Entity> = new Map();
  private systems: System[] = [];

  // Bridge event listeners to sync with rendering
  private entityCreatedCallbacks: ((entity: Entity) => void)[] = [];
  private entityDestroyedCallbacks: ((entity: Entity) => void)[] = [];

  /**
   * Spawns a new entity in the world.
   */
  public createEntity(id?: string): Entity {
    const entity = new Entity(id);
    this.entities.set(entity.id, entity);
    this.notifyEntityCreated(entity);
    return entity;
  }

  /**
   * Adds an existing entity to the world.
   */
  public addEntity(entity: Entity): void {
    this.entities.set(entity.id, entity);
    this.notifyEntityCreated(entity);
  }

  /**
   * Finds an entity by its unique ID.
   */
  public getEntity(id: string): Entity | undefined {
    return this.entities.get(id);
  }

  /**
   * Marks an entity for deletion at the end of the current update cycle.
   */
  public destroyEntity(id: string): void {
    const entity = this.entities.get(id);
    if (entity) {
      entity.destroy();
    }
  }

  /**
   * Registers a logic system to run on each update cycle.
   */
  public addSystem(system: System): void {
    this.systems.push(system);
  }

  /**
   * Retrieves all active entities.
   */
  public getEntities(): Entity[] {
    return Array.from(this.entities.values());
  }

  /**
   * Filters and returns entities that have all of the specified component types.
   */
  public getEntitiesWith(...componentClasses: ComponentConstructor<Component>[]): Entity[] {
    const results: Entity[] = [];
    for (const entity of this.entities.values()) {
      if (entity.isDestroyed) continue;
      let matches = true;
      for (const cls of componentClasses) {
        if (!entity.hasComponent(cls)) {
          matches = false;
          break;
        }
      }
      if (matches) {
        results.push(entity);
      }
    }
    return results;
  }

  /**
   * Executes one step of the simulation. Runs all registered systems, then purges destroyed entities.
   * @param dt delta time in seconds.
   */
  public update(dt: number): void {
    // 1. Tick all systems
    for (const system of this.systems) {
      system.update(this, dt);
    }

    // 2. Clean up destroyed entities
    for (const [id, entity] of this.entities.entries()) {
      if (entity.isDestroyed) {
        this.entities.delete(id);
        this.notifyEntityDestroyed(entity);
      }
    }
  }

  /**
   * Subscribes to entity creation. Used by the renderer to initialize visual objects.
   */
  public onEntityCreated(callback: (entity: Entity) => void): void {
    this.entityCreatedCallbacks.push(callback);
  }

  /**
   * Subscribes to entity destruction. Used by the renderer to clean up visual objects.
   */
  public onEntityDestroyed(callback: (entity: Entity) => void): void {
    this.entityDestroyedCallbacks.push(callback);
  }

  private notifyEntityCreated(entity: Entity): void {
    for (const cb of this.entityCreatedCallbacks) {
      cb(entity);
    }
  }

  private notifyEntityDestroyed(entity: Entity): void {
    for (const cb of this.entityDestroyedCallbacks) {
      cb(entity);
    }
  }

  /**
   * Destroys all entities and resets the world state.
   */
  public clear(): void {
    for (const entity of this.entities.values()) {
      entity.destroy();
    }
    this.update(0);
    this.systems = [];
    this.entityCreatedCallbacks = [];
    this.entityDestroyedCallbacks = [];
  }
}

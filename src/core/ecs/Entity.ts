import { Component } from './Component';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ComponentConstructor<T extends Component> = new (...args: any[]) => T;

export class Entity {
  public readonly id: string;
  private components: Map<string, Component> = new Map();
  public isDestroyed: boolean = false;

  constructor(id?: string) {
    this.id = id || Math.random().toString(36).substring(2, 9);
  }

  /**
   * Adds a component to this entity. Overwrites if a component of the same type already exists.
   */
  public addComponent<T extends Component>(component: T): T {
    const key = component.constructor.name;
    this.components.set(key, component);
    return component;
  }

  /**
   * Retrieves a component from this entity by its class constructor.
   */
  public getComponent<T extends Component>(componentClass: ComponentConstructor<T>): T | undefined {
    const key = componentClass.name;
    return this.components.get(key) as T;
  }

  /**
   * Checks if this entity has a component of the given type.
   */
  public hasComponent<T extends Component>(componentClass: ComponentConstructor<T>): boolean {
    return this.components.has(componentClass.name);
  }

  /**
   * Removes a component from this entity by its class constructor.
   */
  public removeComponent<T extends Component>(componentClass: ComponentConstructor<T>): void {
    this.components.delete(componentClass.name);
  }

  /**
   * Gets all components attached to this entity.
   */
  public getComponents(): Component[] {
    return Array.from(this.components.values());
  }

  /**
   * Marks this entity for destruction.
   */
  public destroy(): void {
    this.isDestroyed = true;
  }
}

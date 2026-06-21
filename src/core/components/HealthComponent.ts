import { Component } from '../ecs/Component';

export class HealthComponent extends Component {
  constructor(
    public hp: number = 100,
    public maxHp: number = 100
  ) {
    super();
  }

  public takeDamage(amount: number): void {
    this.hp = Math.max(0, this.hp - amount);
  }

  public heal(amount: number): void {
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  public isDead(): boolean {
    return this.hp <= 0;
  }
}

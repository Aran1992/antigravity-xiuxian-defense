import { Component } from '../ecs/Component';

export interface TcaEffect {
  id: string;
  name: string;
  trigger: string; // e.g. "ON_ENEMY_HIT", "ON_ENEMY_KILLED", "ON_HERO_HIT"
  conditionType: string; // e.g. "CHANCE", "NONE"
  conditionParams?: Record<string, number>; // e.g. { probability: 0.3 }
  actionType: string; // e.g. "SPLASH_DAMAGE", "HEAL_HERO", "CHAIN_LIGHTNING", "SPEED_BUFF"
  actionParams?: Record<string, number>; // e.g. { radius: 100, damagePercent: 0.5 }
}

export class TcaComponent extends Component {
  public effects: TcaEffect[] = [];

  constructor() {
    super();
  }

  public addEffect(effect: TcaEffect): void {
    this.effects.push(effect);
  }

  public removeEffect(id: string): void {
    this.effects = this.effects.filter((e) => e.id !== id);
  }
}

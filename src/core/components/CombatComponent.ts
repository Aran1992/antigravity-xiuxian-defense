import { Component } from '../ecs/Component';

export class CombatComponent extends Component {
  constructor(
    public attackRange: number = 200,
    public attackCooldown: number = 1.0, // in seconds
    public cooldownTimer: number = 0,
    public damage: number = 10,
    public targetEntityId: string | null = null
  ) {
    super();
  }
}

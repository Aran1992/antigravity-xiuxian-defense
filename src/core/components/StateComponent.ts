import { Component } from '../ecs/Component';

export enum UnitState {
  IDLE = 'IDLE',
  MOVING = 'MOVING',
  ATTACKING = 'ATTACKING',
  DEAD = 'DEAD'
}

export class StateComponent extends Component {
  constructor(
    public state: UnitState = UnitState.IDLE,
    public duration: number = 0
  ) {
    super();
  }

  public changeState(newState: UnitState): void {
    if (this.state !== newState) {
      this.state = newState;
      this.duration = 0;
    }
  }
}

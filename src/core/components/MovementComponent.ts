import { Component } from '../ecs/Component';

export class MovementComponent extends Component {
  constructor(
    public vx: number = 0,
    public vy: number = 0,
    public speed: number = 0
  ) {
    super();
  }
}

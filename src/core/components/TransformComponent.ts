import { Component } from '../ecs/Component';

export class TransformComponent extends Component {
  constructor(
    public x: number = 0,
    public y: number = 0,
    public angle: number = 0
  ) {
    super();
  }
}

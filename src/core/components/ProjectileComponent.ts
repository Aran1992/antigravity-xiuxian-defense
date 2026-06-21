import { Component } from '../ecs/Component';

export class ProjectileComponent extends Component {
  constructor(
    public targetEntityId: string,
    public startX: number,
    public startY: number,
    public targetX: number,
    public targetY: number,
    public progress: number = 0, // 0.0 to 1.0
    public duration: number = 0.6, // total travel time in seconds
    public damage: number = 10,
    public maxHeight: number = 60 // maximum vertical offset for arc visual rendering
  ) {
    super();
  }
}

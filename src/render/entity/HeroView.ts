import { Container, Graphics } from 'pixi.js';
import { Camera } from '../Camera';
import { VisualEntity } from './VisualEntity';
import { TransformComponent } from '../../core/components/TransformComponent';
import { Entity } from '../../core/ecs/Entity';

export class HeroView implements VisualEntity {
  public readonly container: Container;

  constructor(
    parentContainer: Container,
    private entity: Entity
  ) {
    this.container = new Container();
    parentContainer.addChild(this.container);
    this.buildGraphics();
  }

  private buildGraphics(): void {
    // 1. Light blue aura circle
    const aura = new Graphics();
    aura.circle(0, 0, 24).fill({ color: 0x0ea5e9, alpha: 0.25 });
    this.container.addChild(aura);

    // 2. Rotating Rune Ring (Sword magic circle)
    const runeRing = new Graphics();
    runeRing.circle(0, 0, 20).stroke({ color: 0x0ea5e9, width: 1.5, alpha: 0.6 });
    // Draw 4 tick marks around it
    for (let r = 0; r < 4; r++) {
      const ang = (r * Math.PI) / 2;
      runeRing
        .moveTo(Math.cos(ang) * 16, Math.sin(ang) * 16)
        .lineTo(Math.cos(ang) * 22, Math.sin(ang) * 22)
        .stroke({ color: 0x38bdf8, width: 2 });
    }
    runeRing.name = 'runeRing';
    this.container.addChild(runeRing);

    // 3. Main core
    const core = new Graphics();
    core.circle(0, 0, 12).fill({ color: 0xffffff }).stroke({ color: 0x0284c7, width: 3 });
    this.container.addChild(core);

    // 4. Pointer direction pointer (劍氣)
    const pointer = new Graphics();
    pointer.moveTo(0, 0).lineTo(15, 0).stroke({ color: 0xffffff, width: 3 });
    pointer.moveTo(15, 0).lineTo(10, -5).lineTo(10, 5).lineTo(15, 0).fill({ color: 0xffffff });
    pointer.name = 'pointer';
    this.container.addChild(pointer);
  }

  public update(dt: number, camera: Camera, shakeOffset: { x: number; y: number }): void {
    const transform = this.entity.getComponent(TransformComponent);
    if (!transform) return;

    // Map world coords to screen, adding screen shake
    const screenPos = camera.toScreen(transform.x, transform.y);
    this.container.x = screenPos.x + shakeOffset.x;
    this.container.y = screenPos.y + shakeOffset.y;

    // Rotate Hero's rune ring
    const runeRing = this.container.getChildByName('runeRing');
    if (runeRing) {
      runeRing.rotation += dt * 1.5;
    }

    // Align hero's weapon sword pointer rotation
    const pointer = this.container.getChildByName('pointer');
    if (pointer) {
      // Smooth rotation transition towards logic look angle
      let diff = transform.angle - pointer.rotation;
      // Normalise angles
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      pointer.rotation += diff * dt * 10;
    }
  }

  public destroy(): void {
    this.container.destroy({ children: true });
  }
}

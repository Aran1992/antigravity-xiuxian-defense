import { Container, Graphics } from 'pixi.js';
import { Camera } from '../Camera';
import { VisualEntity } from './VisualEntity';
import { TransformComponent } from '../../core/components/TransformComponent';
import { HealthComponent } from '../../core/components/HealthComponent';
import { Entity } from '../../core/ecs/Entity';

export class EnemyView implements VisualEntity {
  public readonly container: Container;
  private tintResetTimer: number = 0;

  constructor(
    parentContainer: Container,
    private entity: Entity
  ) {
    this.container = new Container();
    parentContainer.addChild(this.container);
    this.buildGraphics();
  }

  private buildGraphics(): void {
    // 1. Melee weapon reach indicator circle (very faint)
    const reach = new Graphics();
    reach.circle(0, 0, 20).fill({ color: 0xef4444, alpha: 0.15 });
    reach.name = 'reach';
    this.container.addChild(reach);

    // 2. Spiky monster shell
    const body = new Graphics();
    body
      .circle(0, 0, 14)
      .fill({ color: 0x1e1b4b }) // Deep dark purple
      .stroke({ color: 0xef4444, width: 2 }); // red outline

    // Draw eyes
    body.circle(-5, -4, 2.5).fill({ color: 0xff2222 });
    body.circle(-5, 4, 2.5).fill({ color: 0xff2222 });

    // Spikes
    body.moveTo(14, 0).lineTo(18, -3).lineTo(14, -6).fill({ color: 0xef4444 });
    body.moveTo(14, 0).lineTo(18, 3).lineTo(14, 6).fill({ color: 0xef4444 });

    body.name = 'body';
    this.container.addChild(body);

    // 3. Floating HP Bar background
    const hpBg = new Graphics();
    hpBg.rect(-16, -26, 32, 4).fill({ color: 0x334155 });
    hpBg.name = 'hpBg';
    this.container.addChild(hpBg);

    // 4. Floating HP Bar value
    const hpFill = new Graphics();
    hpFill.rect(-16, -26, 32, 4).fill({ color: 0xef4444 });
    hpFill.name = 'hpFill';
    this.container.addChild(hpFill);
  }

  public flashRed(): void {
    this.container.children.forEach((child) => {
      if (child instanceof Graphics) {
        child.tint = 0xff3b3b;
      }
    });
    this.tintResetTimer = 0.08;
  }

  public update(dt: number, camera: Camera, shakeOffset: { x: number; y: number }): void {
    const transform = this.entity.getComponent(TransformComponent);
    if (!transform) return;

    // Map world coords to screen, adding screen shake
    const screenPos = camera.toScreen(transform.x, transform.y);
    this.container.x = screenPos.x + shakeOffset.x;
    this.container.y = screenPos.y + shakeOffset.y;

    // Align enemy sprite direction
    const body = this.container.getChildByName('body');
    if (body) {
      // Adjust sprite angle to match logic movement angle
      let diff = transform.angle - body.rotation;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      body.rotation += diff * dt * 10;
    }

    // Update health bar percentage
    const health = this.entity.getComponent(HealthComponent);
    const hpFill = this.container.getChildByName('hpFill') as Graphics;
    const hpBg = this.container.getChildByName('hpBg') as Graphics;

    if (health && hpFill && hpBg) {
      // Hide HP bar if full health
      if (health.hp >= health.maxHp) {
        hpFill.visible = false;
        hpBg.visible = false;
      } else {
        hpFill.visible = true;
        hpBg.visible = true;
        const hpRatio = health.hp / health.maxHp;
        hpFill
          .clear()
          .rect(-16, -26, 32 * hpRatio, 4)
          .fill({ color: 0xef4444 });
      }
    }

    // Recovery flash tinting
    if (this.tintResetTimer > 0) {
      this.tintResetTimer -= dt;
      if (this.tintResetTimer <= 0) {
        this.container.children.forEach((c) => {
          if (c instanceof Graphics) {
            c.tint = 0xffffff;
          }
        });
      }
    }
  }

  public destroy(): void {
    this.container.destroy({ children: true });
  }
}

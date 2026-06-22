import { Container, Graphics } from 'pixi.js';
import { Camera } from '../Camera';
import { VisualEntity } from './VisualEntity';
import { EffectManager } from '../EffectManager';
import { TransformComponent } from '../../core/components/TransformComponent';
import { ProjectileComponent } from '../../core/components/ProjectileComponent';
import { Entity } from '../../core/ecs/Entity';

export class ProjectileView implements VisualEntity {
  public readonly container: Container;

  constructor(
    parentContainer: Container,
    private entity: Entity,
    private effectManager: EffectManager
  ) {
    this.container = new Container();
    parentContainer.addChild(this.container);
    this.buildGraphics();
  }

  private buildGraphics(): void {
    // 1. Projectile Shadow (drawn on ground plane)
    const shadow = new Graphics();
    shadow.ellipse(0, 0, 8, 3).fill({ color: 0x000000, alpha: 0.35 });
    shadow.name = 'shadow';
    this.container.addChild(shadow);

    // 2. Actual Bullet core (offsets vertically on Y to represent trajectory)
    const bulletCore = new Container();
    bulletCore.name = 'bulletCore';

    const fireG = new Graphics();
    // Glowing bullet bead
    fireG.circle(0, 0, 6).fill({ color: 0x00ffff }).stroke({ color: 0xffffff, width: 1.5 });
    // Inner star aura
    fireG.circle(0, 0, 2.5).fill({ color: 0xffffff });

    bulletCore.addChild(fireG);
    this.container.addChild(bulletCore);
  }

  public update(_dt: number, camera: Camera, shakeOffset: { x: number; y: number }): void {
    const transform = this.entity.getComponent(TransformComponent);
    const proj = this.entity.getComponent(ProjectileComponent);
    if (!transform || !proj) return;

    // Map world coords to screen, adding screen shake
    const screenPos = camera.toScreen(transform.x, transform.y);
    this.container.x = screenPos.x + shakeOffset.x;
    this.container.y = screenPos.y + shakeOffset.y;

    // Visual Parabolic height offset: h = 4 * H_max * t * (1 - t)
    const h = 4 * proj.maxHeight * proj.progress * (1 - proj.progress);

    const bulletCore = this.container.getChildByName('bulletCore') as Container;
    if (bulletCore) {
      bulletCore.y = -h; // Offset upward on screen Y

      // Generate particle trails
      this.effectManager.spawnTrailParticle(this.container.x, this.container.y - h);
    }

    // Scale shadow size relative to projectile height
    const shadow = this.container.getChildByName('shadow') as Graphics;
    if (shadow) {
      const shadowScale = Math.max(0.2, 1.0 - (h / proj.maxHeight) * 0.5);
      shadow.scale.set(shadowScale);
      shadow.alpha = Math.max(0.1, 0.35 - (h / proj.maxHeight) * 0.25);
    }
  }

  public destroy(): void {
    this.container.destroy({ children: true });
  }
}

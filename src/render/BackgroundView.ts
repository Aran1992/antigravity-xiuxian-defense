import { Container, Graphics } from 'pixi.js';
import { Camera } from './Camera';

interface Star {
  graphics: Graphics;
  worldY: number;
  speedFactor: number;
  initialX: number;
}

export class BackgroundView {
  private bgStars: Star[] = [];

  constructor(private bgContainer: Container) {
    this.createBackgroundStars();
  }

  /**
   * Spawns stars of random sizes and layers to build visual depth when scrolling.
   */
  private createBackgroundStars(): void {
    const numStars = 60;
    for (let i = 0; i < numStars; i++) {
      const starG = new Graphics();
      const radius = Math.random() * 2 + 0.5;
      
      // Choose star colors (light cyan, soft yellow, purple, white)
      const colors = [0xffffff, 0xa5f3fc, 0xfef08a, 0xc084fc];
      const color = colors[Math.floor(Math.random() * colors.length)];
      
      starG.circle(0, 0, radius).fill({ color, alpha: Math.random() * 0.7 + 0.3 });
      
      const initialX = (Math.random() - 0.5) * 600; // wide span
      const worldY = Math.random() * 1200 - 400;     // distributed Y
      const speedFactor = Math.random() * 0.4 + 0.2; // parallax speed
      
      this.bgContainer.addChild(starG);
      this.bgStars.push({ graphics: starG, worldY, speedFactor, initialX });
    }
  }

  /**
   * Updates parallax stars relative to camera.
   */
  public update(_dt: number, camera: Camera): void {
    for (const star of this.bgStars) {
      // Background scroll coordinate
      const worldY = star.worldY;
      const screenPos = camera.toScreen(star.initialX, worldY * star.speedFactor);
      
      star.graphics.x = screenPos.x;
      star.graphics.y = screenPos.y;

      // Wrap-around logic: if stars scroll out of bottom screen, wrap to top
      const screenBottom = camera.viewHeight;
      if (star.graphics.y > screenBottom + 50) {
        // Teleport star further ahead in world coordinate
        star.worldY = (camera.targetY / star.speedFactor) + (camera.viewHeight + 100);
      }
    }
  }

  /**
   * Clean up background stars graphics
   */
  public destroy(): void {
    for (const star of this.bgStars) {
      star.graphics.destroy();
    }
    this.bgStars = [];
  }
}

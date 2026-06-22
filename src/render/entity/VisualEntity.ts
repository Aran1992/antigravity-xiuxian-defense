import { Container } from 'pixi.js';
import { Camera } from '../Camera';

export interface VisualEntity {
  readonly container: Container;
  update(dt: number, camera: Camera, shakeOffset: { x: number; y: number }): void;
  destroy(): void;
}

export class Camera {
  constructor(
    public viewWidth: number = 450,
    public viewHeight: number = 800,
    public targetX: number = 0,
    public targetY: number = 0
  ) {}

  /**
   * 更新相机追踪的目标位置
   */
  public setTarget(x: number, y: number): void {
    this.targetX = x;
    this.targetY = y;
  }

  /**
   * 视口大小发生变化时调整相机尺寸
   */
  public resize(width: number, height: number): void {
    this.viewWidth = width;
    this.viewHeight = height;
  }

  /**
   * 将逻辑世界坐标 (worldX, worldY) 转换为 PixiJS 视口屏幕坐标。
   * - 逻辑世界坐标系中，+Y 指向前方（屏幕上方）。
   * - 屏幕坐标系中，+Y 指向下方，主角锁定在屏幕高度的 4/5 处（底部 1/5）。
   */
  public toScreen(worldX: number, worldY: number): { x: number, y: number } {
    const screenX = (worldX - this.targetX) + this.viewWidth / 2;
    const screenY = this.viewHeight * 0.8 - (worldY - this.targetY);
    return { x: screenX, y: screenY };
  }

  /**
   * 将屏幕坐标转换回逻辑世界坐标（如用于处理鼠标点击或触屏交互）
   */
  public toWorld(screenX: number, screenY: number): { x: number, y: number } {
    const worldX = (screenX - this.viewWidth / 2) + this.targetX;
    const worldY = (this.viewHeight * 0.8 - screenY) + this.targetY;
    return { x: worldX, y: worldY };
  }
}

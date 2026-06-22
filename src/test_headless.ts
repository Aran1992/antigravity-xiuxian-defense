import { GameEngine } from './core/GameEngine';
import { TransformComponent } from './core/components/TransformComponent';
import { HealthComponent } from './core/components/HealthComponent';
import { CombatComponent } from './core/components/CombatComponent';
import { ProjectileComponent } from './core/components/ProjectileComponent';
import { EnemyTag } from './core/components/EnemyTag';
import { StateComponent } from './core/components/StateComponent';
import { TriggerType } from './core/tca/TriggerManager';
import type { TriggerContext } from './core/tca/TriggerManager';

import { MovementComponent } from './core/components/MovementComponent';

console.log('==================================================');
console.log('开始无渲染（Headless）测试：Roguelike 塔防战斗逻辑');
console.log('==================================================\n');

// 1. 初始化引擎并启动
const engine = new GameEngine();
engine.start();

const hero = engine.getHero();
if (!hero) {
  throw new Error('错误：未成功创建主角！');
}

const heroTrans = hero.getComponent(TransformComponent)!;
const heroHealth = hero.getComponent(HealthComponent)!;

console.log(
  `[初始状态] 主角已生成：HP: ${heroHealth.hp}/${heroHealth.maxHp}, 位置: (${heroTrans.x}, ${heroTrans.y})`
);

// 2. 赋予主角两个 Roguelike 卡牌升级（用于验证 TCA 是否生效）
// - 溅射伤害 (Splashing Flame)
// - 击杀吸血 (Soul Devour)
console.log('\n[选择升级] 为主角装备卡牌：');
const cardSplash = engine.CARD_POOL.find((c) => c.id === 'splash_fire')!;
const cardHeal = engine.CARD_POOL.find((c) => c.id === 'healing_strike')!;

console.log(`- 装备卡牌: [${cardSplash.name}] -> ${cardSplash.description}`);
console.log(`- 装备卡牌: [${cardHeal.name}] -> ${cardHeal.description}`);

engine.selectUpgrade(cardSplash);
engine.selectUpgrade(cardHeal);

// 3. 监听核心事件，打印日志，确认行为
engine.triggerManager.subscribe(TriggerType.ON_ATTACK, () => {
  console.log(`   └─> [触发 ON_ATTACK] 主角射击！`);
});

engine.triggerManager.subscribe(TriggerType.ON_ENEMY_HIT, (ctx: TriggerContext) => {
  const damage = ctx.damage;
  const enemyId = ctx.enemy?.id;
  const hp = ctx.enemy?.getComponent(HealthComponent)?.hp;
  console.log(`   └─> [触发 ON_ENEMY_HIT] 敌人(${enemyId}) 受到伤害 ${damage}，当前剩余 HP: ${hp}`);
});

engine.triggerManager.subscribe('ON_SPLASH_EFFECT', (ctx: TriggerContext) => {
  console.log(
    `   └─> [TCA 触发 SPLASH_DAMAGE] 造成溅射，中心点: (${ctx.x}, ${ctx.y}), 溅射半径: ${ctx.radius}`
  );
});

engine.triggerManager.subscribe(TriggerType.ON_ENEMY_KILLED, (ctx: TriggerContext) => {
  console.log(`   └─> [触发 ON_ENEMY_KILLED] 敌人(${ctx.enemy?.id}) 被消灭了！`);
});

engine.triggerManager.subscribe('ON_HERO_HEAL', (ctx: TriggerContext) => {
  console.log(`   └─> [TCA 触发 HEAL_HERO] 主角恢复生命值！恢复量: ${ctx.damage}`);
});

// 4. 手动生成两个敌人进行测试
// 敌人A：放在主角前方 150 像素（直接在射程内）
// 敌人B：放在敌人A旁边（测试溅射）
const enemyA = engine.world.createEntity('enemy_A');
enemyA.addComponent(new EnemyTag());
enemyA.addComponent(new TransformComponent(10, 150)); // 在射程内
enemyA.addComponent(new HealthComponent(20, 20));
enemyA.addComponent(new CombatComponent(40, 1.5, 0, 10));
enemyA.addComponent(new StateComponent());
enemyA.addComponent(new MovementComponent(0, 0, 30));

const enemyB = engine.world.createEntity('enemy_B');
enemyB.addComponent(new EnemyTag());
enemyB.addComponent(new TransformComponent(30, 160)); // 在敌人A附近，用于被溅射
enemyB.addComponent(new HealthComponent(30, 30));
enemyB.addComponent(new CombatComponent(40, 1.5, 0, 10));
enemyB.addComponent(new StateComponent());
enemyB.addComponent(new MovementComponent(0, 0, 30));

console.log(`\n[生成敌人]：`);
console.log(`- 敌人A (ID: ${enemyA.id}) 位置: (10, 150), HP: 20`);
console.log(`- 敌人B (ID: ${enemyB.id}) 位置: (30, 160), HP: 30`);

// 5. 模拟时间步进
console.log('\n[模拟启动] 以每步 0.1s 运行战斗...');
let totalSimTime = 0;
const step = 0.1;

for (let i = 0; i < 30; i++) {
  totalSimTime += step;

  // 我们手动调用 tick，但不触发引擎自带的 spawn 机制（只测试我们手动加入的这两个目标）
  // 为了不触发 spawn 机制，我们在测试中仅执行 world.update
  engine.world.update(step);

  // 打印活跃的实体以检查子弹和状态
  const projectiles = engine.world.getEntitiesWith(ProjectileComponent);

  console.log(
    `时间: ${totalSimTime.toFixed(1)}s | 主角 Y: ${heroTrans.y.toFixed(1)} | 活跃子弹数: ${projectiles.length}`
  );

  for (const p of projectiles) {
    const projComp = p.getComponent(ProjectileComponent)!;
    const projTrans = p.getComponent(TransformComponent)!;
    console.log(
      `   * 子弹位置: (${projTrans.x.toFixed(1)}, ${projTrans.y.toFixed(1)}), 进度: ${(projComp.progress * 100).toFixed(0)}%, 目标: ${projComp.targetEntityId}`
    );
  }

  // 如果敌人都死了，提前结束
  const activeEnemies = engine.world.getEntitiesWith(EnemyTag);
  if (activeEnemies.length === 0) {
    console.log('\n[结果] 所有敌人均已被消灭！');
    break;
  }
}

console.log('\n==================================================');
console.log(
  `[测试结束] 最终主角等级: ${engine.level}, 经验值: ${engine.xp}/${engine.xpNeeded}, 主角HP: ${heroHealth.hp}/${heroHealth.maxHp}`
);
console.log('==================================================');

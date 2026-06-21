import './index.css';
import { GameEngine, CardUpgrade } from './core/GameEngine';
import { GameView } from './render/GameView';
import { HealthComponent } from './core/components/HealthComponent';

// 1. Instantiate Core Engine & Pixi Rendering Bridge
const engine = new GameEngine();
const view = new GameView(engine);

// 2. DOM elements cache
const elStartMenu = document.getElementById('start-menu') as HTMLElement;
const elUpgradeOverlay = document.getElementById('upgrade-overlay') as HTMLElement;
const elGameoverOverlay = document.getElementById('gameover-overlay') as HTMLElement;
const elHudOverlay = document.getElementById('hud-overlay') as HTMLElement;

const elBtnStart = document.getElementById('btn-start') as HTMLButtonElement;
const elBtnRestart = document.getElementById('btn-restart') as HTMLButtonElement;
const elCardsContainer = document.getElementById('cards-container') as HTMLElement;

// HUD values
const elXpBarFill = document.getElementById('xp-bar-fill') as HTMLElement;
const elLevelDisplay = document.getElementById('level-display') as HTMLElement;
const elHpValue = document.getElementById('hp-value') as HTMLElement;
const elWaveValue = document.getElementById('wave-value') as HTMLElement;
const elKillValue = document.getElementById('kill-value') as HTMLElement;

// Gameover values
const elEndLevel = document.getElementById('end-level') as HTMLElement;
const elEndKills = document.getElementById('end-kills') as HTMLElement;
const elEndScore = document.getElementById('end-score') as HTMLElement;

// 3. Mount Pixi Game View
const gameContainer = document.getElementById('game-container') as HTMLElement;

async function bootstrap() {
  // Init Pixi Window
  await view.init(gameContainer);

  // Sync HUD state every frame/tick
  engine.world.addSystem({
    update: () => {
      // Avoid querying if game state hasn't started or is over
      if (engine.isGameOver) return;

      const hero = engine.getHero();
      if (!hero) return;

      const health = hero.getComponent(HealthComponent)!;
      
      // Update气血 (HP) HUD
      elHpValue.textContent = `${Math.floor(health.hp)}/${health.maxHp}`;
      
      // Update感悟进度 (XP) Bar
      const xpRatio = Math.min(100, (engine.xp / engine.xpNeeded) * 100);
      elXpBarFill.style.width = `${xpRatio}%`;
      
      // Update境界 (Level) Display
      elLevelDisplay.textContent = `第 ${engine.level} 重境界`;

      // Update其他面板数据
      elWaveValue.textContent = `${engine.wave}`;
      elKillValue.textContent = `${engine.kills}`;
    }
  });

  // Setup UI event listeners
  setupUserInterface();
}

function setupUserInterface() {
  // A. Start Game
  elBtnStart.addEventListener('click', () => {
    elStartMenu.classList.remove('active');
    elStartMenu.classList.add('hidden');
    elHudOverlay.classList.remove('hidden');
    
    engine.start();
  });

  // B. Restart Game (Reincarnation)
  elBtnRestart.addEventListener('click', () => {
    elGameoverOverlay.classList.remove('active');
    elGameoverOverlay.classList.add('hidden');
    elHudOverlay.classList.remove('hidden');
    
    engine.start();
  });

  // C. Level Up Upgrade Callback (Pauses game, shows cards)
  engine.onLevelUpCallback = (options: CardUpgrade[]) => {
    // Show overlay
    elUpgradeOverlay.classList.remove('hidden');
    elUpgradeOverlay.classList.add('active');

    // Clear previous cards
    elCardsContainer.innerHTML = '';

    // Generate Card DOM
    options.forEach((card) => {
      const cardEl = document.createElement('div');
      cardEl.className = 'upgrade-card';
      
      // Select card tag label based on index / category
      let tagText = '功法';
      if (card.id.includes('fire') || card.id.includes('lightning')) {
        tagText = '法术秘籍';
      } else if (card.id.includes('boost') || card.id.includes('speed')) {
        tagText = '被动心法';
      } else if (card.id.includes('strike')) {
        tagText = '神通奥义';
      }

      cardEl.innerHTML = `
        <div class="card-name">
          <span>${card.name}</span>
          <span class="card-tag">${tagText}</span>
        </div>
        <div class="card-desc">${card.description}</div>
      `;

      cardEl.addEventListener('click', () => {
        // Apply select upgrade card
        engine.selectUpgrade(card);
        
        // Hide upgrade menu
        elUpgradeOverlay.classList.remove('active');
        elUpgradeOverlay.classList.add('hidden');
      });

      elCardsContainer.appendChild(cardEl);
    });
  };

  // D. Game Over Callback (Shows scores)
  engine.onGameOverCallback = () => {
    // Hide HUD
    elHudOverlay.classList.add('hidden');

    // Set end stats
    elEndLevel.textContent = `第 ${engine.level} 重境界`;
    elEndKills.textContent = `${engine.kills} 天魔`;
    elEndScore.textContent = `${engine.score} 气运`;

    // Show Game Over Overlay
    elGameoverOverlay.classList.remove('hidden');
    elGameoverOverlay.classList.add('active');
  };
}

// Fire up!
bootstrap().catch((err) => {
  console.error('Failed to bootstrap Xiuxian Defense game:', err);
});

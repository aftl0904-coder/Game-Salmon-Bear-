import './style.css'
import Phaser from 'phaser'
import { BootScene } from './game/BootScene'
import { LogoScene } from './game/LogoScene'
import { StudioScene } from './game/StudioScene'
import { DifficultyScene } from './game/DifficultyScene'
import { MenuScene } from './game/MenuScene'
import { GameScene } from './game/GameScene'
import { UIScene } from './game/UIScene'
import { PauseScene } from './game/PauseScene'
import { CreditsScene } from './game/CreditsScene'
import { EndingC2Scene } from './game/EndingC2Scene'
import { MapScene } from './game/WorldMapScene'
import { BikeScene } from './game/BikeScene'
import { ClawScene } from './game/ClawScene'
import { TransitScene } from './game/TransitScene'
import { GachaScene } from './game/GachaScene'
import { PracticeScene } from './game/PracticeScene'
import { TitleSplashScene } from './game/titleSplash'
import { installGamepadBridge } from './game/gamepadBridge'
import { installFullscreen } from './game/phone'
import { terrainSolids, terrainPits, supportTopAt } from './game/engine/terrain'
import { CANVAS_W, CANVAS_H, phaserConfig } from './game/display'
import { installHd } from './game/hd'
import { installFit } from './game/fitCanvas'
import { jumpGravity } from './game/config/playerData'
import { TouchInput } from './game/touchInput'

const root = document.querySelector<HTMLDivElement>('#game-root')!

/**
 * Portrait lock — do not crush 16:9 into a skinny vertical strip.
 */
function updateOrientationUi() {
  const portrait = window.innerHeight > window.innerWidth
  document.body.classList.toggle('portrait', portrait)
  const hint = document.getElementById('rotate-hint')
  if (hint) hint.setAttribute('aria-hidden', portrait ? 'false' : 'true')
}

updateOrientationUi()
window.addEventListener('resize', updateOrientationUi)
window.addEventListener('orientationchange', () => setTimeout(updateOrientationUi, 200))
window.visualViewport?.addEventListener('resize', updateOrientationUi)

let game: Phaser.Game

function bootGame() {
  installHd()
  game = new Phaser.Game({
    ...phaserConfig,
    parent: root,
    physics: { default: 'arcade', arcade: { gravity: { x: 0, y: jumpGravity() }, debug: false } },
    input: { gamepad: true, activePointers: 3 },
    scene: [BootScene, StudioScene, LogoScene, DifficultyScene, MenuScene, PracticeScene, GameScene, UIScene, PauseScene, CreditsScene, EndingC2Scene, MapScene, BikeScene, ClawScene, TransitScene, GachaScene, TitleSplashScene],
    scale: {
      mode: Phaser.Scale.NONE,
      width: CANVAS_W,
      height: CANVAS_H,
      parent: root,
    },
    render: {
      pixelArt: true,
      roundPixels: true,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    },
  })
  ;(window as unknown as { __SAKE_GAME__: Phaser.Game }).__SAKE_GAME__ = game
  installGamepadBridge(game)
  installFullscreen()
  // Test hook (bots): clear sticky virtual-pad after CDP taps.
  ;(window as unknown as { __SAKE_TOUCH__: typeof TouchInput }).__SAKE_TOUCH__ = TouchInput
  // Test hook (bots): read the live collision terrain.
  ;(window as unknown as { __SAKE_TERRAIN__: unknown }).__SAKE_TERRAIN__ = { terrainSolids, terrainPits, supportTopAt }
  void import('./game/audio').then((m) => {
    ;(window as unknown as { __SAKE_AUDIO__: unknown }).__SAKE_AUDIO__ = { playSong: m.playSong, stopBgm: m.stopBgm, peak: m.debugPeak, unlock: m.unlockAudio }
  })
  // Test hook (bots): minigame launchers for art QA screenshots.
  void import('./game/minigames').then((m) => {
    ;(window as unknown as { __SAKE_MINIGAMES__: unknown }).__SAKE_MINIGAMES__ = {
      pourGame: m.pourGame,
      stirCoffee: m.stirCoffee,
      tiltGame: m.tiltGame,
      clawGame: m.clawGame,
      timingGame: m.timingGame,
      memoryGame: m.memoryGame,
    }
  })

  game.events.once('ready', () => {
    for (const scene of game.scene.getScenes(false)) {
      scene.cameras?.cameras?.forEach((c) => c.setRoundPixels(true))
    }
    const splash = document.getElementById('boot-splash')
    if (splash) splash.remove()
    installFit(game, CANVAS_W, CANVAS_H)
    updateOrientationUi()
  })
}

/** Wait briefly for Fusion Pixel so Phaser text isn't measured with fallback metrics. */
const fontReady = Promise.race([
  document.fonts?.ready ?? Promise.resolve(),
  new Promise<void>((r) => setTimeout(r, 1200)),
])
fontReady.then(() => bootGame())

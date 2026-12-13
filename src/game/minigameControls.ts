/**
 * controls-3p-1: single source for minigame control copy (phone / keyboard / gamepad).
 */
import controlsRaw from '../../data/minigame-controls.json'

export type ControlAction = {
  action: string
  phone: string
  keyboard: string
  gamepad: string
  hold?: boolean
}

export type MinigameControlEntry = {
  id: string
  name: string
  medalId: string | null
  howTo: string
  demoHint?: 'left' | 'right' | 'up' | 'down' | 'confirm' | 'mash'
  demoArt?: 'flag' | 'bike' | 'photo' | 'idle' | 'gacha'
  actions: ControlAction[]
  twoPlayer: ControlAction[] | null
}

type ControlsFile = { note?: string; games: MinigameControlEntry[] }

const FILE = controlsRaw as ControlsFile

const byId = new Map<string, MinigameControlEntry>()
for (const g of FILE.games) byId.set(g.id, g)

export function allMinigameControlIds(): string[] {
  return FILE.games.map((g) => g.id)
}

export function getMinigameControls(id: string): MinigameControlEntry | null {
  return byId.get(id) ?? null
}

export function allMinigameControlEntries(): readonly MinigameControlEntry[] {
  return FILE.games
}

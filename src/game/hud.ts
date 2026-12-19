import {
  BAKERY_COST,
  BAKERY_UPGRADE_BLURB,
  BAKERY_UPGRADE_NAME,
  DOCK_COST,
  FESTIVAL_COST,
  RECIPES,
  TRUCK_UPGRADE_BLURB,
  TRUCK_UPGRADE_NAME,
  bakeryBuyBlock,
  bakeryUpgradeValueText,
  displayCount,
  truckBuyBlock,
  truckUpgradeValueText,
} from './bakery'
import { orderProgressText } from './bakerySim'
import {
  DOUBLE_FARM_COST,
  ITEM_NAME,
  UPGRADE_BLURB,
  UPGRADE_NAME,
  basePlotsOpen,
  buyBlock,
  carryCap,
  maxLevel,
  standCount,
  upgradeValueText,
  upgradesMaxed,
} from './economy'
import { activePad, coinValueSum, doubleFarmBlock, festivalBlock, type FarmState } from './sim'
import {
  BAKERY_UPGRADE_IDS,
  BASE_PLOT_IDS,
  RECIPE_IDS,
  TRUCK_UPGRADE_IDS,
  UPGRADE_IDS,
  type BakeryUpgradeId,
  type ItemId,
  type RecipeId,
  type ShopTab,
  type TruckUpgradeId,
  type UpgradeId,
} from './types'

interface UpgradeRow {
  id: UpgradeId
  button: HTMLButtonElement
  title: HTMLElement
  detail: HTMLElement
  blurb: HTMLElement
  action: HTMLElement
}

interface ShopRow {
  button: HTMLButtonElement
  title: HTMLElement
  detail: HTMLElement
  blurb: HTMLElement
  action: HTMLElement
}

/**
 * The HUD is built once. Each frame only writes a node when its text changed,
 * so a 60fps loop does not rebuild the DOM.
 */
export class Hud {
  private readonly coins: HTMLElement
  private readonly carry: HTMLElement
  private readonly stock: HTMLElement
  private readonly bakeryHud: HTMLElement
  private readonly truckHud: HTMLElement
  private readonly hint: HTMLElement
  private readonly prompt: HTMLElement
  private readonly toast: HTMLElement
  private readonly mute: HTMLButtonElement
  private readonly upgradesButton: HTMLButtonElement
  private readonly settingsButton: HTMLButtonElement
  private readonly upgradeScrim: HTMLElement
  private readonly settingsScrim: HTMLElement
  private readonly upgradePurse: HTMLElement
  private readonly rows: UpgradeRow[]
  private readonly farmList: HTMLElement
  private readonly bakeryList: HTMLElement
  private readonly truckList: HTMLElement
  private readonly tabFarm: HTMLButtonElement
  private readonly tabBakery: HTMLButtonElement
  private readonly tabTruck: HTMLButtonElement
  private readonly bakeryUnlock: ShopRow
  private readonly recipeRows: { id: RecipeId; row: ShopRow }[]
  private readonly bakeryRows: { id: BakeryUpgradeId; row: ShopRow }[]
  private readonly dockUnlock: ShopRow
  private readonly truckRows: { id: TruckUpgradeId; row: ShopRow }[]
  private readonly festivalCard: ShopRow
  private shopTab: ShopTab = 'farm'
  private readonly expandCard: HTMLButtonElement
  private readonly expandTitle: HTMLElement
  private readonly expandDetail: HTMLElement
  private readonly expandBlurb: HTMLElement
  private readonly expandAction: HTMLElement
  private readonly resetButton: HTMLButtonElement
  private readonly settingsMute: HTMLButtonElement
  private readonly winScrim: HTMLElement
  private readonly confetti: HTMLCanvasElement
  private confettiRaf = 0
  private confettiBits: ConfettiBit[] = []
  private coinText = ''
  private carryText = ''
  private stockText = ''
  private bakeryText = ''
  private truckText = ''
  private hintText = ''
  private promptText = ''
  private toastText = ''
  private toastTimer = 0
  private upgradeSig = ''
  private resetArmed = false
  private resetTimer = 0

  constructor(
    root: HTMLElement,
    private readonly actions: {
      toggleMute: () => void
      buy: (id: UpgradeId) => void
      buyBakery: () => void
      buyRecipe: (id: RecipeId) => void
      buyBakeryUpgrade: (id: BakeryUpgradeId) => void
      buyDock: () => void
      buyTruckUpgrade: (id: TruckUpgradeId) => void
      buyFestival: () => void
      doubleFarm: () => void
      reset: () => void
      keepFarming: () => void
    },
  ) {
    root.innerHTML = `
      <div id="stick" hidden>
        <div class="stick-base"></div>
        <div class="stick-knob"></div>
      </div>
      <div id="veil">
        <p class="eyebrow">A pocket farm</p>
        <h1>PluckAndPocket</h1>
        <p>Drag anywhere to walk.</p>
      </div>
      <header class="hud">
        <div class="hud-main">
          <p class="coin-count" id="coins">0</p>
          <p class="carry" id="carry">Empty pockets</p>
          <p class="stock" id="stock">Stand is empty</p>
          <p class="stock" id="bakery-hud" hidden></p>
          <p class="stock" id="truck-hud" hidden></p>
        </div>
        <div class="hud-side">
          <button type="button" class="icon-btn" id="mute" aria-label="Mute sound">Mute</button>
          <button type="button" class="icon-btn" id="settings" aria-label="Settings">Settings</button>
        </div>
      </header>
      <p class="hint" id="hint" hidden></p>
      <div class="prompt" id="prompt" hidden></div>
      <div class="toast" id="toast" hidden></div>
      <button type="button" class="upgrades-btn" id="open-upgrades">Upgrades</button>
      <div class="scrim" id="upgrade-scrim" hidden>
        <div class="sheet" role="dialog" aria-labelledby="upgrade-title">
          <div class="sheet-head">
            <h2 id="upgrade-title">Upgrades</h2>
            <button type="button" class="text-link" id="upgrade-close">Close</button>
          </div>
          <p class="shop-balance" id="upgrade-purse">0 coins</p>
          <div class="shop-tabs" id="shop-tabs">
            <button type="button" class="shop-tab is-on" id="tab-farm">Farm</button>
            <button type="button" class="shop-tab" id="tab-bakery">Bakery</button>
            <button type="button" class="shop-tab" id="tab-truck">Truck</button>
          </div>
          <div class="shop-list" id="upgrade-list"></div>
          <div class="shop-list" id="bakery-list" hidden></div>
          <div class="shop-list" id="truck-list" hidden></div>
        </div>
      </div>
      <canvas id="confetti" hidden></canvas>
      <div class="scrim win-scrim" id="win-scrim" hidden>
        <div class="sheet win-sheet" role="dialog" aria-labelledby="win-title">
          <p class="eyebrow">The Grand Harvest Festival is on</p>
          <h2 id="win-title">You win!</h2>
          <p class="fine">The bakery is baking, the truck is running, and the whole farm is ready for the festival. Keep farming, or start a fresh run.</p>
          <div class="stack">
            <button type="button" class="primary" id="keep-farming">Keep Farming</button>
            <button type="button" class="secondary" id="play-again">Play Again</button>
          </div>
        </div>
      </div>
      <div class="scrim" id="settings-scrim" hidden>
        <div class="sheet" role="dialog" aria-labelledby="settings-title">
          <div class="sheet-head">
            <h2 id="settings-title">PluckAndPocket</h2>
            <button type="button" class="text-link" id="settings-close">Close</button>
          </div>
          <p class="fine">Walk with the thumbstick. Pluck ripe crops, feed hay or corn to the chickens, and stock the stand. Customers pay in coins that fly to you. Stand on a glowing pad to open the next field. Hire farmhands when you want the yard to run itself. After the doubled farm is fully open, the Bakery and Delivery Dock unlock for Act 3.</p>
          <div class="stack">
            <button type="button" class="secondary" id="settings-mute">Mute</button>
            <button type="button" class="secondary danger" id="reset">Reset Farm</button>
            <button type="button" class="primary" id="settings-done">Back to the farm</button>
          </div>
        </div>
      </div>
    `

    this.coins = must(root, '#coins')
    this.carry = must(root, '#carry')
    this.stock = must(root, '#stock')
    this.bakeryHud = must(root, '#bakery-hud')
    this.truckHud = must(root, '#truck-hud')
    this.hint = must(root, '#hint')
    this.hint.hidden = true
    this.prompt = must(root, '#prompt')
    this.toast = must(root, '#toast')
    this.mute = mustButton(root, '#mute')
    this.settingsButton = mustButton(root, '#settings')
    this.upgradesButton = mustButton(root, '#open-upgrades')
    this.upgradeScrim = must(root, '#upgrade-scrim')
    this.settingsScrim = must(root, '#settings-scrim')
    this.upgradePurse = must(root, '#upgrade-purse')
    this.resetButton = mustButton(root, '#reset')
    this.settingsMute = mustButton(root, '#settings-mute')
    this.winScrim = must(root, '#win-scrim')
    this.confetti = must(root, '#confetti') as HTMLCanvasElement

    const list = must(root, '#upgrade-list')
    this.farmList = list
    this.bakeryList = must(root, '#bakery-list')
    this.truckList = must(root, '#truck-list')
    this.tabFarm = mustButton(root, '#tab-farm')
    this.tabBakery = mustButton(root, '#tab-bakery')
    this.tabTruck = mustButton(root, '#tab-truck')
    this.rows = UPGRADE_IDS.map((id) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'shop-item'
      const title = document.createElement('span')
      title.className = 'shop-item-top'
      const detail = document.createElement('span')
      const blurb = document.createElement('span')
      blurb.className = 'shop-blurb'
      const action = document.createElement('span')
      action.className = 'shop-action'
      button.append(title, detail, blurb, action)
      button.addEventListener('click', () => this.actions.buy(id))
      list.append(button)
      return { id, button, title, detail, blurb, action }
    })

    this.expandCard = document.createElement('button')
    this.expandCard.type = 'button'
    this.expandCard.className = 'shop-item expand-item'
    this.expandTitle = document.createElement('span')
    this.expandTitle.className = 'shop-item-top'
    this.expandDetail = document.createElement('span')
    this.expandBlurb = document.createElement('span')
    this.expandBlurb.className = 'shop-blurb'
    this.expandAction = document.createElement('span')
    this.expandAction.className = 'shop-action'
    this.expandCard.append(this.expandTitle, this.expandDetail, this.expandBlurb, this.expandAction)
    this.expandCard.addEventListener('click', () => this.actions.doubleFarm())
    list.append(this.expandCard)

    this.bakeryUnlock = makeShopRow(this.bakeryList, () => this.actions.buyBakery())
    this.recipeRows = RECIPE_IDS.filter((id) => id !== 'cornbread').map((id) => ({
      id,
      row: makeShopRow(this.bakeryList, () => this.actions.buyRecipe(id)),
    }))
    this.bakeryRows = BAKERY_UPGRADE_IDS.map((id) => ({
      id,
      row: makeShopRow(this.bakeryList, () => this.actions.buyBakeryUpgrade(id)),
    }))
    this.dockUnlock = makeShopRow(this.truckList, () => this.actions.buyDock())
    this.truckRows = TRUCK_UPGRADE_IDS.map((id) => ({
      id,
      row: makeShopRow(this.truckList, () => this.actions.buyTruckUpgrade(id)),
    }))
    this.festivalCard = makeShopRow(this.farmList, () => this.actions.buyFestival())
    this.festivalCard.button.classList.add('expand-item')

    this.tabFarm.addEventListener('click', () => this.setTab('farm'))
    this.tabBakery.addEventListener('click', () => this.setTab('bakery'))
    this.tabTruck.addEventListener('click', () => this.setTab('truck'))

    this.mute.addEventListener('click', () => this.actions.toggleMute())
    this.settingsMute.addEventListener('click', () => this.actions.toggleMute())
    this.settingsButton.addEventListener('click', () => this.openSettings())
    this.upgradesButton.addEventListener('click', () => {
      this.upgradeScrim.hidden = false
      this.upgradeSig = ''
    })
    mustButton(root, '#upgrade-close').addEventListener('click', () => {
      this.upgradeScrim.hidden = true
    })
    mustButton(root, '#settings-close').addEventListener('click', () => this.closeSettings())
    mustButton(root, '#settings-done').addEventListener('click', () => this.closeSettings())
    this.resetButton.addEventListener('click', () => this.onReset())
    mustButton(root, '#keep-farming').addEventListener('click', () => this.actions.keepFarming())
    mustButton(root, '#play-again').addEventListener('click', () => this.actions.reset())
    this.upgradeScrim.addEventListener('pointerdown', (event) => {
      if (event.target === this.upgradeScrim) this.upgradeScrim.hidden = true
    })
    this.settingsScrim.addEventListener('pointerdown', (event) => {
      if (event.target === this.settingsScrim) this.closeSettings()
    })
  }

  get stick(): HTMLElement {
    return must(this.coins.closest('#ui') ?? document.body, '#stick')
  }

  get knob(): HTMLElement {
    return this.stick.querySelector('.stick-knob') as HTMLElement
  }

  sheetOpen(): boolean {
    return !this.upgradeScrim.hidden || !this.settingsScrim.hidden || !this.winScrim.hidden
  }

  showAct3Toast(): void {
    this.toastText = 'The doubled farm is complete. Act 3: Bakery & Delivery Dock is now open.'
    this.toast.hidden = false
    this.toast.textContent = this.toastText
    this.toastTimer = 5.5
  }

  showWin(): void {
    this.dismissVeil()
    this.upgradeScrim.hidden = true
    this.settingsScrim.hidden = true
    this.winScrim.hidden = false
    this.startConfetti()
  }

  hideWin(): void {
    this.winScrim.hidden = true
    this.stopConfetti()
  }

  dismissVeil(): void {
    const veil = document.querySelector<HTMLElement>('#veil')
    if (veil) veil.hidden = true
  }

  sync(state: FarmState, dt = 1 / 60): void {
    const coinText = String(state.coins)
    if (coinText !== this.coinText) {
      const gained = this.coinText !== '' && state.coins > Number(this.coinText)
      this.coinText = coinText
      this.coins.textContent = coinText
      if (gained) {
        this.coins.classList.remove('pop')
        void this.coins.offsetWidth
        this.coins.classList.add('pop')
      }
    }

    const carryText = carryLabel(state)
    if (carryText !== this.carryText) {
      this.carryText = carryText
      this.carry.textContent = carryText
    }

    const stockText = stockLabel(state)
    if (stockText !== this.stockText) {
      this.stockText = stockText
      this.stock.textContent = stockText
    }

    const bakeryText = bakeryLabel(state)
    if (bakeryText !== this.bakeryText) {
      this.bakeryText = bakeryText
      this.bakeryHud.hidden = bakeryText === ''
      this.bakeryHud.textContent = bakeryText
    }

    const truckText = orderProgressText(state.truck)
    if (truckText !== this.truckText) {
      this.truckText = truckText
      this.truckHud.hidden = truckText === ''
      this.truckHud.textContent = truckText
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= Math.max(0, dt)
      if (this.toastTimer <= 0) {
        this.toast.hidden = true
        this.toastText = ''
      }
    }

    const hintText = hintFor(state)
    if (hintText !== this.hintText) {
      this.hintText = hintText
      this.hint.hidden = hintText === ''
      this.hint.textContent = hintText
    }

    const pad = activePad(state)
    const promptText = pad ? `${pad.name}\n${pad.paid} / ${pad.cost}` : ''
    if (promptText !== this.promptText) {
      this.promptText = promptText
      this.prompt.hidden = promptText === ''
      this.prompt.textContent = promptText
    }

    const muteLabel = state.muted ? 'Sound' : 'Mute'
    if (this.mute.textContent !== muteLabel) {
      this.mute.textContent = muteLabel
      this.mute.setAttribute('aria-label', state.muted ? 'Turn sound on' : 'Mute sound')
      this.settingsMute.textContent = state.muted ? 'Sound on' : 'Mute sound'
    }

    if (!this.upgradeScrim.hidden) this.paintUpgrades(state)
    if (this.resetArmed) {
      this.resetTimer -= Math.max(0, dt)
      if (this.resetTimer <= 0) this.disarmReset()
    }
  }

  private paintUpgrades(state: FarmState): void {
    const sig = `${state.coins}|${state.farmDoubled ? 1 : 0}|${state.act3Open ? 1 : 0}|${this.shopTab}|${UPGRADE_IDS.map((id) => state.upgrades[id]).join('.')}|${BASE_PLOT_IDS.map((id) => (state.plots[id].unlocked ? 1 : 0)).join('')}|${state.bakery.unlocked ? 1 : 0}|${state.dock.unlocked ? 1 : 0}|${RECIPE_IDS.map((id) => (state.bakery.recipes[id] ? 1 : 0)).join('')}|${BAKERY_UPGRADE_IDS.map((id) => state.bakery.upgrades[id]).join('.')}|${TRUCK_UPGRADE_IDS.map((id) => state.dock.upgrades[id]).join('.')}|${state.won ? 1 : 0}`
    if (sig === this.upgradeSig) return
    this.upgradeSig = sig
    this.upgradePurse.textContent = `${state.coins} coins`
    for (const row of this.rows) {
      const level = state.upgrades[row.id]
      const gate = buyBlock(state.upgrades, state.coins, row.id)
      row.title.textContent = UPGRADE_NAME[row.id]
      row.detail.textContent = upgradeValueText(row.id, level)
      row.blurb.textContent = UPGRADE_BLURB[row.id]
      row.action.textContent =
        gate.cost === null ? 'Maxed' : gate.ok ? `Buy · ${gate.cost}` : gate.reason === 'Need more coins' ? `${gate.cost} coins` : `${gate.reason} · ${gate.cost}`
      row.button.disabled = !gate.ok
    }
    this.paintExpand(state)
    this.paintAct3(state)
    this.paintFestival(state)
    this.tabBakery.disabled = !state.act3Open
    this.tabTruck.disabled = !state.act3Open
  }

  private setTab(tab: ShopTab): void {
    this.shopTab = tab
    this.farmList.hidden = tab !== 'farm'
    this.bakeryList.hidden = tab !== 'bakery'
    this.truckList.hidden = tab !== 'truck'
    this.tabFarm.classList.toggle('is-on', tab === 'farm')
    this.tabBakery.classList.toggle('is-on', tab === 'bakery')
    this.tabTruck.classList.toggle('is-on', tab === 'truck')
    this.upgradeSig = ''
  }

  private paintAct3(state: FarmState): void {
    paintRow(
      this.bakeryUnlock,
      'Bakery',
      state.bakery.unlocked ? 'Open for baking' : state.act3Open ? `${BAKERY_COST} coins` : 'Finish the doubled farm',
      'A yard bakery that turns farm goods into cornbread and later recipes.',
      state.bakery.unlocked ? 'Open' : !state.act3Open ? 'Locked' : state.coins >= BAKERY_COST ? `Buy · ${BAKERY_COST}` : `${BAKERY_COST} coins`,
      state.act3Open && !state.bakery.unlocked && state.coins >= BAKERY_COST,
    )
    for (const entry of this.recipeRows) {
      const recipe = RECIPES[entry.id]
      const owned = state.bakery.recipes[entry.id]
      const can = state.bakery.unlocked && !owned && state.coins >= recipe.unlockCost
      paintRow(
        entry.row,
        recipe.name,
        owned ? `Sells for ${recipe.sell}` : `${recipe.unlockCost} coins · sells for ${recipe.sell}`,
        recipe.blurb,
        owned ? 'Unlocked' : !state.bakery.unlocked ? 'Buy the Bakery first' : can ? `Buy · ${recipe.unlockCost}` : `${recipe.unlockCost} coins`,
        can,
      )
    }
    for (const entry of this.bakeryRows) {
      const level = state.bakery.upgrades[entry.id]
      const gate = bakeryBuyBlock(state.bakery.unlocked, state.bakery.upgrades, state.coins, entry.id)
      paintRow(
        entry.row,
        BAKERY_UPGRADE_NAME[entry.id],
        bakeryUpgradeValueText(entry.id, level),
        BAKERY_UPGRADE_BLURB[entry.id],
        gate.cost === null ? 'Maxed' : gate.ok ? `Buy · ${gate.cost}` : gate.reason === 'Need more coins' ? `${gate.cost} coins` : `${gate.reason} · ${gate.cost}`,
        gate.ok,
      )
    }
    paintRow(
      this.dockUnlock,
      'Loading Dock',
      state.dock.unlocked ? 'Trucks can park here' : state.act3Open ? `${DOCK_COST} coins` : 'Finish the doubled farm',
      'A roadside dock where the delivery truck parks with wholesale orders.',
      state.dock.unlocked ? 'Open' : !state.act3Open ? 'Locked' : state.coins >= DOCK_COST ? `Buy · ${DOCK_COST}` : `${DOCK_COST} coins`,
      state.act3Open && !state.dock.unlocked && state.coins >= DOCK_COST,
    )
    for (const entry of this.truckRows) {
      const level = state.dock.upgrades[entry.id]
      const gate = truckBuyBlock(state.dock.unlocked, state.dock.upgrades, state.coins, entry.id)
      paintRow(
        entry.row,
        TRUCK_UPGRADE_NAME[entry.id],
        truckUpgradeValueText(entry.id, level),
        TRUCK_UPGRADE_BLURB[entry.id],
        gate.cost === null ? 'Maxed' : gate.ok ? `Buy · ${gate.cost}` : gate.reason === 'Need more coins' ? `${gate.cost} coins` : `${gate.reason} · ${gate.cost}`,
        gate.ok,
      )
    }
  }

  private paintFestival(state: FarmState): void {
    const gate = festivalBlock(state)
    paintRow(
      this.festivalCard,
      'Grand Harvest Festival',
      state.won ? 'The festival is underway' : `${Math.min(state.coins, FESTIVAL_COST)}/${FESTIVAL_COST} coins`,
      'The Act 3 finale. Unlocks after the bakery, every recipe, the dock, and every farm, bakery, and truck upgrade is maxed.',
      state.won ? 'Held' : gate.ok ? `Start · ${FESTIVAL_COST}` : `${gate.reason} · ${FESTIVAL_COST}`,
      gate.ok,
    )
    this.festivalCard.button.classList.toggle('locked', !gate.ok && !state.won)
    this.festivalCard.button.hidden = !state.act3Open && !state.won
  }

  private paintExpand(state: FarmState): void {
    const plotsOpen = BASE_PLOT_IDS.filter((id) => state.plots[id].unlocked).length
    const upgradeMax = UPGRADE_IDS.filter((id) => state.upgrades[id] >= maxLevel(id)).length
    const gate = doubleFarmBlock(state)
    this.expandTitle.textContent = 'Double the Farm'
    this.expandDetail.textContent = state.farmDoubled
      ? 'The doubled farm is active'
      : `Plots ${plotsOpen}/${BASE_PLOT_IDS.length} · Upgrades ${upgradeMax}/${UPGRADE_IDS.length} · Coins ${Math.min(state.coins, DOUBLE_FARM_COST)}/${DOUBLE_FARM_COST}`
    this.expandBlurb.textContent = state.farmDoubled
      ? 'The yard is twice as large. This run started fresh: only the south hay field is open, and the north plots wait behind higher-priced pads.'
      : 'Unlocks after every plot and upgrade is maxed and the bank holds 10,000 coins. Doubles the yard to the north and starts a fresh run on the larger map.'
    this.expandAction.textContent = state.farmDoubled
      ? 'Active'
      : gate.ok
        ? `Start · ${DOUBLE_FARM_COST}`
        : `${gate.reason} · ${DOUBLE_FARM_COST}`
    this.expandCard.disabled = !gate.ok
    this.expandCard.classList.toggle('locked', !gate.ok && !state.farmDoubled)
  }

  private openSettings(): void {
    this.settingsScrim.hidden = false
    this.disarmReset()
  }

  private closeSettings(): void {
    this.settingsScrim.hidden = true
    this.disarmReset()
  }

  private onReset(): void {
    if (!this.resetArmed) {
      this.resetArmed = true
      this.resetTimer = 2.5
      this.resetButton.textContent = 'Tap again to reset'
      return
    }
    this.disarmReset()
    this.closeSettings()
    this.upgradeScrim.hidden = true
    this.actions.reset()
  }

  private disarmReset(): void {
    this.resetArmed = false
    this.resetTimer = 0
    this.resetButton.textContent = 'Reset Farm'
  }

  private startConfetti(): void {
    this.stopConfetti()
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const canvas = this.confetti
    const width = window.innerWidth
    const height = window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.hidden = false
    canvas.width = Math.max(1, Math.floor(width * dpr))
    canvas.height = Math.max(1, Math.floor(height * dpr))
    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const colors = ['#e2a63b', '#2f7d32', '#c4543a', '#3d8ebf', '#f0d36b', '#f27caa']
    this.confettiBits = Array.from({ length: 90 }, () => ({
      x: Math.random() * width,
      y: -20 - Math.random() * height * 0.4,
      vx: (Math.random() - 0.5) * 80,
      vy: 70 + Math.random() * 110,
      w: 6 + Math.random() * 6,
      h: 8 + Math.random() * 8,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 6,
      color: colors[Math.floor(Math.random() * colors.length)] ?? '#e2a63b',
    }))
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      ctx.clearRect(0, 0, width, height)
      for (const bit of this.confettiBits) {
        bit.x += bit.vx * dt
        bit.y += bit.vy * dt
        bit.rot += bit.vr * dt
        if (bit.y > height + 20) {
          bit.y = -16
          bit.x = Math.random() * width
        }
        ctx.save()
        ctx.translate(bit.x, bit.y)
        ctx.rotate(bit.rot)
        ctx.fillStyle = bit.color
        ctx.fillRect(-bit.w / 2, -bit.h / 2, bit.w, bit.h)
        ctx.restore()
      }
      this.confettiRaf = requestAnimationFrame(tick)
    }
    this.confettiRaf = requestAnimationFrame(tick)
  }

  private stopConfetti(): void {
    if (this.confettiRaf) cancelAnimationFrame(this.confettiRaf)
    this.confettiRaf = 0
    this.confettiBits = []
    const ctx = this.confetti.getContext('2d')
    if (ctx) ctx.clearRect(0, 0, this.confetti.width, this.confetti.height)
    this.confetti.hidden = true
  }
}

function carryLabel(state: FarmState): string {
  const cap = carryCap(state.upgrades)
  if (state.player.carry.length === 0) return `Pockets 0/${cap}`
  return `Pockets ${state.player.carry.length}/${cap} · ${countLine(state.player.carry)}`
}

function stockLabel(state: FarmState): string {
  if (standCount(state.stand) === 0) return 'Stand is empty'
  const parts: string[] = []
  const ids: ItemId[] = ['hay', 'corn', 'flower', 'berry', 'egg', 'milk']
  for (const id of ids) {
    if (state.stand[id] > 0) parts.push(`${ITEM_NAME[id]} ${state.stand[id]}`)
  }
  return `Stand · ${parts.join(' · ')}`
}

function countLine(items: readonly ItemId[]): string {
  const counts = new Map<ItemId, number>()
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1)
  return [...counts.entries()].map(([id, count]) => `${ITEM_NAME[id]} ${count}`).join(' · ')
}

function hintFor(state: FarmState): string {
  if (state.stats.harvested === 0) return 'Drag anywhere, or use WASD, and step onto the golden hay.'
  if (state.stats.stocked === 0) {
    const top = state.player.carry[state.player.carry.length - 1]
    if (!top) return 'Walk the crop to the farm stand.'
    return `Carry the ${ITEM_NAME[top].toLowerCase()} to the farm stand.`
  }
  if (!state.upgrades.autoBank && state.stats.earned === 0 && coinValueSum(state) > 0) {
    return 'Walk through the coins. They jump into your pocket.'
  }
  if (activePad(state)) return ''
  if (state.player.carry.length > 0) return ''
  if (!state.plots.corn.unlocked) return 'Stand on the glowing pad until the corn patch opens.'
  if (state.upgrades.farmhands === 0 && state.plots.corn.unlocked) return 'Upgrades hires a farmhand to pluck, feed, and stock.'
  if (!state.farmDoubled && basePlotsOpen(state.plots) && upgradesMaxed(state.upgrades) && state.coins >= DOUBLE_FARM_COST) {
    return 'Upgrades can Double the Farm, expand the yard, and start a fresh run.'
  }
  if (state.farmDoubled && !state.plots.home2.unlocked) return 'Stand on a north pad to open the next field on the doubled farm.'
  if (state.act3Open && !state.bakery.unlocked) return 'Act 3 is open. Buy the Bakery from Upgrades, or stand on its pad.'
  if (state.bakery.unlocked && displayCount(state.bakery.display) === 0) return 'Walk to the Bakery to bake, or hire bakers from the Bakery shop tab.'
  if (state.act3Open && !state.dock.unlocked) return 'Open the Loading Dock so the delivery truck can park with wholesale orders.'
  return ''
}

function bakeryLabel(state: FarmState): string {
  if (!state.bakery.unlocked) return ''
  const oven = state.bakery.oven
  const ovenText = oven.recipe ? `Oven ${RECIPES[oven.recipe].name} ${Math.ceil(oven.remaining)}s` : 'Oven idle'
  const total = displayCount(state.bakery.display)
  return `Bakery · ${ovenText} · Case ${total}`
}

interface ConfettiBit {
  x: number
  y: number
  vx: number
  vy: number
  w: number
  h: number
  rot: number
  vr: number
  color: string
}

function makeShopRow(list: HTMLElement, onClick: () => void): ShopRow {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'shop-item'
  const title = document.createElement('span')
  title.className = 'shop-item-top'
  const detail = document.createElement('span')
  const blurb = document.createElement('span')
  blurb.className = 'shop-blurb'
  const action = document.createElement('span')
  action.className = 'shop-action'
  button.append(title, detail, blurb, action)
  button.addEventListener('click', onClick)
  list.append(button)
  return { button, title, detail, blurb, action }
}

function paintRow(row: ShopRow, title: string, detail: string, blurb: string, action: string, enabled: boolean): void {
  row.title.textContent = title
  row.detail.textContent = detail
  row.blurb.textContent = blurb
  row.action.textContent = action
  row.button.disabled = !enabled
}

function must(root: ParentNode, selector: string): HTMLElement {
  const node = root.querySelector<HTMLElement>(selector)
  if (!node) throw new Error(`Missing ${selector}`)
  return node
}

function mustButton(root: ParentNode, selector: string): HTMLButtonElement {
  const node = must(root, selector)
  if (!(node instanceof HTMLButtonElement)) throw new Error(`Missing button ${selector}`)
  return node
}

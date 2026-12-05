// Milliseconds: mechanics, flight staggering and idle sleep share the same motion factor.
export const ANIMATION_MS = {
  freeze: 300, thaw: 250, shieldPop: 300, shieldGain: 250, smoke: 250, taunt: 250,
  transform: 300, statusFlash: 200, draw: 450, drawStagger: 120, burn: 600, fatigue: 250,
  projectile: 350, wave: 500, power: 250, armor: 250, weaponBreak: 350, sleep: 1500,
  battlecryAim: 350, secretSet: 250,
  // Cast preview precedes travel; legendary hand landings have a longer impact window.
  castShow: 400, botRevealEnter: 160, botRevealHold: 1000, botRevealExit: 160, landing: 450, legendaryLanding: 700, armorHit: 300,
  attack: 350, impact: 500, death: 450, summon: 300,
  // Match structure: deal staggering, replacement/settling, coin reveal and result sequence.
  mulliganDeal: 300, mulliganStagger: 100, mulliganReturn: 300, mulliganReplace: 300, mulliganSettle: 300,
  coinToss: 900, coinFly: 300, discoverEnter: 250, discoverPick: 300, discoverDismiss: 150,
  discoverAuto: 250, discoverFly: 300, heroCrack: 400, heroShatter: 800, resultBanner: 800, resultButtons: 250,
  move: 150, banner: 800, botPause: 700 } as const;
export const speedDuration = (base: number, speed = 1) => base / speed;
export const motionFactor = (reduced: boolean, speed = 1) => speedDuration(reduced ? .2 : 1, speed);

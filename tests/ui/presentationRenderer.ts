import { readFileSync } from 'node:fs';
import { parse } from '@vue/compiler-sfc';
import type { Click } from '../../src/ui/game/interaction';
import { compile, h, nextTick, ssrContextKey, type Component, type VNode } from 'vue';
import CardView from '../../src/ui/components/CardView.vue';
import MinionToken from '../../src/ui/components/MinionToken.vue';
import CardArt from '../../src/ui/components/CardArt.vue';
import StatBadge from '../../src/ui/components/StatBadge.vue';
import PreplacementLayer from '../../src/ui/components/PreplacementLayer.vue';
import PointerLayer from '../../src/ui/components/PointerLayer.vue';
import Deck from '../../src/ui/components/Deck.vue';
import BattleScreen from '../../src/ui/components/BattleScreen.vue';
import AnimationLayer from '../../src/ui/components/AnimationLayer.vue';
import BattlecryAim from '../../src/ui/components/BattlecryAim.vue';
import BoardRow from '../../src/ui/components/BoardRow.vue';
import HandRow from '../../src/ui/components/HandRow.vue';
import Hero from '../../src/ui/components/Hero.vue';
import SecretTokens from '../../src/ui/components/SecretTokens.vue';
import TurnLog from '../../src/ui/components/TurnLog.vue';
import MatchOverlays from '../../src/ui/components/MatchOverlays.vue';
import CastEffects from '../../src/ui/components/CastEffects.vue';
import MechanicEffects from '../../src/ui/components/MechanicEffects.vue';
import StructureEffects from '../../src/ui/components/StructureEffects.vue';
import ProjectileEffect from '../../src/ui/components/ProjectileEffect.vue';
import { visualRenderer, VisualNode } from './presentationHost';

const components = { CardView, MinionToken, CardArt, StatBadge, PreplacementLayer, PointerLayer, Deck, BattleScreen, AnimationLayer, BattlecryAim, BoardRow, HandRow, Hero, SecretTokens, TurnLog,
  MatchOverlays, CastEffects, MechanicEffects, StructureEffects, ProjectileEffect };
const wrapped = new Map<string, Component>();
function clientComponent(name: keyof typeof components): Component {
  if (wrapped.has(name)) return wrapped.get(name)!;
  // Vitest loads SSR SFCs; compile their actual templates for the existing custom renderer.
  const template = parse(readFileSync(`src/ui/components/${name}.vue`, 'utf8')).descriptor.template!.content;
  const render = compile(template.replace('<Teleport to="body">', '<Teleport to="body" disabled>')
    .replace(/!(?=[.\]})\s"'])/g, '').replace(/ as HTMLElement/g, '')) as unknown as (context: object, cache: unknown[]) => VNode;
  const component = { ...components[name], render(this: { $: { setupState: object }; $props: object }) {
    const context = new Proxy({ ...this.$.setupState, ...this.$props, $slots: {} }, {
      set: (target, key, value) => Reflect.set(this.$.setupState, key, value) && Reflect.set(target, key, value),
    });
    return render(context, []);
  } };
  wrapped.set(name, component);
  return component;
}
export const visualTick = async () => { await nextTick(); await nextTick(); };
export function mountPresentation(handoff = false, pointer = false, realCards = false, history = false) {
  const root = new VisualNode();
  const app = visualRenderer.createApp(clientComponent('BattleScreen'));
  for (const name of Object.keys(components) as (keyof typeof components)[]) app.component(name, clientComponent(name));
  for (const name of ['CardView', 'MinionToken', 'CharacterNumbers', 'CardArt', 'Slot', 'StatBadge',
    'AimArrow', 'EffectChoice', 'WaveEffect', 'MatchResult', 'ManaColumn', 'RopeFuse',
    'EndTurnButton', ...(history ? [] : ['TurnLog']), 'TurnBanner', ...(pointer ? [] : ['PointerLayer'])]) {
    if (realCards && ['CardView', 'MinionToken', 'CardArt', 'StatBadge'].includes(name)) continue;
    app.component(name, { render: () => h('span') });
  }
  app.config.warnHandler = () => {};
  app.provide(ssrContextKey, {});
  const vm = app.mount(root) as unknown as { $: { setupState: { handoff: boolean; input: (value: Click) => void } } };
  vm.$.setupState.handoff = handoff;
  return { app, root, input: (value: Click) => vm.$.setupState.input(value), ready: () => { vm.$.setupState.handoff = false; } };
}

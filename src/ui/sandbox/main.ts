import { createApp } from 'vue';
import EffectsPage from './EffectsPage.vue';
import { registerServiceWorker } from '../serviceWorker';

let app = createApp(EffectsPage);
app.mount('#app');
registerServiceWorker();
// Release playback on navigation, including entry into the back/forward cache.
window.addEventListener('pagehide', () => app.unmount());
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  app = createApp(EffectsPage);
  app.mount('#app');
});

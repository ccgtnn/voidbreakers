import { createApp } from 'vue';
import { App, registerServiceWorker } from './ui/index';

createApp(App).mount('#app');

registerServiceWorker();

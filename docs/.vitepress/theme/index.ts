import DefaultTheme from 'vitepress/theme';
import type { Theme } from 'vitepress';
import TaskoraHomeSections from './components/TaskoraHomeSections.vue';
import './custom.css';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('TaskoraHomeSections', TaskoraHomeSections);
  },
} satisfies Theme;

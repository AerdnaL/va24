/*import './assets/main.css'

import { BootstrapVueNext } from 'bootstrap-vue-next';
import {createBootstrap} from 'bootstrap-vue-next'
import 'bootstrap/dist/css/bootstrap.css'
import 'bootstrap-vue-next/dist/bootstrap-vue-next.css'

import { createApp } from 'vue'
import App from './App.vue'

App.use(BootstrapVueNext);
App.use(createBootstrap()) // Important

createApp(App).mount('#app')*/

import { createApp } from 'vue';
import App from './App.vue';
import BootstrapVueNext from 'bootstrap-vue-next';
import 'bootstrap/dist/css/bootstrap.css';
import 'bootstrap-vue-next/dist/bootstrap-vue-next.css';

const app = createApp(App);
app.use(BootstrapVueNext);

import { BContainer, BRow, BCol } from 'bootstrap-vue-next';
app.component('b-container', BContainer);
app.component('b-row', BRow);
app.component('b-col', BCol);

app.mount('#app');



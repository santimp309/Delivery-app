import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { monitorSession } from './session'
import App from './App.vue'
import router from './router'
import './assets/main.css'

const app = createApp(App)

app.use(createPinia())
monitorSession(router)
app.use(router)
app.mount('#app')

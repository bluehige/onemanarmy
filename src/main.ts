import './ui/styles.css'
import { IlinVnApp } from './ui/app.ts'

const root = document.querySelector<HTMLDivElement>('#app')
if (!root) throw new Error('#app mount missing')

const app = new IlinVnApp(root)
app.init().catch((err) => {
  root.innerHTML = `<div style="padding:24px;color:#ece6da;font-family:sans-serif;">
    <h2>화면을 불러오지 못했습니다</h2>
    <p>${err instanceof Error ? err.message : String(err)}</p>
  </div>`
})

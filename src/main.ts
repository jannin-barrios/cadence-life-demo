import './ui/styles.css'
import './demo/main'

// An iPhone shows a button's pressed look only when the page listens for touches.
document.addEventListener('touchstart', () => {}, { passive: true })

const themeSwitch = document.querySelector('.theme-switch')
const page = document.documentElement

function applyTheme(theme) {
  page.dataset.theme = theme
  themeSwitch.setAttribute('aria-checked', String(theme === 'graphite'))
}

applyTheme(page.dataset.theme)
themeSwitch.hidden = false
themeSwitch.addEventListener('click', () => {
  const theme = page.dataset.theme === 'graphite' ? 'porcelain' : 'graphite'
  applyTheme(theme)
  try { localStorage.setItem('theme', theme) } catch {}
})

for (const snippet of document.querySelectorAll('.snippet')) {
  const button = snippet.querySelector('.copy')
  const code = snippet.querySelector('code')
  const status = snippet.querySelector('.copy-status')
  const label = button.textContent
  let timer

  button.hidden = false
  button.addEventListener('click', async () => {
    if (button.getAttribute('aria-disabled') === 'true') return

    clearTimeout(timer)
    button.setAttribute('aria-disabled', 'true')
    button.classList.remove('copied', 'failed')
    status.textContent = ''
    let feedback

    try {
      await navigator.clipboard.writeText(code.textContent)
      feedback = button.dataset.copied
      button.classList.add('copied')
    } catch {
      feedback = button.dataset.failed
      button.classList.add('failed')
    }

    button.textContent = feedback
    status.textContent = feedback
    button.removeAttribute('aria-disabled')
    timer = setTimeout(() => {
      button.textContent = label
      button.classList.remove('copied', 'failed')
      status.textContent = ''
    }, 2000)
  })
}

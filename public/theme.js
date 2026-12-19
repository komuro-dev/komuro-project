// before first paint, so the dark theme does not flash white
try {
  var t = localStorage.getItem('kp:theme')
} catch (e) {}
if (t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches) document.documentElement.classList.add('dark')

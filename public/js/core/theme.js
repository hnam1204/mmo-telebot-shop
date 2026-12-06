export function syncThemeButtons() {
  const theme = document.documentElement.getAttribute('data-theme') || 'dark';
  const label = theme === 'dark' ? 'Chế độ tối' : 'Chế độ sáng';
  document.querySelectorAll('.theme-switch .theme-label').forEach((el) => {
    el.textContent = label;
  });
}

export function toggleTheme() {
  const cur = document.documentElement.getAttribute('data-theme') || 'dark';
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('mmo_admin_theme', next);
  syncThemeButtons();
}

export function bindThemeSwitches() {
  document.querySelectorAll('.theme-switch').forEach((btn) => {
    btn.addEventListener('click', toggleTheme);
  });
  syncThemeButtons();
}

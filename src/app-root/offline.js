// Kept out of offline.html: the site's Content Security Policy allows no inline scripts.
document.getElementById('retry').addEventListener('click', () => location.reload());
window.addEventListener('online', () => location.reload());

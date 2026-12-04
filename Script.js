const tg = window.Telegram && window.Telegram.WebApp;

if (tg) {
  tg.ready();
  tg.expand();
  const user = tg.initDataUnsafe && tg.initDataUnsafe.user;
  if (user && user.photo_url) {
    document.querySelector('.avatar').style.backgroundImage = `url("${user.photo_url}")`;
  }
}

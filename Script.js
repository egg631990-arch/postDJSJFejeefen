const tg = window.Telegram && window.Telegram.WebApp;
const avatar = document.querySelector('.avatar');

const stopSkeleton = () => avatar.classList.remove('skeleton');

if (tg) {
  tg.ready();
  tg.expand();
  const user = tg.initDataUnsafe && tg.initDataUnsafe.user;
  if (user && user.photo_url) {
    const img = new Image();
    img.onload = () => {
      avatar.style.backgroundImage = `url("${user.photo_url}")`;
      stopSkeleton();
    };
    img.onerror = stopSkeleton;
    img.src = user.photo_url;
  } else {
    stopSkeleton();
  }
} else {
  stopSkeleton();
}

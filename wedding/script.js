(() => {
  const GALLERY = [
    { src: 'gallery-01.jpg' },
    { src: 'gallery-03.jpg' },
    { src: 'gallery-06.jpg' },
    { src: 'gallery-07.jpg' },
    { src: 'gallery-08.jpg' },
    { src: 'gallery-10.jpg' },
    { src: 'gallery-11.jpg' },
    { src: 'gallery-12.jpg' },
    { src: 'gallery-19.jpg' },
    { src: 'gallery-24.jpg' },
    { src: 'gallery-28.jpg', fit: 'contain' },
    { src: 'gallery-30.jpg' },
  ];

  // Time-of-day tint
  const applyTimeTone = () => {
    const hour = new Date().getHours();
    let bg = '#ffffff';
    if (hour >= 5 && hour < 9)        bg = '#fafbff'; // dawn
    else if (hour >= 9 && hour < 16)  bg = '#ffffff'; // day
    else if (hour >= 16 && hour < 19) bg = '#fdf8f2'; // dusk
    else                              bg = '#f5f4f8'; // night
    document.documentElement.style.setProperty('--tone-bg', bg);
  };
  applyTimeTone();
  setInterval(applyTimeTone, 60_000);

  // Build gallery
  const gallery = document.querySelector('.gallery');
  if (gallery) {
    gallery.innerHTML = GALLERY.map(({ src, fit }) => {
      const cls = fit === 'contain' ? 'gallery__item gallery__item--contain' : 'gallery__item';
      return `<button class="${cls}" type="button"><img src="assets/gallery/${src}" alt="" loading="lazy"></button>`;
    }).join('');
  }

  // Gallery lightbox
  const lightbox = document.querySelector('.lightbox');
  const lightboxImg = lightbox?.querySelector('.lightbox__img');
  const lightboxPrev = lightbox?.querySelector('.lightbox__nav--prev');
  const lightboxNext = lightbox?.querySelector('.lightbox__nav--next');
  if (gallery && lightbox && lightboxImg) {
    let currentIndex = 0;
    const galleryImgs = () => Array.from(gallery.querySelectorAll('.gallery__item img'));

    const showAt = (index) => {
      const imgs = galleryImgs();
      currentIndex = (index + imgs.length) % imgs.length;
      const img = imgs[currentIndex];
      lightboxImg.src = img.currentSrc || img.src;
      lightboxImg.alt = img.alt || '';
    };
    const openLightbox = (index) => {
      showAt(index);
      lightbox.classList.add('is-open');
      lightbox.setAttribute('aria-hidden', 'false');
      document.body.classList.add('no-scroll');
    };
    const closeLightbox = () => {
      lightbox.classList.remove('is-open');
      lightbox.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('no-scroll');
    };
    gallery.addEventListener('click', (e) => {
      const item = e.target.closest('.gallery__item');
      if (!item) return;
      const index = galleryImgs().indexOf(item.querySelector('img'));
      if (index > -1) openLightbox(index);
    });
    lightbox.addEventListener('click', closeLightbox);
    let touchX = null;
    let touchY = 0;
    lightbox.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) { touchX = null; return; }
      touchX = e.touches[0].clientX;
      touchY = e.touches[0].clientY;
    }, { passive: true });
    lightbox.addEventListener('touchend', (e) => {
      if (touchX === null) return;
      const dx = e.changedTouches[0].clientX - touchX;
      const dy = e.changedTouches[0].clientY - touchY;
      touchX = null;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
      e.preventDefault();
      showAt(currentIndex + (dx < 0 ? 1 : -1));
    });
    lightboxPrev?.addEventListener('click', (e) => {
      e.stopPropagation();
      showAt(currentIndex - 1);
    });
    lightboxNext?.addEventListener('click', (e) => {
      e.stopPropagation();
      showAt(currentIndex + 1);
    });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') closeLightbox();
    });
  }

  // Scroll reveal sections
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15 });
  document.querySelectorAll('.section:not(.section--cover)').forEach((s) => io.observe(s));
})();

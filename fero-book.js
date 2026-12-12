const reader = document.querySelector('#fero-book-reader');
const stage = reader.querySelector('.fero-book-stage');
const controls = reader.querySelector('.fero-book-controls');
const previous = controls.querySelector('[data-book-step="-1"]');
const next = controls.querySelector('[data-book-step="1"]');
const pageSelect = controls.querySelector('select');
const totalLabel = controls.querySelector('[data-book-total]');
const status = reader.querySelector('[data-book-status]');
const pageText = reader.querySelector('[data-book-text]');
const pdfLink = reader.querySelector('[data-book-pdf]');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const pdfBuild = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/legacy/build/';

let total = Number(reader.dataset.pages);
let current = 1;
let requested = 1;
let requestId = 0;
let documentPromise;
let renderTask;
let touch;

function setPageOptions(count) {
  total = count;
  totalLabel.textContent = `of ${total}`;
  pageSelect.replaceChildren(...Array.from({ length: total }, (_, index) => {
    const number = index + 1;
    return new Option(String(number), String(number));
  }));
}

function updateControls() {
  pageSelect.value = String(requested);
  previous.setAttribute('aria-disabled', String(requested === 1));
  next.setAttribute('aria-disabled', String(requested === total));
}

function loadBook() {
  if (!documentPromise) {
    documentPromise = import(`${pdfBuild}pdf.min.mjs`).then(async (pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = `${pdfBuild}pdf.worker.min.mjs`;
      const task = pdfjs.getDocument({
        url: pdfLink.href,
        isEvalSupported: false,
        disableAutoFetch: true,
        disableStream: true,
        rangeChunkSize: 262144,
      });
      try {
        const book = await task.promise;
        if (book.numPages !== total) setPageOptions(book.numPages);
        return book;
      } catch (error) {
        await task.destroy().catch(() => {});
        throw error;
      }
    }).catch((error) => {
      documentPromise = undefined;
      throw error;
    });
  }
  return documentPromise;
}

async function turnTo(number) {
  const target = Math.max(1, Math.min(number, total));
  if (target === requested) return;
  const activeRequest = ++requestId;
  requested = target;
  updateControls();
  renderTask?.cancel();
  stage.setAttribute('aria-busy', 'true');
  status.textContent = `Loading page ${target}.`;

  try {
    const book = await loadBook();
    if (activeRequest !== requestId) return;
    const pageNumber = Math.min(target, book.numPages);
    const page = await book.getPage(pageNumber);
    if (activeRequest !== requestId) return;

    const canvas = document.createElement('canvas');
    const viewport = page.getViewport({ scale: 2.5 });
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `Process book page ${pageNumber}`);
    renderTask = page.render({ canvas, viewport });
    const textPromise = page.getTextContent().catch(() => null);
    await renderTask.promise;
    if (activeRequest !== requestId) return;

    const direction = pageNumber > current ? 1 : -1;
    stage.replaceChildren(canvas);
    if (!motion.matches) {
      canvas.animate([
        { transform: `translateX(${direction * 18}px) rotateY(${direction * -7}deg)`, opacity: 0.65 },
        { transform: 'none', opacity: 1 },
      ], { duration: 220, easing: 'ease-out' });
    }
    current = pageNumber;
    requested = pageNumber;
    updateControls();
    pageText.textContent = '';
    status.textContent = `Page ${current} of ${total}`;

    const text = await textPromise;
    if (activeRequest === requestId && text) {
      pageText.textContent = text.items.filter((item) => 'str' in item)
        .map((item) => item.str + (item.hasEOL ? '\n' : ' ')).join('').trim();
    }
  } catch (error) {
    if (activeRequest !== requestId) return;
    requested = current;
    updateControls();
    status.textContent = `Page ${target} couldn't load. Try again or open the PDF.`;
  } finally {
    if (activeRequest === requestId) {
      renderTask = undefined;
      stage.setAttribute('aria-busy', 'false');
    }
  }
}

for (const button of [previous, next]) {
  button.addEventListener('click', () => turnTo(requested + Number(button.dataset.bookStep)));
}
pageSelect.addEventListener('change', () => turnTo(Number(pageSelect.value)));
reader.addEventListener('keydown', (event) => {
  if (event.target === pageSelect || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  turnTo(requested + (event.key === 'ArrowRight' ? 1 : -1));
});
stage.addEventListener('touchstart', (event) => {
  touch = event.touches.length === 1 ? event.touches[0] : null;
}, { passive: true });
stage.addEventListener('touchcancel', () => { touch = null; });
stage.addEventListener('touchend', (event) => {
  if (!touch || event.touches.length > 0) return;
  const end = Array.from(event.changedTouches).find((point) => point.identifier === touch.identifier);
  if (end) {
    const x = end.clientX - touch.clientX;
    const y = end.clientY - touch.clientY;
    if (Math.abs(x) >= 48 && Math.abs(x) > Math.abs(y) * 1.5) turnTo(requested + (x < 0 ? 1 : -1));
  }
  touch = null;
}, { passive: true });

setPageOptions(total);
updateControls();
controls.hidden = false;
stage.tabIndex = 0;

const reader = document.querySelector('#fero-book-reader');
const stage = reader.querySelector('.fero-book-stage');
const openingSpread = stage.firstElementChild;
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
let currentSpread = 0;
let requestedSpread = 0;
let requestId = 0;
let documentPromise;
let renderTasks = [];
let touch;

function setPageOptions(count) {
  total = count;
  totalLabel.textContent = `of ${total}`;
  pageSelect.replaceChildren(...Array.from({ length: total }, (_, index) => {
    const number = index + 1;
    return new Option(String(number), String(number));
  }));
}

function lastSpread() {
  return Math.ceil(total / 2) - 1;
}

function firstPage(spread) {
  return 2 * spread + 1;
}

function pageRange(spread) {
  const first = firstPage(spread);
  return first === total ? `Page ${first}` : `Pages ${first}–${first + 1}`;
}

function updateControls(selectedPage = firstPage(requestedSpread)) {
  pageSelect.value = String(selectedPage);
  previous.setAttribute('aria-disabled', String(requestedSpread === 0));
  next.setAttribute('aria-disabled', String(requestedSpread === lastSpread()));
}

function cancelRenders() {
  for (const task of renderTasks) task.cancel();
  renderTasks = [];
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

async function turnTo(spread, selectedPage = firstPage(spread)) {
  const target = Math.max(0, Math.min(spread, lastSpread()));
  if (target === requestedSpread) return;
  const activeRequest = ++requestId;
  requestedSpread = target;
  updateControls(selectedPage);
  cancelRenders();
  stage.setAttribute('aria-busy', 'true');
  status.textContent = `Loading ${pageRange(target).toLowerCase()}.`;

  try {
    let destination = target;
    let spreadElement = openingSpread;
    let textTasks = [];

    if (target > 0) {
      const book = await loadBook();
      if (activeRequest !== requestId) return;
      destination = Math.min(target, lastSpread());
      const first = firstPage(destination);
      const numbers = first < total ? [first, first + 1] : [first];
      const pages = await Promise.all(numbers.map((number) => book.getPage(number)));
      if (activeRequest !== requestId) return;

      spreadElement = document.createElement('div');
      spreadElement.className = 'fero-book-spread';
      renderTasks = pages.map((page, index) => {
        const canvas = document.createElement('canvas');
        const viewport = page.getViewport({ scale: 2.5 });
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', `Process book page ${numbers[index]}`);
        spreadElement.append(canvas);
        return page.render({ canvas, viewport });
      });
      textTasks = pages.map((page, index) => page.getTextContent().then((text) => {
        const body = text.items.filter((item) => 'str' in item)
          .map((item) => item.str + (item.hasEOL ? '\n' : ' ')).join('').trim();
        return body ? `Page ${numbers[index]}. ${body}` : '';
      }).catch(() => ''));
      await Promise.all(renderTasks.map((task) => task.promise));
      if (activeRequest !== requestId) return;
    }

    const direction = destination > currentSpread ? 1 : -1;
    stage.replaceChildren(spreadElement);
    if (!motion.matches) {
      spreadElement.animate([
        { transform: `translateX(${direction * 18}px) rotateY(${direction * -7}deg)`, opacity: 0.65 },
        { transform: 'none', opacity: 1 },
      ], { duration: 220, easing: 'ease-out' });
    }
    currentSpread = destination;
    requestedSpread = destination;
    updateControls(destination === target ? Math.min(selectedPage, total) : firstPage(destination));
    pageText.textContent = '';
    status.textContent = `${pageRange(currentSpread)} of ${total}`;

    const text = await Promise.all(textTasks);
    if (activeRequest === requestId) pageText.textContent = text.filter(Boolean).join('\n\n');
  } catch {
    if (activeRequest !== requestId) return;
    cancelRenders();
    requestedSpread = currentSpread;
    updateControls();
    status.textContent = `${pageRange(target)} could not load. Try again or open the PDF.`;
  } finally {
    if (activeRequest === requestId) {
      renderTasks = [];
      stage.setAttribute('aria-busy', 'false');
    }
  }
}

for (const button of [previous, next]) {
  button.addEventListener('click', () => turnTo(requestedSpread + Number(button.dataset.bookStep)));
}
pageSelect.addEventListener('change', () => {
  const number = Number(pageSelect.value);
  turnTo(Math.floor((number - 1) / 2), number);
});
reader.addEventListener('keydown', (event) => {
  if (event.target === pageSelect || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  turnTo(requestedSpread + (event.key === 'ArrowRight' ? 1 : -1));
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
    if (Math.abs(x) >= 48 && Math.abs(x) > Math.abs(y) * 1.5) turnTo(requestedSpread + (x < 0 ? 1 : -1));
  }
  touch = null;
}, { passive: true });

setPageOptions(total);
updateControls();
controls.hidden = false;
stage.tabIndex = 0;

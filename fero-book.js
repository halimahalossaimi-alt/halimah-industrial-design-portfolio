import { createPageTurn } from './fero-page-turn.js?v=1';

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
let drag;
let activeTurn;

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

async function turnTo(spread, selectedPage = firstPage(spread), preview = null) {
  const target = Math.max(0, Math.min(spread, lastSpread()));
  if (target === requestedSpread) return;
  if (activeTurn !== preview) activeTurn?.remove();
  activeTurn = preview;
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

    if (!motion.matches && Math.abs(destination - currentSpread) === 1) {
      activeTurn ??= createPageTurn(stage, stage.firstElementChild, Math.sign(destination - currentSpread));
      activeTurn?.reveal(spreadElement);
      await activeTurn?.animateTo(1);
      if (activeRequest !== requestId) return;
    }
    activeTurn?.remove();
    activeTurn = null;
    stage.replaceChildren(spreadElement);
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
    activeTurn?.remove();
    activeTurn = null;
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
stage.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.button !== 0 || drag || requestedSpread !== currentSpread) return;
  const bounds = stage.getBoundingClientRect();
  const x = (event.clientX - bounds.left) / bounds.width;
  const y = (event.clientY - bounds.top) / bounds.height;
  const isTouch = event.pointerType === 'touch';
  const direction = isTouch ? 0 : x < .24 ? -1 : x > .76 ? 1 : 0;
  if (!isTouch && (!direction || !canTurn(direction))) return;
  activeTurn?.remove();
  activeTurn = null;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, width: bounds.width,
    corner: y >= .5 ? 1 : -1, direction, isTouch, start: performance.now(), preview: null };
  stage.setPointerCapture(event.pointerId);
});

function canTurn(direction) {
  return direction > 0 ? currentSpread < lastSpread() : currentSpread > 0;
}

stage.addEventListener('pointermove', (event) => {
  if (!drag || drag.id !== event.pointerId) return;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
  drag.direction ||= dx < 0 ? 1 : -1;
  const travel = -dx * drag.direction;
  if (!canTurn(drag.direction) || motion.matches) return;
  if (travel > 0 && !drag.preview) {
    drag.preview = createPageTurn(stage, stage.firstElementChild, drag.direction, drag.corner);
    activeTurn = drag.preview;
    if (drag.preview) stage.classList.add('is-dragging');
  }
  const fraction = Math.max(0, Math.min(.86, travel / drag.width));
  drag.preview?.draw(Math.acos(1 - 2 * fraction) / Math.PI);
});

async function releasePointer(event) {
  if (!drag || drag.id !== event.pointerId) return;
  const finished = drag;
  drag = null;
  stage.classList.remove('is-dragging');
  const dx = event.clientX - finished.x;
  const dy = event.clientY - finished.y;
  const direction = finished.direction || (dx < 0 ? 1 : -1);
  const travel = -dx * direction;
  const quickFlick = travel > 36 && travel / (performance.now() - finished.start) > .5;
  const threshold = finished.isTouch ? 48 : Math.max(48, finished.width * .16);
  if (event.type === 'pointerup' && canTurn(direction) && (travel >= threshold || quickFlick) &&
      travel > Math.abs(dy) * 1.2) {
    const target = currentSpread + direction;
    turnTo(target, firstPage(target), finished.preview);
  } else if (finished.preview) {
    await finished.preview.animateTo(0);
    if (activeTurn === finished.preview) {
      finished.preview.remove();
      activeTurn = null;
    }
  }
}

stage.addEventListener('pointerup', releasePointer);
stage.addEventListener('pointercancel', releasePointer);
stage.addEventListener('lostpointercapture', releasePointer);

const warmup = new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) return;
  warmup.disconnect();
  loadBook().catch(() => {});
}, { rootMargin: '180px' });
warmup.observe(stage);

setPageOptions(total);
updateControls();
controls.hidden = false;
stage.tabIndex = 0;

const strips = 42;
const paper = '#f2eee6';

function isReady(image) {
  return image?.tagName === 'CANVAS' || (image?.complete && image.naturalWidth > 0);
}

export function createPageTurn(stage, spread, direction, corner = 1) {
  const frontIndex = direction > 0 ? 1 : 0;
  const backIndex = 1 - frontIndex;
  const front = spread.children[frontIndex];
  if (!isReady(front)) return null;

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  const bounds = stage.getBoundingClientRect();
  if (!context || !bounds.width || !bounds.height) return null;
  const density = Math.min(devicePixelRatio || 1, 1.5);
  canvas.width = Math.round(bounds.width * density);
  canvas.height = Math.round(bounds.height * density);
  canvas.className = 'fero-book-turn';
  canvas.setAttribute('aria-hidden', 'true');
  stage.append(canvas);

  const spine = canvas.width / 2;
  const height = canvas.height;
  const turningSide = frontIndex * spine;
  const steadySide = backIndex * spine;
  let back;
  let revealed;
  let progress = 0;
  let removed = false;
  let frame;
  let finish;

  function drawPage(image, left, fallback) {
    if (isReady(image)) context.drawImage(image, left, 0, spine, height);
    else if (fallback) {
      context.fillStyle = fallback;
      context.fillRect(left, 0, spine, height);
    }
  }

  function draw(position) {
    if (removed) return;
    progress = position;
    context.clearRect(0, 0, canvas.width, height);
    context.fillStyle = '#202222';
    context.fillRect(0, 0, canvas.width, height);
    drawPage(spread.children[backIndex], steadySide);
    if (position === 0) {
      drawPage(front, turningSide);
      return;
    }
    drawPage(revealed, turningSide, back ? null : paper);

    const angle = Math.PI * position;
    const lift = Math.sin(angle);
    const shadowEnd = Math.cos(angle) * spine * direction;
    const shadowWidth = Math.max(2, spine * (0.09 + 0.23 * lift));
    const shadowStart = spine + shadowEnd - direction * shadowWidth * 0.45;
    const shadow = context.createLinearGradient(shadowStart - shadowWidth, 0, shadowStart + shadowWidth, 0);
    shadow.addColorStop(0, 'transparent');
    shadow.addColorStop(0.5, `rgba(22, 17, 13, ${0.33 * lift})`);
    shadow.addColorStop(1, 'transparent');
    context.fillStyle = shadow;
    context.fillRect(0, 0, canvas.width, height);

    const vertices = [{ x: spine, y: 0, scale: 1, depth: 0 }];
    const step = spine / strips;
    let distance = 0;
    let depth = 0;
    const facets = [];
    for (let i = 0; i < strips; i++) {
      const radius = (i + 0.5) / strips;
      const tangent = angle + 0.96 * lift * radius ** 1.65;
      distance += Math.cos(tangent) * step;
      depth += Math.sin(tangent) * step;
      const scale = 1 / (1 + Math.max(0, depth) / (spine * 3.2));
      const tilt = (0.5 - corner * 0.40) * height;
      vertices.push({ x: spine + direction * distance * scale, y: (1 - scale) * tilt, scale, depth });
      facets.push({ i, tangent, depth });
    }

    facets.sort((a, b) => a.depth - b.depth);
    for (const { i, tangent } of facets) {
      const start = vertices[i];
      const end = vertices[i + 1];
      const width = end.x - start.x;
      if (Math.abs(width) < 0.15) continue;
      const isBack = Math.cos(tangent) < 0;
      const texture = isBack ? back : front;
      const reversed = isBack ? direction > 0 : direction < 0;
      const overlap = i < strips - 1 ? Math.min(0.12, 0.8 / Math.abs(width)) : 0;
      const span = 1 + overlap;

      context.save();
      context.transform(width, end.y - start.y, 0, height * (start.scale + end.scale) / 2, start.x, start.y);
      context.fillStyle = paper;
      context.fillRect(0, 0, span, 1);
      if (isReady(texture)) {
        const textureWidth = texture.naturalWidth || texture.width;
        const textureHeight = texture.naturalHeight || texture.height;
        const slice = textureWidth / strips;
        const sourceX = (reversed ? strips - 1 - i : i) * slice;
        if (reversed) {
          context.translate(span, 0);
          context.scale(-1, 1);
        }
        context.drawImage(texture, sourceX, 0, slice, textureHeight, 0, 0, span, 1);
      }
      const shade = lift * (0.06 + 0.22 * Math.sin(tangent) ** 2);
      context.fillStyle = `rgba(42, 31, 25, ${shade})`;
      context.fillRect(0, 0, span, 1);
      context.restore();
    }
  }

  function animateTo(destination) {
    if (removed) return Promise.resolve();
    const start = progress;
    if (start === destination) return Promise.resolve();
    const duration = destination === 1 ? 280 + (1 - start) * 280 : 210;
    return new Promise((resolve) => {
      finish = resolve;
      const startTime = performance.now();
      function tick(time) {
        const elapsed = Math.min(1, (time - startTime) / duration);
        const eased = (1 - Math.cos(Math.PI * elapsed)) / 2;
        draw(start + (destination - start) * eased);
        if (elapsed < 1) frame = requestAnimationFrame(tick);
        else {
          finish = undefined;
          resolve();
        }
      }
      frame = requestAnimationFrame(tick);
    });
  }

  return {
    draw,
    animateTo,
    reveal(target) {
      back = target.children[backIndex];
      revealed = target.children[frontIndex];
    },
    remove() {
      removed = true;
      cancelAnimationFrame(frame);
      finish?.();
      canvas.remove();
    },
  };
}

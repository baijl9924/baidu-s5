// Coordinates are CSS pixels, independent of screenshot scale.
({capsule, insets}) => {
  const W = visualViewport?.width || innerWidth;
  const H = visualViewport?.height || innerHeight;
  const viewport = [0, 0, W, H];
  const [top, right, bottom, left] = insets;
  const safe = [left, top, W - right, H - bottom];
  const rect = (r) => [r.left, r.top, r.right, r.bottom];
  const area = (r) => Math.max(0, r[2] - r[0]) * Math.max(0, r[3] - r[1]);
  const intersect = (a, b) => [
    Math.max(a[0], b[0]),
    Math.max(a[1], b[1]),
    Math.min(a[2], b[2]),
    Math.min(a[3], b[3]),
  ];
  const path = (e) => {
    if (e.id) {
      return '#' + CSS.escape(e.id);
    }
    return (e.parentElement ? path(e.parentElement) + '>' : '') + e.localName +
      ':nth-child(' + (Array.prototype.indexOf.call(e.parentNode.children, e) + 1) + ')';
  };
  const controls = 'button,[role=button],[role=tab],input,select,textarea,a[href],[onclick],[tabindex="0"]';
  const visible = new Map();
  function shown(e) {
    if (!e) {
      return true;
    }
    if (!visible.has(e)) {
      const s = getComputedStyle(e);
      visible.set(e, s.display !== 'none' && s.visibility === 'visible' && +s.opacity > .12 &&
        !/^inset\(0(px)? 0(px)? 100%/.test(s.clipPath) && shown(e.parentElement));
    }
    return visible.get(e);
  }
  function clip(e, r) {
    let box = viewport;
    let scroll = false;
    for (let p = e.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') {
        continue;
      }
      const b = rect(p.getBoundingClientRect());
      if (s.overflowX === 'visible') {
        b[0] = -Infinity;
        b[2] = Infinity;
      }
      if (s.overflowY === 'visible') {
        b[1] = -Infinity;
        b[3] = Infinity;
      }
      if (/auto|scroll/.test(s.overflow) && area(intersect(b, r)) < area(r) - 1) {
        scroll = true;
      }
      box = intersect(box, b);
    }
    return {box: intersect(r, box), scroll};
  }
  const findings = [];
  const buttons = [];
  const shapes = [];
  const lines = [];
  const unique = new Set();
  // Range boxes include font leading and trailing letter spacing, even over blank pixels.
  function ink(line, s) {
    const r = rect(line);
    const spacing = parseFloat(s.letterSpacing) || 0;
    const pad = Math.max(0, (line.height - parseFloat(s.fontSize) * .94) / 2);
    r[1] += pad;
    r[3] -= pad;
    if (spacing > 0 && line.width > spacing) {
      r[2] -= spacing;
    }
    return r;
  }
  const label = (e) =>
    (e.getAttribute('aria-label') || e.innerText || e.title || '').trim().slice(0, 56);
  const describe = (o) => ({
    selector: path(o.e),
    label: o.text || label(o.e),
    rect: o.r.map(Math.round),
  });
  function report(kind, ...items) {
    const details = items.map(describe);
    const key = JSON.stringify([kind, ...details.map((i) => i.selector)]);
    if (unique.has(key)) {
      return;
    }
    unique.add(key);
    if (findings.length < 120) {
      findings.push({kind, items: details});
    } else {
      limited = true;
    }
  }
  function add(e, r, type, text) {
    if (area(r) < 12) {
      return;
    }
    const {box, scroll} = clip(e, r);
    const item = {e, r, type, text};
    const fraction = area(box) / area(r);
    if (fraction === 0) {
      if (type === 'control' && !scroll && !area(intersect(r, viewport)) && !e.closest('[aria-hidden=true]')) {
        report('outside', item);
      }
      return;
    }
    if (fraction < .88 && (type === 'control' || (type === 'text' && !e.matches(controls)))) {
      report(scroll ? 'scroll-cut' : 'clipped', item);
    }
    if (fraction < .2) {
      return;
    }
    item.box = box;
    if (type === 'control') {
      const x = (r[0] + r[2]) / 2;
      const y = (r[1] + r[3]) / 2;
      const hit = document.elementFromPoint(x, y);
      // A modal backdrop intentionally intercepts the entire underlying UI.
      if (hit && !e.contains(hit) && !hit.matches(controls) &&
          area(intersect(rect(hit.getBoundingClientRect()), viewport)) > .9 * W * H && !hit.contains(e)) {
        return;
      }
      if (hit && !e.contains(hit) && !e.disabled && getComputedStyle(e).pointerEvents !== 'none' &&
          fraction > .95 && !hit.contains(e)) {
        report('blocked', item, {e: hit, r: rect(hit.getBoundingClientRect())});
      }
      if (hit && e.contains(hit) && !e.disabled && !e.closest('a,form,[aria-disabled=true]')) {
        // Keep reporting the covered centre; actually tap an exposed part of the control.
        const points = [[x, y], [x, box[3] - 4], [box[0] + 4, y], [x, box[1] + 4], [box[2] - 4, y]];
        const tap = points.find(([px, py]) =>
          !(px >= capsule[0] && px < capsule[2] && py >= capsule[1] && py < capsule[3]) &&
          e.contains(document.elementFromPoint(px, py)));
        if (tap) {
          buttons.push({...describe(item), x: tap[0], y: tap[1]});
        }
      }
    }
    if (
      type !== 'badge' &&
      area(intersect(box, capsule)) > Math.max(8, .06 * area(box))
    ) {
      report('capsule', item);
    }
    if (
      type !== 'badge' &&
      area(intersect(box, safe)) < .88 * area(box)
    ) {
      report('inset', item);
    }
    const group = type === 'text' ? lines : shapes;
    for (const other of group) {
      if (e.contains(other.e) || other.e.contains(e)) {
        continue;
      }
      const overlap = intersect(box, other.box);
      if (area(overlap) < .14 * Math.min(area(box), area(other.box))) {
        continue;
      }
      if (type === 'text') {
        if (
          overlap[3] - overlap[1] <
          .32 * Math.min(box[3] - box[1], other.box[3] - other.box[1])
        ) {
          continue;
        }
        report('text-overlap', other, item);
      } else if (other.type !== 'badge' || type !== 'badge') {
        report('control-overlap', other, item);
      }
    }
    group.push(item);
  }
  let limited = false;
  for (const e of document.body.querySelectorAll('*')) {
    if (!(e instanceof HTMLElement) || !shown(e)) {
      continue;
    }
    if (lines.length + shapes.length > 600) {
      limited = true;
      break;
    }
    const s = getComputedStyle(e);
    const b = e.getBoundingClientRect();
    if (e.matches(controls)) {
      add(e, rect(b), 'control');
    } else if (
      !e.closest(controls) &&
      /absolute|fixed/.test(s.position) &&
      b.width < W * .7 &&
      b.height < H * .5 &&
      parseFloat(s.borderRadius) > 5 &&
      (s.backgroundImage !== 'none' || s.backgroundColor !== 'rgba(0, 0, 0, 0)')
    ) {
      // Circular touch surfaces may be drawn by a parent without button semantics.
      const dial =
        b.width >= 48 && Math.abs(b.width - b.height) < 3 &&
        e.querySelector('svg') && !e.querySelector(controls);
      if (dial || label(e)) {
        add(e, rect(b), dial ? 'surface' : 'badge');
      }
    }
    if (!b.width || !b.height) {
      continue;
    }
    for (const n of e.childNodes) {
      if (n.nodeType !== 3 || !n.data.trim()) {
        continue;
      }
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const line of range.getClientRects()) {
        if (lines.length >= 600) {
          limited = true;
          break;
        }
        if (area(intersect(rect(line), viewport))) {
          add(e, ink(line, s), 'text', n.data.trim().slice(0, 48));
        }
      }
    }
  }
  return {findings, buttons, limited, canvas: !!document.querySelector('canvas'), count: lines.length + shapes.length};
};

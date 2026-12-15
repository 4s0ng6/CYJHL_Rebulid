const rules = [
  ['承装位置', '保留全部自带词条时可带两条外来词条。每拆一条自带词条，多一个外来名额，最多拆两条。装回一条自带词条会收回一个名额。'],
  ['融合计分', '外来本底按 2 倍、外来普通词条按 1.2 倍计分。道天诀分别按 1.5 倍和 1 倍计分。前两条不加分，第三、四条各加 1 分，第五、六条各加 2 分，之后每两条再提高 1 分。「本次」是添加后融合总分的变化，已含数量加分和其他词条的分值变化。'],
  ['武学匹配', '系数词条未匹配时不计分、不计数，同时匹配取最高一项。毒类词条正常计数，内功或外功能使敌方中毒时按匹配分计，毒系数可叠加。外功领悟匹配承装内功时，总分另加 4 分，不占词条数量。'],
  ['生效条件', '已学内功可以承装目录中的词条。未学来源的词条按承装内功等级生效，绝招和匹配沿用原等级门槛。更换内功、外功或武器时重新计分。超过上限时全部词条失效，调回上限以内即可恢复。']
];

function box(parent, name, width, height, x = 0, y = 0) {
  const node = new cc.Node(name);
  node.setContentSize(width, height);
  node.setPosition(x, y);
  parent.addChild(node);
  return node;
}

function stretch(node, target) {
  const widget = node.addComponent(cc.Widget);
  if (target) widget.target = target;
  widget.alignMode = cc.Widget.AlignMode.ON_WINDOW_RESIZE;
  widget.isAlignTop = widget.isAlignBottom = widget.isAlignLeft = widget.isAlignRight = true;
  widget.top = widget.bottom = widget.left = widget.right = 0;
  widget.updateAlignment();
}

function sprite(node, original) {
  const image = node.addComponent(cc.Sprite);
  image.sizeMode = cc.Sprite.SizeMode.CUSTOM;
  image.type = original.type;
  image.spriteFrame = original.spriteFrame;
}

function column(parent, name, width, spacing = 6) {
  const node = box(parent, name, width, 0);
  const layout = node.addComponent(cc.Layout);
  layout.type = cc.Layout.Type.VERTICAL;
  layout.resizeMode = cc.Layout.ResizeMode.CONTAINER;
  layout.verticalDirection = cc.Layout.VerticalDirection.TOP_TO_BOTTOM;
  layout.spacingY = spacing;
  return node;
}

function remove(node) {
  if (!cc.isValid(node, true)) return;
  node.removeFromParent();
  node.destroy();
}

// The back button, paper, ink borders and font come from the open martial menu.
// The page shares its safe area, input order and Cocos design coordinates.
export function createFusionPage(skill, actions, popups) {
  let ancestor = skill.node.parent;
  while (ancestor && !ancestor.getComponent('MainMenuUI')) ancestor = ancestor.parent;
  if (!ancestor) return null;
  const main = ancestor.getComponent('MainMenuUI');
  const safe = ancestor.getChildByName('UINode');
  const original = (path, parent) => cc.find(path, parent).getComponent(cc.Sprite);
  const ink = original('Checkmark', skill.btnBgs[2]);
  const line = original('Bg/line_H', skill.martialAartsUI);
  const backIcon = original('Background', main.backBtn);
  const helpIcon = original('Bg/btnTip', skill.martialAartsUI);
  const font = skill.btnBgs[0].getComponentInChildren(cc.Label).fontFamily;
  const root = box(safe, 'LocalInnerFusionPage', safe.width, safe.height);
  stretch(root);
  root.addComponent(cc.BlockInputEvents);
  const paper = box(root, 'Paper', root.width, root.height);
  sprite(paper, original('maskBg', ancestor));
  stretch(paper, ancestor);
  paper.addComponent(cc.BlockInputEvents);

  let state, surface, scroll, content, viewKey, afterDraw, focusOutline;
  let tab = 'installed', menu = '', sourceId = null, expanded = null, focusKey = '';
  let revealSelection = false;
  const offsets = new Map(), controls = new Map();

  function label(parent, name, text, width, size, height, align = cc.Label.HorizontalAlign.LEFT, lineHeight = Math.ceil(size * 1.25)) {
    const node = box(parent, name, width, height || lineHeight);
    node.color = cc.Color.BLACK;
    const textLabel = node.addComponent(cc.Label);
    textLabel.fontFamily = font;
    textLabel.fontSize = size;
    textLabel.lineHeight = lineHeight;
    textLabel.horizontalAlign = align;
    textLabel.verticalAlign = cc.Label.VerticalAlign.CENTER;
    textLabel.overflow = height ? cc.Label.Overflow.SHRINK : cc.Label.Overflow.RESIZE_HEIGHT;
    textLabel.enableWrapText = !height;
    textLabel.string = String(text);
    node.setContentSize(width, height || lineHeight);
    return node;
  }

  function bind(node, click, disabled) {
    const button = node.addComponent(cc.Button);
    button.interactable = !disabled;
    if (disabled) node.opacity = 115;
    node.on('click', () => { if (button.interactable) click(); });
    if (!disabled) controls.set(node.name, node);
    return node;
  }

  function button(parent, name, text, width, height, x, click, disabled = false, frame = true) {
    const node = box(parent, name, width, height, x);
    if (frame) sprite(node, ink);
    label(node, 'Label', text, width - 20, 28, height - 6, cc.Label.HorizontalAlign.CENTER);
    return bind(node, click, disabled);
  }

  function divider(parent) {
    sprite(box(parent, 'Divider', parent.width, 7), line);
  }

  function front() {
    // Transient achievement banners use the top layer without a modal overlay.
    const stack = popups.getPopUps().filter(([node, overlay]) =>
      node.activeInHierarchy && (node.parent === ancestor.parent || overlay?.activeInHierarchy));
    return root.activeInHierarchy && stack.at(-1)?.[0] === ancestor;
  }

  function back() {
    if (!front()) return false;
    if (menu) {
      focusKey = menu;
      menu = '';
      draw();
    } else actions.close();
    return true;
  }

  function openMenu(kind) {
    menu = kind;
    revealSelection = kind !== 'Rules';
    focusKey = kind === 'Rules' ? 'Back' : 'Option-' + (kind === 'Host' ? state.art.skillId : source().skillId);
    draw();
  }

  function source() {
    const sources = state.sources;
    return sources.find(row => row.skillId === (sourceId ?? state.art.skillId)) || sources[0];
  }

  function choose(item) {
    const host = menu === 'Host';
    focusKey = menu;
    menu = '';
    if (host && item.skillId !== state.art.skillId) {
      tab = 'installed';
      sourceId = expanded = null;
      actions.select(item.skillId);
    } else {
      if (!host) sourceId = item.skillId;
      draw();
    }
  }

  function picker() {
    const host = menu === 'Host', selected = host ? state.art.skillId : source().skillId;
    for (const item of host ? state.saved.arts : state.sources) {
      const active = item.skillId === selected;
      button(content, 'Option-' + item.skillId, (active ? '✓　' : '') + item.name,
        content.width, 66, 0, () => choose(item), false, active);
      divider(content);
    }
  }

  function summary(art) {
    const width = content.width, row = box(content, 'Summary', width, 72);
    button(row, 'Host', '承装内功　' + art.name, width * .6, 68, -width * .2, () => openMenu('Host'), state.busy);
    label(row, 'Score', '融合总分　' + art.total + ' / ' + art.limit, width * .39, 28, 64, cc.Label.HorizontalAlign.RIGHT).x = width * .3;
    label(content, 'Capacity', '已拆自带 ' + art.removed.length + ' / 2　　外来词条 ' + art.foreignCount + ' / ' +
      art.foreignCapacity + '　　数量加分 +' + art.countBonus, width, 23, null, cc.Label.HorizontalAlign.CENTER);
    if (art.reverseBonus) label(content, 'ReverseMatch', '触发武学词条匹配　+' + art.reverseBonus + ' 分', width, 23, null, cc.Label.HorizontalAlign.CENTER);
    const tabs = box(content, 'Tabs', width, 66);
    for (const [key, text, x] of [['installed', '已承装　' + art.entries.length, -width / 4], ['available', '可添加', width / 4]]) {
      button(tabs, key, text, width / 2 - 12, 62, x, () => {
        if (tab !== key) { tab = key; draw(); }
      }, false, tab === key);
    }
    divider(content);
  }

  function traitRow(id, name, detail) {
    const width = content.width, aside = 132;
    const row = box(content, 'Trait-' + id, width, 84);
    const copy = column(row, 'Copy', width - aside - 18, 2);
    copy.x = -aside / 2;
    label(copy, 'Name', name, copy.width, 28);
    label(copy, 'Detail', detail, copy.width, 22);
    copy.on(cc.Node.EventType.SIZE_CHANGED, () => { row.height = Math.max(84, copy.height + 14); });
    return row;
  }

  function matchLabel(trait) {
    if (trait.counted === false) return trait.overridden ? '已取更高匹配 · 不计数' : '未匹配 · 不计数';
    return trait.overridden ? '匹配已覆盖' : trait.matched === false ? '未匹配' : '';
  }

  function installed(art, blocked) {
    const sources = new Map();
    for (const source of state.sources)
      for (const trait of source.traits) sources.set(trait.id, source.name);
    art.entries.forEach((entry, i) => {
      const origin = entry.foreign ? (entry.native ? '外来本底' : '外来词条') : (entry.native ? '本门本底' : '本门自带');
      const detail = [origin, sources.get(entry.id), matchLabel(entry)].filter(Boolean).join(' · ');
      const row = traitRow(entry.id, entry.name, detail);
      label(row, 'Points', entry.score + ' 分', 120, 28, 64, cc.Label.HorizontalAlign.RIGHT).x = row.width / 2 - 66;
      bind(row, () => { expanded = expanded === entry.id ? null : entry.id; draw(); });
      if (expanded === entry.id) {
        const bar = box(content, 'Order', content.width, 66), ids = art.selected;
        const width = Math.min(128, (bar.width - 32) / 3);
        function move(offset) {
          const next = [...ids];
          [next[i], next[i + offset]] = [next[i + offset], next[i]];
          actions.change(next);
        }
        button(bar, 'Up', '上移', width, 60, -width - 16, () => move(-1), blocked || i === 0);
        button(bar, 'Down', '下移', width, 60, 0, () => move(1), blocked || i === ids.length - 1);
        if (!entry.locked) button(bar, 'Remove', '移除', width, 60, width + 16,
          () => actions.change(ids.filter(id => id !== entry.id)), blocked || (!entry.foreign && art.removed.length >= 2));
      }
      divider(content);
    });
    if (!art.entries.length) label(content, 'Empty', '尚未承装词条', content.width, 28);
  }

  function available(art, blocked) {
    if (art.note) return;
    const donor = source();
    button(content, 'Source', '词条来源　' + donor.name, content.width, 66, 0, () => openMenu('Source'), state.busy);
    const candidates = donor.traits.filter(trait => !art.selected.includes(trait.id) && (!trait.locked || donor.skillId === art.skillId));
    for (const trait of candidates) {
      const quote = art.additions[trait.id];
      const base = trait.base === trait.matchedScore ? trait.base : trait.base + ' 或 ' + trait.matchedScore;
      const detail = [trait.native ? '本底词条' : '普通词条', matchLabel(quote)].filter(Boolean).join(' · ') +
        '\n基础 ' + base + ' 分　承装 ' + quote.score + ' 分（本次 ' + (quote.delta > 0 ? '+' : '') + quote.delta + ' 分）';
      const row = traitRow(trait.id, trait.name, detail);
      button(row, 'Add-' + trait.id, '添加', 124, 60, row.width / 2 - 64,
        () => actions.change([...art.selected, trait.id]), blocked || art.foreignCount >= art.foreignCapacity);
      divider(content);
    }
    if (!candidates.length) label(content, 'Empty', '此内功没有可添加的词条', content.width, 28);
  }

  function reveal(node) {
    if (!node?.isChildOf(content)) return;
    const view = content.parent;
    const center = view.convertToNodeSpaceAR(node.convertToWorldSpaceAR(cc.v2(0, 0))).y;
    const top = center + node.height / 2 - view.height / 2;
    const bottom = center - node.height / 2 + view.height / 2;
    const delta = top > 0 ? top : Math.min(0, bottom);
    if (delta) scroll.scrollToOffset(cc.v2(0, scroll.getScrollOffset().y - delta));
  }

  function clearFocus() {
    if (focusOutline) remove(focusOutline);
    focusOutline = null;
  }

  function focus(node) {
    clearFocus();
    focusKey = node.name;
    reveal(node);
    focusOutline = box(node, 'KeyboardFocus', node.width, node.height);
    const outline = focusOutline.addComponent(cc.Graphics);
    outline.strokeColor = cc.Color.BLACK;
    outline.lineWidth = 2;
    outline.rect(3 - node.width / 2, 3 - node.height / 2, node.width - 6, node.height - 6);
    outline.stroke();
  }

  function keydown(event) {
    if (!front() || event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key;
    let nodes = [...controls.values()];
    if ((menu === 'Host' || menu === 'Source') && ['Home', 'End', 'ArrowUp', 'ArrowDown'].includes(key))
      nodes = nodes.filter(node => node.name.startsWith('Option-'));
    const i = nodes.findIndex(node => node.name === focusKey);
    if (key === 'Escape') back();
    else if (key === 'PageUp' || key === 'PageDown') {
      const pageHeight = scroll.content.parent.height;
      scroll.scrollToOffset(cc.v2(0, scroll.getScrollOffset().y + (key === 'PageDown' ? pageHeight : -pageHeight)));
    } else if (menu === 'Rules' && (key === 'Home' || key === 'End')) {
      if (key === 'Home') scroll.scrollToTop();
      else scroll.scrollToBottom();
    } else if (key === 'Enter' || key === ' ') nodes[i]?.emit('click');
    else if (nodes.length && ['Tab', 'Home', 'End', 'ArrowUp', 'ArrowDown'].includes(key)) {
      const step = key === 'ArrowUp' || (key === 'Tab' && event.shiftKey) ? -1 : 1;
      let next = (i + step + nodes.length) % nodes.length;
      if (key === 'Home') next = 0;
      if (key === 'End') next = nodes.length - 1;
      focus(nodes[next]);
    } else return;
    event.preventDefault();
    event.stopPropagation();
  }

  function draw() {
    if (!state) return;
    if (scroll && !afterDraw) offsets.set(viewKey, scroll.getScrollOffset().y);
    if (afterDraw) cc.director.off(cc.Director.EVENT_AFTER_DRAW, afterDraw);
    const keyboardFocus = !!focusOutline;
    if (surface) remove(surface);
    focusOutline = null;
    controls.clear();
    const w = root.width, h = root.height, width = w - 36;
    const header = Math.min(82, h * .16), footer = menu ? 0 : Math.min(90, h * .19);
    surface = box(root, 'Page', w, h);
    const head = box(surface, 'Header', width, header, 0, (h - header) / 2);
    const titles = {Host:'选择承装内功', Source:'选择词条来源', Rules:'融合规则'};
    label(head, 'Title', titles[menu] || '内功融合', width - 160, 36, header, cc.Label.HorizontalAlign.CENTER);
    function icon(name, image, x, click) {
      const control = box(head, name, 76, header, x);
      const size = Math.min(header - 8, 60);
      sprite(box(control, 'Icon', size, size), image);
      bind(control, click);
    }
    icon('Back', backIcon, (76 - width) / 2, back);
    if (!menu) icon('Rules', helpIcon, (width - 76) / 2, () => openMenu('Rules'));

    const body = box(surface, 'Body', width, h - header - footer, 0, (footer - header) / 2);
    const viewport = box(body, 'Viewport', width, body.height);
    viewport.addComponent(cc.Mask);
    content = column(viewport, 'Content', width);
    content.anchorY = 1;
    content.y = viewport.height / 2;
    scroll = body.addComponent(cc.ScrollView);
    scroll.horizontal = false;
    scroll.elastic = false;
    scroll.content = content;

    const {art, busy, dirty} = state;
    const blocked = busy || state.needsRefresh || !!art?.note;
    viewKey = menu || [art?.skillId, tab, tab === 'available' && sourceId].join('/');
    if (menu === 'Rules') {
      for (const [title, text] of rules) {
        label(content, 'Heading', title, width - 16, 30);
        label(content, 'Paragraph', text, width - 16, 25, null, cc.Label.HorizontalAlign.LEFT, 30);
        divider(content);
      }
    } else if (menu) picker();
    else {
      if (art) summary(art);
      const status = state.message || (busy ? '正在同步…' : dirty ? '方案未保存' : '');
      if (status) label(content, 'Status', status, width, 24);
      if (art?.overLimit || art?.note) label(content, 'Warning', art.note || art.message, width, 25);
      if (art) {
        if (tab === 'installed') installed(art, blocked);
        else available(art, blocked);
      } else if (state.saved) label(content, 'Empty', '尚未习得可融合的内功', width, 28);
      const foot = box(surface, 'Footer', width, footer, 0, (footer - h) / 2);
      sprite(box(foot, 'Divider', width, 7, 0, (footer - 7) / 2), line);
      const bw = Math.min(220, width * .45), bh = Math.min(66, footer - 12);
      button(foot, 'Refresh', '刷新', bw, bh, art ? -width / 4 : 0, actions.refresh, busy);
      if (art) button(foot, 'Save', '保存方案', bw, bh, width / 4, actions.save, !dirty || blocked);
    }
    // Wrapped Cocos labels publish their measured height during the draw.
    // Update inner columns before the scroll content, then restore its offset.
    afterDraw = () => {
      afterDraw = null;
      for (const layout of content.getComponentsInChildren(cc.Layout).reverse()) layout.updateLayout();
      scroll.scrollToOffset(cc.v2(0, Math.max(0, Math.min(offsets.get(viewKey) || 0, scroll.getMaxScrollOffset().y))));
      const control = controls.get(focusKey);
      if (control && keyboardFocus) focus(control);
      else if (menu && revealSelection) reveal(control);
      revealSelection = false;
    };
    cc.director.once(cc.Director.EVENT_AFTER_DRAW, afterDraw);
  }

  root.on(cc.Node.EventType.SIZE_CHANGED, draw);
  root.on(cc.Node.EventType.TOUCH_START, clearFocus, root, true);
  root.on(cc.Node.EventType.MOUSE_WHEEL, clearFocus, root, true);
  window.addEventListener('keydown', keydown, true);
  return {
    render(p) {
      state = p;
      if (p.busy || !p.art) menu = '';
      draw();
    },
    back,
    destroy() {
      state = null;
      window.removeEventListener('keydown', keydown, true);
      if (afterDraw) cc.director.off(cc.Director.EVENT_AFTER_DRAW, afterDraw);
      root.off(cc.Node.EventType.SIZE_CHANGED, draw);
      remove(root);
    }
  };
}

// Compare independent drawings. Never superimpose geometry from another source.
(() => {
  'use strict';
  const openButton = document.getElementById('reviewOpen');
  const dialog = document.createElement('dialog');
  dialog.id = 'reviewDialog';
  dialog.setAttribute('aria-labelledby', 'reviewHeading');
  dialog.innerHTML =
    '<header><h2 id="reviewHeading">现场核对</h2><button type="button" autofocus id="reviewClose">关闭</button></header>' +
    '<div class="review-body">' +
      '<div id="reviewTopics" role="group" aria-label="核对主题"></div>' +
      '<div id="reviewPairs" role="group" aria-label="对照内容"></div>' +
      '<div class="review-text" aria-live="polite"><p id="reviewFinding"></p><p id="reviewQuestion"></p></div>' +
      '<div class="review-toolbar"><label><input type="checkbox" id="reviewMark" checked> 标出选区</label>' +
        '<span>各图比例独立，轮廓与通行以现场为准。</span></div>' +
      '<div id="reviewViews"></div><div id="reviewEvidence"></div>' +
    '</div>';
  document.body.append(dialog);
  const byId = id => document.getElementById(id);
  const topicNav = byId('reviewTopics'), pairNav = byId('reviewPairs');
  const {topics} = SiteReview;
  let currentTopic = topics.find(topic => topic.id === 'buildings');
  let currentPair = currentTopic.pairs[0];

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function link(text, href) {
    const node = element('a', text);
    node.href = href;
    node.target = '_blank';
    node.rel = 'noopener';
    return node;
  }
  function button(label, action) {
    const node = element('button', label);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  }
  function svgNode(tag, attrs) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  }
  function drawing(view, building, floor, room) {
    const [width, height] = floor.imageSize || building.coordinateSystem.imageSize || [1164, 873];
    const frame = svgNode('svg', {viewBox: view.frame.join(' '), role: 'img', 'aria-label': view.title + '局部图'});
    const image = svgNode('image', {href: encodeURI(floor.sourceImageFull), width, height,
      preserveAspectRatio: floor.sourceTransform ? 'none' : 'xMidYMid meet'});
    const mark = svgNode('path', {d: SiteGeometry.pathData(room), 'fill-rule':'evenodd', 'vector-effect':'non-scaling-stroke'});
    frame.append(image, mark);
    const opening = view.openingId && Array.isArray(floor.openings) ? floor.openings.find(item => item.id === view.openingId) : null;
    if (opening) {
      frame.append(svgNode('line', {x1:opening.a[0], y1:opening.a[1], x2:opening.b[0], y2:opening.b[1],
        'vector-effect':'non-scaling-stroke'}));
    }
    return frame;
  }
  function locate(target) {
    const {dataset, buildingId, floorKey, spaceId} = target;
    const key = JSON.stringify([dataset, buildingId, floorKey, spaceId]);
    dialog.close();
    if (CampusLookupIntegration.navigate({...target, key, kind: 'space'})) byId('browseFocus').click();
  }
  function panel(view) {
    const {dataset, buildingId, floorKey, spaceId} = view.target;
    const building = DATASETS[dataset].buildings.find(b => b.id === buildingId);
    const floor = building.floors.find(f => String(dataset === 'scheme2' ? f.sourceLevel : f.id) === floorKey);
    const room = floor.rooms.find(r => r.id === spaceId);
    const info = SiteReview.floorInfo(buildingId, floorKey);
    const source = dataset === 'scheme2' ? '方案二旧图 · 第 ' + floor.sourcePage + ' 页' :
      (info?.source || (building.isCampus ? '校园总图 · 方案三参考' : '原站资料 · ' + floor.id));
    const card = element('section', '', 'review-view');
    const head = element('div', '', 'review-caption');
    head.append(element('span', source), element('h3', view.title));
    const actions = element('div', '', 'review-actions');
    const params = new URLSearchParams({dataset, building: buildingId, floor: floorKey, space: spaceId, review: currentTopic.id});
    const field = link('记录观察', 'field.html#' + params);
    const full = link('查看原图', floor.sourceImageFull);
    const jump = button('地图定位', () => locate(view.target));
    for (const action of [jump, field, full]) action.setAttribute('aria-label', action.textContent + ' · ' + view.title + ' · ' + source);
    actions.append(jump, field, full);
    card.append(head, drawing(view, building, floor, room), actions);
    return card;
  }
  function selectPair(pair) {
    currentPair = pair;
    [...pairNav.children].forEach((btn, i) => btn.setAttribute('aria-pressed', currentTopic.pairs[i] === pair));
    byId('reviewFinding').textContent = pair.finding;
    byId('reviewQuestion').textContent = pair.question;
    byId('reviewViews').replaceChildren(...pair.views.map(panel));
    const evidence = byId('reviewEvidence');
    evidence.replaceChildren();
    if (pair.evidence) evidence.append(link(pair.evidence[1], pair.evidence[0]));
    const site = pair.views.find(view => view.target.dataset === 'legacy' && view.target.buildingId === 'legacy-campus');
    if (site && window.CampusImagery) {
      const drawing = button('原图叠加 · ' + site.title, () => {
        locate(site.target);
        window.CampusImagery.inspectDrawing(site.target.spaceId);
      });
      drawing.id = 'reviewDrawing';
      const compare = button('影像对照 · ' + site.title, () => {
        locate(site.target);
        window.CampusImagery.compareSite(site.target.spaceId);
      });
      compare.id = 'reviewImagery';
      evidence.append(drawing, compare);
    }
    if (pair.views.some(view => view.openingId)) evidence.append(element('span', '橙线标出图纸上的开口，实际通行待核。'));
  }
  function selectTopic(topic, pair = topic.pairs[0]) {
    currentTopic = topic;
    [...topicNav.children].forEach((btn, i) => btn.setAttribute('aria-pressed', topics[i] === topic));
    pairNav.replaceChildren(...topic.pairs.map(item => button(item.label, () => selectPair(item))));
    selectPair(pair);
  }
  for (const topic of topics) {
    const control = button(topic.title, () => selectTopic(topic));
    control.dataset.topic = topic.id;
    topicNav.append(control);
  }
  function show(topic, pair) {
    selectTopic(topic, pair);
    dialog.showModal();
    dialog.querySelector('.review-body').scrollTop = 0;
  }
  openButton.addEventListener('click', () => {
    const target = {dataset: activeDataset, buildingId: MODEL.buildings[curB].id, spaceId: selId,
      floorKey: String(activeDataset === 'scheme2' ? curData().sourceLevel : curData().id)};
    const match = SiteReview.find(target);
    show(match?.topic || currentTopic, match?.pair || currentPair);
  });
  byId('reviewClose').addEventListener('click', () => dialog.close());
  byId('reviewMark').addEventListener('change', e => dialog.classList.toggle('review-plain', !e.target.checked));
  const query = new URLSearchParams(location.search);
  const topic = topics.find(item => item.id === query.get('review'));
  if (topic) {
    show(topic, topic.pairs[Number(query.get('pair')) - 1]);
    dialog.addEventListener('close', () => {
      const url = new URL(location.href);
      url.searchParams.delete('review');
      url.searchParams.delete('pair');
      history.replaceState(history.state, '', url);
    }, {once:true});
  }
})();

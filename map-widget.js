(() => {
  'use strict';

  const dependencies = [
    'https://cdn.jsdelivr.net/npm/d3@7.9.0/dist/d3.min.js',
    'https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/dist/topojson-client.min.js'
  ];
  const geometryUrl = 'https://cdn.jsdelivr.net/gh/prokopenkoad42-creator/karta-rossii@ea0c39727c406603402ce35121cc5f52dcdc9e3a/data/regions.topojson';
  const money = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 });
  const root = document.createElement('main');
  root.className = 'sales-map';
  document.body.append(root);

  const css = document.createElement('style');
  css.textContent = `
    body{margin:0;background:#fff;color:#15243a;font:14px/1.5 system-ui,sans-serif}
    .sales-map{padding:16px 18px;max-width:1150px;margin:auto}
    .sales-map h1,.sales-map h2,.sales-map p{margin:0}
    .sales-map h1{font-size:20px;line-height:1.2}
    .sales-map h2{font-size:17px;margin:12px 0 6px}
    .sales-map .summary,.sales-map .empty{margin:6px 0;color:#4c617b}
    .sales-map svg{display:block;width:100%;max-height:360px;background:#f4f8fd;border-radius:10px}
    .sales-map path{stroke:#f8fbff;stroke-width:.55;vector-effect:non-scaling-stroke}
    .sales-map path[data-active="true"]{cursor:pointer}
    .sales-map path[data-active="true"]:is(:hover,:focus-visible){stroke:#122f56;stroke-width:2;outline:none}
    .sales-map table{width:100%;border-collapse:collapse;text-align:left;margin-top:8px}
    .sales-map th,.sales-map td{padding:5px 8px;border-bottom:1px solid #dde5ef}
    .sales-map th{background:#f4f8fd}
    .sales-map td:nth-child(n+2),.sales-map th:nth-child(n+2){text-align:right}
    .sales-map button{cursor:pointer;font:inherit;color:#174578;background:none;border:0;padding:0;text-align:left;text-decoration:underline}
    .sales-map .legend{font-size:12px;color:#4c617b;margin:6px 0}
    .sales-map .legend span{display:inline-block;width:48px;height:8px;background:linear-gradient(90deg,#86b7df,#145395);border-radius:3px}
    .sales-map .error{background:#fff0ef;color:#8b201a;padding:10px;border-radius:8px}
  `;
  document.head.append(css);

  function add(parent, tag, text, className) {
    const el = document.createElement(tag);
    el.textContent = text;
    if (className) el.className = className;
    parent.append(el);
    return el;
  }

  function loadScript(url) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url;
      script.crossOrigin = 'anonymous';
      script.onload = resolve;
      script.onerror = () => reject(new Error('Не загрузилась библиотека карты'));
      document.head.append(script);
    });
  }

  function fold(rows) {
    return rows.reduce((total, row) => ({
      count: total.count + row.count,
      revenue: total.revenue + row.revenue,
      margin: total.margin + row.margin
    }), { count: 0, revenue: 0, margin: 0 });
  }

  function parseReport() {
    const packet = document.getElementById('map-report');
    if (!packet) throw new Error('Отсутствует пакет отчёта');
    const report = JSON.parse(packet.textContent);
    if (report.schema !== 1 || !Array.isArray(report.rows) ||
        !report.rows.every(row => Array.isArray(row) && row.length === 7 &&
          row.slice(0, 4).every(value => typeof value === 'string' && value.trim()) &&
          row.slice(4).every(Number.isSafeInteger) && row[4] > 0)) {
      throw new Error('Получен неполный пакет отчёта');
    }
    const rows = report.rows.map(([region, type, client, item, count, revenue, margin]) =>
      ({ region, type, client, item, count, revenue, margin }));
    const total = fold(rows);
    if (total.count !== report.count || total.revenue !== report.revenue || total.margin !== report.margin ||
        new Set(rows.map(row => row.region)).size !== report.regions) {
      throw new Error('Пакет не прошёл сверку с итогами отчёта');
    }
    return { rows, total, version: report.version };
  }

  function showDetail(panel, region, rows, breadcrumb = []) {
    panel.replaceChildren();
    const levels = [
      ['type', 'Тип покупателя'],
      ['client', 'Покупатель'],
      ['item', 'Номенклатура']
    ];
    add(panel, 'h2', [region, ...breadcrumb].join(' / '));
    if (breadcrumb.length > 0) {
      add(panel, 'button', 'Назад').addEventListener('click', () =>
        showDetail(panel, region, rows, breadcrumb.slice(0, -1)));
    }
    const matching = rows.filter(row =>
      breadcrumb.every((value, i) => row[levels[i][0]] === value));
    const total = fold(matching);
    add(panel, 'p', `Выручка ${money.format(total.revenue / 100)} · Маржа ${money.format(total.margin / 100)} · Строк продаж ${total.count}`, 'summary');
    const level = levels[breadcrumb.length];
    if (!level) return;
    const [field, label] = level;
    const groups = d3.group(matching, row => row[field]);
    const summary = Array.from(groups, ([name, memberRows]) => [name, fold(memberRows)])
      .sort((a, b) => b[1].revenue - a[1].revenue);
    const table = add(panel, 'table', '');
    const head = table.createTHead().insertRow();
    for (const title of [label, 'Выручка', 'Маржа', 'Строки']) add(head, 'th', title);
    const body = table.createTBody();
    for (const [name, values] of summary) {
      const line = body.insertRow();
      add(line.insertCell(), 'button', name).addEventListener('click', () =>
        showDetail(panel, region, rows, [...breadcrumb, name]));
      line.insertCell().textContent = money.format(values.revenue / 100);
      line.insertCell().textContent = money.format(values.margin / 100);
      line.insertCell().textContent = String(values.count);
    }
  }

  async function render() {
    const report = parseReport();
    add(root, 'h1', 'Карта продаж');
    add(root, 'p', `Версия ${report.version} · Строк продаж ${report.total.count} · Выручка ${money.format(report.total.revenue / 100)}`, 'summary');
    await Promise.all(dependencies.map(loadScript));
    const response = await fetch(geometryUrl, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok) throw new Error(`Контуры регионов недоступны (HTTP ${response.status})`);
    const topology = await response.json();
    const shapes = topojson.feature(topology, topology.objects.ru89);
    const normalize = name => name.toLocaleLowerCase('ru').trim().replaceAll('ё', 'е');
    const regionNames = new Map();
    for (const feature of shapes.features) {
      for (const name of [feature.properties.name, feature.properties.name_full]) {
        if (name) regionNames.set(normalize(name), feature.id);
      }
    }
    const regions = new Map();
    for (const [name, sales] of d3.group(report.rows, row => row.region)) {
      const id = regionNames.get(normalize(name));
      if (!id) throw new Error(`Регион из отчёта отсутствует в геометрии: ${name}`);
      regions.set(id, { name, sales, totals: fold(sales) });
    }

    const color = d3.scaleLinear().domain([0, d3.max(regions.values(), r => r.totals.revenue) || 1])
      .range(['#86b7df', '#145395']).clamp(true);
    const width = 870;
    const height = 430;
    const projection = d3.geoConicConformal().parallels([50, 70]).rotate([-100, 0]).center([0, 60])
      .fitExtent([[12, 8], [width - 12, height - 8]], shapes);
    const path = d3.geoPath(projection);
    const svg = d3.select(root).append('svg').attr('viewBox', `0 0 ${width} ${height}`)
      .attr('aria-label', 'Регионы на карте продаж');
    const legend = document.createElement('div');
    legend.className = 'legend';
    legend.append(document.createElement('span'), ' Выручка выше → цвет темнее');
    if (regions.size) root.append(legend);
    const panel = add(root, 'section', '');
    panel.setAttribute('aria-live', 'polite');
    add(panel, 'p', regions.size ? 'Выберите выделенный регион.' : 'В отчёте нет данных о продажах.', 'empty');
    for (const feature of shapes.features) {
      const region = regions.get(feature.id);
      const regionPath = svg.append('path').attr('d', path(feature))
        .attr('data-region', feature.id).attr('data-active', Boolean(region))
        .attr('fill', region ? color(region.totals.revenue) : '#dce4ee');
      regionPath.append('title').text(region ? `${region.name} · ${money.format(region.totals.revenue / 100)}` : feature.properties.name);
      if (!region) {
        regionPath.attr('aria-disabled', 'true');
        continue;
      }
      const open = () => showDetail(panel, region.name, region.sales);
      regionPath.attr('role', 'button').attr('tabindex', 0).attr('aria-label', region.name)
        .on('click', open)
        .on('keydown', event => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          open();
        });
    }
  }

  render().catch(error => {
    root.replaceChildren();
    add(root, 'p', `Карта недоступна. ${error.message}`, 'error');
  });
})();


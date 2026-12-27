let liveCharts = [];

let mounted = false;

function readData(){
  const el = document.getElementById('xj-data');
  if(!el) return null;
  try { return JSON.parse(el.textContent); } catch(e){ return null; }
}

function focusMovements(p){
  if(Array.isArray(p.focus) && p.focus.length){
    const picked = p.focus.map(name => p.movements.find(mv => mv.name === name)).filter(Boolean);
    if(picked.length) return picked;
  }
  return p.movements.slice(0,4);
}

function loadEcharts(){
  if(window.echarts) return Promise.resolve(window.echarts);
  if(window.__xjEchartsPromise) return window.__xjEchartsPromise;
  window.__xjEchartsPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/echarts@5.5.0/dist/echarts.min.js';
    s.async = true;
    s.onload = () => resolve(window.echarts);
    s.onerror = () => reject(new Error('echarts load failed'));
    document.head.appendChild(s);
  });
  return window.__xjEchartsPromise;
}


export function bootReport(){
  const root = document.getElementById('xunji');
  if(!root || root.dataset.ready === '1') return;
  const DATA = readData();
  if(!DATA) return;
  root.dataset.ready = '1';
  const $ = id => document.getElementById(id);
  const PAL = ['#2563eb','#16a34a','#d97706','#7c3aed','#e11d48','#0891b2','#db2777','#65a30d','#c2410c','#4f46e5'];
  const PAL_DARK = ['#60a5fa','#4ade80','#fbbf24','#a78bfa','#fb7185','#22d3ee','#f472b6','#a3e635','#fb923c','#818cf8'];
  const charts = liveCharts;
  const dark = () => document.documentElement.classList.contains('dark');
  const palette = () => dark() ? PAL_DARK : PAL;
  const TH = () => dark()
    ? {axis:'#94a3b8', split:'rgba(148,163,184,.18)', tipBg:'#1f2937', tipTx:'#e5e7eb', tipBorder:'rgba(148,163,184,.32)'}
    : {axis:'#94a3b8', split:'rgba(15,23,42,.08)', tipBg:'#ffffff', tipTx:'#0f172a', tipBorder:'rgba(15,23,42,.12)'};
  const tip = () => { const t = TH(); return {backgroundColor:t.tipBg, borderColor:t.tipBorder, textStyle:{color:t.tipTx, fontSize:11}}; };
  const ax = () => { const t = TH(); return {type:'value', axisLabel:{color:t.axis, fontSize:9},
    axisLine:{lineStyle:{color:t.split}}, splitLine:{lineStyle:{color:t.split}}}; };

  function mk(el, opt){ if(!el || !window.echarts) return; const c = echarts.init(el); c.setOption(opt); charts.push(c); }
  function disposeAll(){ charts.forEach(c => { try{ c.dispose(); }catch(e){} }); charts.length = 0; }

  /* ---------- 一次性结构 ---------- */
  function markup(){
    const m = DATA.meta;
    const metaEl = $('xj-meta');
    if(metaEl) metaEl.innerHTML = '<span>数据区间 ' + m.start + ' ~ ' + m.end + '</span>'
      + '<span>' + m.days + ' 个训练日 / ' + m.trains + ' 条记录</span>'
      + '<span>只统计近 ' + m.recentMonths + ' 个月还在练的动作：纳入 ' + m.movs + ' 个，剔除 ' + m.dropped + ' 个</span>';

    const kpi = $('xj-kpis');
    if(kpi) kpi.innerHTML = [
      ['训练天数', m.days, ''], ['有效组数', m.sets, ''], ['累计容量', m.ton, ' 吨'],
      ['纳入动作', m.movs, ''], ['停滞最久', DATA.worst.stale, ' 月']
    ].map(r => '<div class="kpi"><b>' + r[1] + '<span>' + r[2] + '</span></b><span>' + r[0] + '</span></div>').join('');

    const note = $('xj-note');
    if(note) note.innerHTML = '<div><b>' + DATA.parts[0].title + '</b> 与 <b>' + DATA.parts[1].title
      + '</b> 是训练重心。按部位拆开后，每个动作的最大做组重量与停滞月数可单独对照；'
      + '表格里的「停滞」= 距上次刷新最高重量的月数。</div>';

    const partsBox = $('xj-parts');
    if(partsBox){
      partsBox.innerHTML = DATA.parts.map(p => {
        const focus = focusMovements(p);
        const focusNames = new Set(focus.map(mv => mv.name));
        const minis = focus.map(mv =>
          '<div class="mini"><div class="t"><span>' + mv.name + '</span><b>' + mv.maxW + 'kg×' + mv.maxR + '</b></div>'
          + '<div class="c" data-mini="' + p.id + ':' + mv.name + '"></div></div>').join('');
        const rows = p.movements.map(mv => {
          const cls = mv.stale >= 8 ? 'r' : mv.stale >= 4 ? 'a' : 'g';
          const focusTag = focusNames.has(mv.name) ? ' <span class="tag f">重点</span>' : '';
          return '<tr><td><b>' + mv.name + '</b>' + focusTag + '</td><td>' + mv.group + '</td><td>' + mv.days + '</td><td>' + mv.sets + '</td>'
            + '<td>' + mv.ton + '</td><td>' + mv.maxW + '×' + mv.maxR + '</td><td>' + mv.bestDate + '</td>'
            + '<td><span class="tag ' + cls + '">' + mv.stale + '月</span></td>'
            + '<td>' + (mv.paused ? '<span class="tag r">停练 ' + mv.lastStale + ' 月</span>' : mv.lastDate) + '</td>'
            + '<td>' + mv.mid + '%</td><td>' + mv.rest + 's</td></tr>';
        }).join('');
        return '<section><h2 id="p-' + p.id + '">' + p.title + '<span class="cnt">' + p.movements.length + ' 个动作 · ' + p.days + ' 天</span></h2>'
          + '<p class="sub">' + p.sub + '</p>'
          + '<div class="focus-row"><span class="focus-k">重点关注</span>' + focus.map(mv =>
            '<span class="focus-chip"><b>' + mv.name + '</b><span>' + mv.maxW + 'kg×' + mv.maxR + '</span></span>').join('') + '</div>'
          + '<div class="mini-grid">' + minis + '</div>'
          + '<div class="tw"><table><thead><tr><th>动作</th><th>分组</th><th>天</th><th>组</th><th>吨</th><th>最大做组</th>'
          + '<th>达成日</th><th>停滞</th><th>最近</th><th>6–8次</th><th>休息</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
          + '<div class="insight">' + p.insight + '</div>'
          + '<ul class="tips">' + p.advice.map(t => '<li>' + t + '</li>').join('') + '</ul></section>';
      }).join('');
    }

    const tb = $('xj-all');
    if(tb) tb.innerHTML = DATA.all.map(mv => {
      const cls = mv.stale >= 8 ? 'r' : mv.stale >= 4 ? 'a' : 'g';
      return '<tr><td><b>' + mv.name + '</b></td><td>' + mv.part + '</td><td>' + mv.days + '</td><td>' + mv.sets + '</td>'
        + '<td>' + mv.ton + '</td><td>' + mv.maxW + 'kg×' + mv.maxR + '</td><td>' + mv.bestDate + '</td>'
        + '<td><span class="tag ' + cls + '">' + mv.stale + '月</span></td>'
        + '<td>' + (mv.paused ? '<span class="tag r">停练 ' + mv.lastStale + ' 月</span>' : mv.lastDate) + '</td></tr>';
    }).join('');

    const adv = $('xj-advice-list');
    if(adv) adv.innerHTML = DATA.advice.map(t => '<li>' + t + '</li>').join('');

    const foot = $('xj-foot');
    if(foot) foot.textContent = '口径：只统计已完成且重量>0 的组；「最大做组重量」= 该月完成组里最重的一次；'
      + '筛选口径：只保留近 ' + m.recentMonths + ' 个月（' + m.cutoff + ' 之后）至少练过 ' + m.windowDays + ' 天的动作，其余 ' + m.dropped + ' 个已剔除。'
      + '各部位「重点关注」优先展示常做的复合动作及高频辅助动作，其余动作仍保留在完整表格中。'
      + '数据来自训记 Open API，更新至 ' + m.end + '。';
  }

  /* ---------- 图表 ---------- */
  function chartsRender(){
    const t = TH();
    const rowsPart = DATA.parts.map(p => ({name:p.title, v:p.days}));
    mk($('xj-part'), { backgroundColor:'transparent', animationDuration:420,
      grid:{left:52,right:46,top:8,bottom:6},
      tooltip:Object.assign({trigger:'axis', axisPointer:{type:'shadow'},
        formatter: p => rowsPart[p[0].dataIndex].name + '<br>训练天数 ' + rowsPart[p[0].dataIndex].v}, tip()),
      xAxis:ax(),
      yAxis:{type:'category', data:rowsPart.map(r => r.name).reverse(),
        axisLabel:{color:t.axis, fontSize:11}, axisLine:{lineStyle:{color:t.split}}},
      series:[{type:'bar', data:rowsPart.map(r => r.v).reverse(), barWidth:12,
        itemStyle:{borderRadius:[0,6,6,0], color:new echarts.graphic.LinearGradient(0,0,1,0,
          [{offset:0,color:'#93c5fd'},{offset:1,color:'#2563eb'}])},
        label:{show:true, position:'right', color:t.axis, fontSize:10, formatter:'{c} 天'}}] });

    mk($('xj-month'), { backgroundColor:'transparent', color:['#2563eb','#f59e0b'],
      grid:{left:46,right:42,top:26,bottom:34},
      legend:{top:0, textStyle:{color:t.axis, fontSize:10}, itemWidth:12, itemHeight:7},
      tooltip:Object.assign({trigger:'axis'}, tip()),
      xAxis:{type:'category', data:DATA.months, axisLabel:{color:t.axis, fontSize:9, rotate:50},
        axisLine:{lineStyle:{color:t.split}}},
      yAxis:[Object.assign({}, ax(), {name:'吨', nameTextStyle:{color:t.axis, fontSize:10}}),
             {type:'value', name:'次数', nameTextStyle:{color:t.axis, fontSize:10},
              axisLabel:{color:t.axis, fontSize:9}, splitLine:{show:false}}],
      series:[{name:'月容量(吨)', type:'bar', data:DATA.monthlyTon, barWidth:'52%',
        itemStyle:{borderRadius:[4,4,0,0], color:new echarts.graphic.LinearGradient(0,0,0,1,
          [{offset:0,color:'#3b82f6'},{offset:1,color:'#dbeafe'}])}},
        {name:'月度训练次数', type:'line', yAxisIndex:1, data:DATA.monthlySess, smooth:true, symbolSize:4,
          lineStyle:{width:2, color:'#f59e0b'}, itemStyle:{color:'#f59e0b'}}] });

    DATA.parts.forEach(p => {
      focusMovements(p).forEach(mv => {
        const el = document.querySelector('[data-mini="' + p.id + ':' + mv.name + '"]');
        if(!el) return;
        mk(el, { backgroundColor:'transparent', animationDuration:380,
          grid:{left:28,right:6,top:6,bottom:12},
          tooltip:Object.assign({trigger:'axis', valueFormatter:v => v==null ? '-' : v + ' kg'}, tip()),
          xAxis:{type:'category', data:DATA.months, axisLabel:{show:false}, axisLine:{lineStyle:{color:t.split}}},
          yAxis:{type:'value', axisLabel:{color:t.axis, fontSize:8}, splitLine:{lineStyle:{color:t.split}}},
          series:[{type:'line', data:mv.raw, connectNulls:true, smooth:true, symbolSize:2.5,
            lineStyle:{width:1.6, color:palette()[mv.colorIdx % PAL.length]},
            itemStyle:{color:palette()[mv.colorIdx % PAL.length]},
            areaStyle:{color:new echarts.graphic.LinearGradient(0,0,0,1,
              [{offset:0,color:'rgba(37,99,235,.16)'},{offset:1,color:'rgba(37,99,235,0)'}])},
            markPoint:{symbolSize:26, label:{fontSize:8, color:'#fff'}, data:[{type:'max'}]}}] });
      });
    });

    const h = DATA.heat;
    mk($('xj-heat'), { backgroundColor:'transparent',
      grid:{left:96,right:14,top:6,bottom:56},
      tooltip:Object.assign({formatter: p => h.names[p.value[1]] + '<br>' + h.months[p.value[0]]
        + '<br>当月最大重量 = 历史最大值 ' + p.value[2] + '%'}, tip()),
      xAxis:{type:'category', data:h.months, axisLabel:{color:t.axis, fontSize:9, rotate:55},
        axisLine:{lineStyle:{color:t.split}}},
      yAxis:{type:'category', data:h.names, axisLabel:{color:t.axis, fontSize:10},
        axisLine:{lineStyle:{color:t.split}}},
      visualMap:{min:70, max:100, calculable:false, orient:'horizontal', left:'center', bottom:0,
        textStyle:{color:t.axis, fontSize:9},
        inRange:{color: dark()
          ? ['#1e293b','#155e75','#0e7490','#22d3ee','#a3e635']
          : ['#eef2f7','#bfdbfe','#60a5fa','#2563eb','#1e40af']}},
      series:[{type:'heatmap', data:h.cells,
        itemStyle:{borderColor: dark() ? '#0f172a' : '#ffffff', borderWidth:1.2}}] });
  }

  function boot(){
    if(!$('xj-parts').innerHTML) markup();
    disposeAll();
    return loadEcharts().then(() => { chartsRender(); initThemeToc(); })
      .catch(() => { /* 图表加载失败时保留表格与结论 */ });
  }

  /* 唤醒主题自带的右侧目录（它默认只在文章页初始化） */
  function initThemeToc(){
    const toc = document.querySelector('table-of-contents');
    if(!toc || typeof toc.init !== 'function' || toc.__xjInited) return;
    toc.__xjInited = true;
    try { toc.init(); } catch(e) { console.warn('toc init failed', e); }
  }

  boot();

  requestAnimationFrame(() => setTimeout(initThemeToc, 120));


  let rt;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => charts.forEach(c => c.resize()), 150); });

  let lastDark = dark();
  new MutationObserver(() => {
    if(dark() === lastDark) return;
    lastDark = dark();
    setTimeout(() => { disposeAll(); chartsRender(); }, 80);
  }).observe(document.documentElement, {attributes:true, attributeFilter:['class']});
}


/* ---------- 全局事件（模块级只注册一次，兼容 Swup 站内跳转） ---------- */
if (!window.__xjBound) {
  window.__xjBound = true;

  const tryBoot = () => { if (document.getElementById('xunji')) bootReport(); };

  const syncToc = () => {
    const w = document.getElementById('toc-wrapper');
    if (!w) return;
    const bannerH = window.innerHeight * 0.35;
    const y = window.scrollY || document.documentElement.scrollTop || 0;
    if (y > bannerH) w.classList.remove('toc-hide');
    else w.classList.add('toc-hide');
  };

  ['page:view', 'swup:page:view'].forEach(ev => document.addEventListener(ev, () => {
    setTimeout(() => { tryBoot(); syncToc(); }, 60);
  }));

  const ob = new MutationObserver(() => { tryBoot(); });
  ob.observe(document.body, { childList: true, subtree: true });

  window.addEventListener('scroll', syncToc, { passive: true });

  tryBoot();
  syncToc();
}

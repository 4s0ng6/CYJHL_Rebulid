(function() {
  const A = Admin, { $, el } = A;
  const flagsForm = $('#module-form'), rulesForm = $('#fusion-rules');
  const rulesPath = '/api/admin/modules/fusion';
  const schedulePath = '/api/admin/modules/activities';
  const activityForm = $('#activity-form');
  // This switch applies at the next opening. It must not invalidate active
  // fights or force a reload of the martial-arts module configuration.
  const theftPath = '/api/admin/rogue/theft', toggleTheft = $('#toggle-theft');
  let theft;
  async function syncTheft(change=false) {
    const options=change?{method:'PATCH',data:{revision:theft.revision,enabled:!theft.enabled}}:{};
    try {
      theft=await A.api(theftPath,options);
      const badge=$('#theft-state');
      badge.textContent=theft.enabled?'全服测试中':'已关闭';
      badge.className=theft.enabled?'badge warn':'badge neutral';
      toggleTheft.hidden=false;
      toggleTheft.textContent=theft.enabled?'关闭测试':'开启测试';
      const caption=theft.mode==='tiers'?'2,000 / 3,000 / 4,000 两':'基础 / 追加 / 再加';
      $('#theft-summary').textContent='已保存 · '+caption+' · '+theft.rates.map(n=>n+'%').join(' / ')+
        '。切换后从下一场战斗生效，关闭时保留概率。';
      A.status('#theft-status',change?'已更新探云手测试开关。':'');
    } catch (error) {
      theft=null;
      $('#theft-state').textContent='请重新读取';
      $('#theft-summary').textContent='';
      toggleTheft.hidden=false;
      toggleTheft.textContent='重新读取';
      throw error;
    }
  }
  toggleTheft.onclick=()=>A.run(toggleTheft,'#theft-status',()=>syncTheft(!!theft));
  let schedule;
  function showActivity() {
    const row = schedule.entries.find(entry=>entry.id === Number($('#activity-id').value));
    $('#activity-start').value = AdminModel.toInput(row.start);
    $('#activity-days').value = (row.end-row.start+1)/86400000;
    $('#activity-enabled').checked = row.enabled;
    $('#activity-end').textContent = (row.open?'开放中':'当前未开放') + ' · 结束时间 ' + A.date(row.end);
  }
  async function loadActivities() {
    const selected = $('#activity-id').value;
    schedule = await A.api(schedulePath);
    A.options($('#activity-id'),schedule.entries.map(row=>({id:row.id,name:row.name+' · '+(row.open?'开放中':'未开放')})));
    if(selected) $('#activity-id').value = selected;
    showActivity();
  }
  $('#activity-id').onchange = showActivity;
  $('#activity-refresh').onclick = event=>A.run(event.currentTarget,'#activity-status',loadActivities);
  activityForm.onsubmit = event=>{
    event.preventDefault();
    A.run(event.submitter,'#activity-status',async()=>{
      const row = schedule.entries.find(entry=>entry.id === Number($('#activity-id').value));
      const start = $('#activity-start').value === AdminModel.toInput(row.start) ? row.start :
        AdminModel.fromInput($('#activity-start').value);
      const end = start + Math.round($('#activity-days').valueAsNumber*86400000) - 1;
      const data={revision:schedule.revision,changes:[{id:row.id,enabled:$('#activity-enabled').checked,start,end}]};
      const unlock = A.lock(activityForm);
      try { await A.api(schedulePath,{method:'PATCH',data}); await loadActivities(); A.status('#activity-status','排期已保存。'); }
      finally { unlock(); }
    });
  };
  let flags, editor;
  const edits = new Map();
  const catalogPath = '/api/admin/modules/catalog', packagePath = '/api/admin/modules/packages';
  let catalog;
  const filesPerPage = 30;
  let visibleFiles = filesPerPage;
  function renderFiles() {
    const host = $('#implementation-list');
    if (!catalog || !$('#implementation-panel').open) { host.replaceChildren(); return; }
    const query = $('#implementation-filter').value.trim().toLowerCase();
    const files = catalog.implementationFiles.filter(file=>file.toLowerCase().includes(query));
    const page = files.slice(0,visibleFiles);
    host.replaceChildren(...page.map(file=>el('li',{class:'file-name'},file)));
    $('#implementation-count').textContent = files.length ? '已显示 ' + page.length + ' / ' + files.length + ' 个文件' : '没有找到匹配的文件。';
    $('#implementation-more').hidden = page.length === files.length;
  }
  $('#implementation-panel').ontoggle = renderFiles;
  $('#implementation-filter').oninput = () => { visibleFiles = filesPerPage; renderFiles(); };
  $('#implementation-more').onclick = () => { visibleFiles += filesPerPage; renderFiles(); };

  function renderBuiltins() {
    if (!catalog) return;
    const query = $('#builtin-filter').value.trim().toLowerCase();
    const host = $('#builtin-list');
    host.replaceChildren();
    if (!$('#builtin-panel').open) return;
    for (const [title, rows] of [['内容契约',catalog.features],['共享规则',catalog.rules]]) {
      const visible = rows.filter(row => [row.id, row.name, row.group, ...(row.methods || []), ...(row.localMethods || []), ...(row.files || [])]
        .some(value => value?.toLowerCase().includes(query)));
      if (!visible.length) continue;
      host.append(el('h3',{},title + '（' + visible.length + '）'));
      for (const row of visible) {
        const detail = el('details',{class:'catalog-detail'});
        detail.append(el('summary',{},row.name ? row.name + ' · ' + row.id : row.id));
        detail.ontoggle = () => {
          if (!detail.open || detail.childElementCount > 1) return;
          if (row.sha256) return detail.append(el('p',{class:'help file-name'},'SHA-256 · ' + row.sha256));
          if (row.methods.length) detail.append(el('p',{class:'help'},'原版协议 · ' + row.methods.join('、')));
          if (row.localMethods.length) detail.append(el('p',{class:'help'},'扩展协议 · ' + row.localMethods.join('、')));
          for (const file of row.files) detail.append(el('div',{class:'help file-name'},file));
        };
        host.append(detail);
      }
    }
    if (!host.children.length) A.empty(host,'没有找到匹配的契约或规则文件。');
  }
  function renderPackages(data) {
    Object.assign(catalog, data);
    const host = $('#package-list');
    host.replaceChildren();
    if (!data.packages.length) return A.empty(host,'尚未安装外部模块。');
    for (const mod of data.packages) {
      const article = el('article',{class:'notice-card','data-module':mod.id});
      const heading = el('div',{class:'row spread'});
      heading.append(el('h3',{},mod.name),el('span',{class:'badge'},mod.retired?'功能已移除':mod.enabled?'已启用':'已禁用'));
      article.append(heading,el('p',{class:'file-name'},mod.id + ' · v' + mod.version + ' · API ' + mod.apiVersion));
      if (mod.description) article.append(el('p',{},mod.description));
      const digest = el('details');
      digest.append(el('summary',{},'查看 ZIP 校验值'),el('p',{class:'help file-name'},mod.sha256));
      const actions = el('div',{class:'row section-gap'});
      const url = packagePath + '/' + encodeURIComponent(mod.id);
      if (!mod.retired) {
        const toggle = el('button',{class:'secondary small',type:'button'},mod.enabled?'禁用':'启用');
        toggle.onclick = () => changePackage(toggle,url,{method:'PATCH',data:{enabled:!mod.enabled}},
          '已' + (mod.enabled?'禁用':'启用') + '「' + mod.name + '」。');
        actions.append(toggle);
      }
      if (!mod.enabled) {
        const remove = el('button',{class:'danger small',type:'button'},'删除');
        remove.onclick = () => {
          if (confirm('删除模块「' + mod.name + '」（' + mod.id + '）？'))
            changePackage(remove,url,{method:'DELETE'},'已删除「' + mod.name + '」。');
        };
        actions.append(remove);
      }
      article.append(digest,actions); host.append(article);
    }
  }
  async function loadCatalog() {
    catalog = await A.api(catalogPath);
    const {maximum, equipmentCapacity, localEdition} = catalog.world;
    $('#grasp-toggle').hidden = $('#grasp-note').hidden = !localEdition;
    flagsForm.elements.graspModification.disabled = !localEdition;
    const fixed = catalog.gameplay.filter(row => !catalog.switches.some(item => item.id === row.id));
    $('#fixed-gameplay').textContent = '常驻玩法 · ' + fixed.map(row => row.name).join('、');
    $('#world-limits').textContent = '原版上限 · 经验 ' + maximum.experience / 1e8 + ' 亿，潜能 ' +
      maximum.potentials / 1e8 + ' 亿，银两 ' + maximum.coins / 1e8 + ' 亿';
    $('#edition-rules').textContent = '装备背包 ' + equipmentCapacity + ' 格。' + (localEdition
      ? '客栈按原活动排期开放。可一键领取成就、木桩试招和跳过天机锁。' : '客栈按原活动时段开放。');
    $('#builtin-summary').textContent = '构建与协议清单 · ' + catalog.features.length + ' 项内容契约，' + catalog.rules.length + ' 个共享规则文件';
    $('#implementation-summary').textContent = '已安装的实现文件 · ' + catalog.implementationFiles.length + ' 个';
    renderPackages(catalog); renderBuiltins(); renderFiles();
  }
  function changePackage(button, url, options, message) {
    return A.run(button,'#packages-status',async () => {
      const unlock = A.lock($('#package-panel'));
      try {
        const result = await A.api(url,{...options,headers:{...options.headers,'If-Match':'"' + catalog.revision + '"'}});
        renderPackages(result);
        if (options.method === 'POST') $('#package-upload').reset();
        A.status('#packages-status',message);
      } catch (error) {
        if (error.status === 409) await loadCatalog();
        throw error;
      } finally { unlock(); }
    });
  }
  $('#package-upload').onsubmit = event => {
    event.preventDefault();
    if (!catalog) return A.status('#packages-status','请先刷新模块清单。',true);
    const file = $('#package-file').files[0];
    if (!file?.name.toLowerCase().endsWith('.zip') || !file.size || file.size > catalog.maxPackageBytes) {
      A.status('#packages-status','请选择不超过 ' + catalog.maxPackageBytes / 1024 + ' KiB 的 ZIP 文件。',true);
      return;
    }
    const headers = {'Content-Type':'application/zip'};
    const digest = $('#package-sha').value.trim();
    if (digest) headers['X-Module-SHA256'] = digest.toLowerCase();
    changePackage(event.submitter,packagePath,{method:'POST',body:file,headers},'已校验模块包，安装状态见下方清单。');
  };
  $('#packages-refresh').onclick = event => A.run(event.currentTarget,'#packages-status',async () => {
    const unlock = A.lock($('#package-panel'));
    try { await loadCatalog(); A.status('#packages-status','已读取模块清单。'); }
    finally { unlock(); }
  });
  $('#builtin-filter').oninput = renderBuiltins;
  $('#builtin-panel').ontoggle = renderBuiltins;
  function showFlags(data) {
    flags = data;
    for (const input of flagsForm.querySelectorAll('input')) input.checked = flags[input.name];
  }
  function displayArt() {
    const art = editor.arts.find(row => row.skillId === Number($('#fusion-art').value));
    const body = $('#fusion-scores'); body.replaceChildren();
    if (!art.traits.length) {
      const tr = el('tr'); tr.append(el('td',{colspan:4},'此内功暂无已定义词条')); body.append(tr);
    }
    for (const trait of art.traits) {
      const row = el('tr'), values = edits.get(trait.id) || trait;
      row.append(el('td',{'data-label':'词条'},trait.name), el('td',{'data-label':'类别'},trait.native?'本底':'普通'));
      for (const [field,label] of [['base','基础分'],['matched','匹配分']]) {
        const cell = el('td',{'data-label':label});
        if (!trait.conditional && field === 'matched') cell.textContent = '同基础分';
        else if (trait.fixedZero && field === 'base') cell.textContent = '0';
        else {
          const input = el('input',{type:'number',min:trait.min,max:trait.max,step:'any',required:'', 'aria-label':trait.name+' '+label});
          input.value = values[field];
          input.oninput = () => {
            const next = edits.get(trait.id) || {base:trait.base,matched:trait.matched};
            next[field] = input.value === '' ? '' : input.valueAsNumber;
            if (!trait.conditional) next.matched = next.base;
            edits.set(trait.id,next);
          };
          cell.append(input);
        }
        row.append(cell);
      }
      body.append(row);
    }
  }
  function showRules(data) {
    const selected = $('#fusion-art').value;
    editor = data; edits.clear(); $('#fusion-limit').value = data.limit;
    A.options($('#fusion-art'),data.arts,'name','skillId');
    if (selected) $('#fusion-art').value=selected;
    displayArt();
  }
  $('#fusion-art').onchange = displayArt;
  $('#fusion-refresh').onclick = event => A.run(event.currentTarget,'#fusion-status',async()=>{
    showRules(await A.api(rulesPath)); A.status('#fusion-status','已读取当前设置。');
  });
  flagsForm.onsubmit = event => {
    event.preventDefault();
    A.run(event.submitter,'#module-status',async()=>{
      const unlock=A.lock(flagsForm);
      try {
        const changes={};
        for (const input of flagsForm.querySelectorAll('input')) if (input.checked!==flags[input.name]) changes[input.name]=input.checked;
        showFlags(await A.api('/api/admin/modules', Object.keys(changes).length?{method:'PATCH',data:changes}:{}));
        A.status('#module-status','已同步玩法开关。');
      } finally { unlock(); }
    });
  };
  rulesForm.onsubmit = event => {
    event.preventDefault();
    A.run(event.submitter,'#fusion-status',async()=>{
      const unlock=A.lock(rulesForm);
      try {
        const scores=Object.fromEntries(edits);
        for (const [id,row] of edits) for (const v of [row.base,row.matched])
          if (!Number.isFinite(v)) throw Error('请检查词条 '+id+' 的分值');
        showRules(await A.api(rulesPath,{method:'PATCH',data:{revision:editor.revision,limit:$('#fusion-limit').valueAsNumber,scores}}));
        A.status('#fusion-status','已保存词条分值与总分上限。');
      } finally { unlock(); }
    });
  };
  A.requireAdmin(async()=>{
    const [settings,rules]=await Promise.all([A.api('/api/admin/modules'),A.api(rulesPath),
      A.run(toggleTheft,'#theft-status',syncTheft),
      loadCatalog().catch(error => A.status('#packages-status',error.message,true)),
      loadActivities().catch(error => A.status('#activity-status',error.message,true))]);
    showFlags(settings); showRules(rules);
  });
})();

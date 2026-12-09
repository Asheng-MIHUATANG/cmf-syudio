'use strict';

(() => {
  const store = window.__cmfStore;
  if (!store) return;

  const materials = ['ABS','PC','PC+ABS','PP','PA','POM','铝合金','不锈钢','锌合金','镁合金','硅胶','TPU','玻璃','陶瓷','亚克力','木材'];
  const finishes = ['哑面','亮面','磨砂','喷漆','喷砂','拉丝','电镀','阳极氧化','PVD','抛光','丝印','镭雕'];
  const processes = ['注塑成型','压铸成型','冲压成型','挤出成型','吹塑成型','CNC加工','钣金折弯','3D打印'];
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  })[char]);
  const $ = (selector,root=document) => root.querySelector(selector);
  const sameRefs = (a,b,keys) => !!b && keys.every(key => a[key] === b[key]);

  function chips(key,value,options,label) {
    return '<div class="studio-chips" role="group" aria-label="'+label+'">'+options.map(option =>
      '<button type="button" data-cmf-field="'+escape(key)+'" data-cmf-value="'+option+'" aria-pressed="'+(value===option)+'">'+option+'</button>'
    ).join('')+'</div>';
  }

  window.cmfInspectorGroups = (annotation,field) => {
    const cmf = annotation.cmf;
    const rows = window.__cmfRows(cmf);
    const swatch = [cmf.colorPicked,cmf.color].find(value => /^#[\da-f]{6}$/i.test(value)) || '#a5a8ae';
    const sections = [
      ['材质','material',materials,'例如：PC+ABS'],
      ['表面处理','finish',finishes,'例如：喷砂后阳极氧化'],
      ['成型工艺','process',processes,'例如：压铸成型']
    ];
    const core = new Set(['color','material','finish','process']);
    return '<section class="studio-field">'+field('部件名称','name',cmf.name,'例如：上壳')+'</section>'+
      '<section class="studio-field studio-color"><input type="color" class="studio-swatch" aria-label="部件颜色色块" value="'+swatch+'">'+
      field('颜色 / 潘通色号','color',cmf.color,'例如：PANTONE 429 C')+'</section>'+
      sections.map(([label,key,options,placeholder]) => {
        const row = rows.find(item => item.key === key);
        const value = row?.value ?? cmf[key] ?? '';
        return '<section class="studio-field">'+field(label,key,value,placeholder)+chips(key,value,options,label)+'</section>';
      }).join('')+
      '<details class="studio-notes"><summary>备注与自定义字段</summary>'+
      rows.filter(row => !core.has(row.key)).map(row => field(row.label,row.key,row.value,'填写'+row.label)).join('')+'</details>';
  };

  function updateField(state,annotation,key,value) {
    const rows = window.__cmfRows(annotation.cmf);
    if (rows.some(row => row.key === key)) {
      state.patchAnnRow(annotation.id,key,{value});
      return;
    }
    const label = {material:'材质',finish:'表面处理',process:'成型工艺',color:'颜色'}[key];
    if (!label) return;
    state.updateAnnotation(annotation.id,{cmf:{
      ...annotation.cmf,[key]:value,rows:[...rows,{key,label,value}]
    }});
  }

  window.cmfWriteInspectorField = updateField;

  function mount() {
    const stage = $('.stage'), top = $('#cmfr-top'), inspector = $('.cmfr-inspector');
    if (!stage || !top || !inspector) return false;
    document.body.classList.add('studio-layout','cmfr-side-collapsed');
    $('[data-action="toggle-side"]',top).setAttribute('aria-expanded','false');
    const rail = document.createElement('div');
    rail.className = 'studio-filmstrip';
    rail.setAttribute('aria-label','产品图片');
    stage.append(rail);

    const parts = document.createElement('aside');
    parts.className = 'studio-parts';
    parts.setAttribute('aria-label','部件列表');
    document.body.append(parts);

    const dock = document.createElement('section');
    dock.className = 'studio-export';
    dock.setAttribute('aria-label','规格书导出');
    dock.innerHTML = `<div class="studio-format" role="group" aria-label="选择格式">
      <button type="button" data-format="pptx" aria-pressed="true">PPTX</button>
      <button type="button" data-format="png" aria-pressed="false">PNG</button>
      <button type="button" data-format="pdf" aria-pressed="false">PDF</button>
    </div><button type="button" class="work-primary" data-open-export>导出 PPTX</button>`;
    inspector.before(dock);

    const steps = document.createElement('nav');
    steps.className = 'studio-steps';
    steps.setAttribute('aria-label','工作流程');
    steps.innerHTML = `<button type="button" data-step="upload">导入图片</button><span aria-hidden="true"></span>
      <button type="button" data-step="annotate">标注与编辑</button><span aria-hidden="true"></span>
      <button type="button" data-step="export">导出规格书</button>`;
    $('[data-action="export"]',top).before(steps);

    const pickFile = () => $('.app > input[type=file]')?.click();
    let format = 'pptx';
    let zoomAfter;
    const boardFor = (state,image) => state.artboards.find(board => board.id === image?.cmfBoardId) ??
      (image && state.artboards.find(board => inBoard(board,{x:image.x+image.w/2,y:image.y+image.h/2})));
    function inBoard(board,point) {
      return point.x>=board.x && point.x<=board.x+board.w && point.y>=board.y && point.y<=board.y+board.h;
    }
    function pickBoard(state,board,id) {
      if (!board) {state.select(id);return;}
      store.setState({selectedBoardIds:[board.id],selectedIds:id?[id]:[],boardFocus:false,tool:'select'});
      cancelAnimationFrame(zoomAfter);
      zoomAfter = requestAnimationFrame(() => window.cmfEditor?.showBoard(board.id));
    }
    function showExport() { window.cmfOpenExport?.(format); }

    rail.addEventListener('click',event => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.hasAttribute('data-add-image')) {pickFile();return;}
      const state = store.getState();
      if (button.dataset.orientation) {
        window.cmfSetOrientation?.(button.dataset.orientation === 'a4p');
        return;
      }
      const image = state.images.find(item => item.id === button.dataset.studioImage);
      if (image) pickBoard(state,boardFor(state,image),image.id);
    });
    parts.addEventListener('click',event => {
      const button = event.target.closest('button');
      if (!button) return;
      const state = store.getState();
      if (button.hasAttribute('data-new-part')) {state.setTool('callout');return;}
      const annotation = state.annotations.find(item => item.id === button.dataset.studioPart);
      if (annotation) state.select(annotation.id);
    });
    dock.addEventListener('click',event => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.dataset.format) {
        format = button.dataset.format;
        dock.querySelectorAll('[data-format]').forEach(option => option.setAttribute('aria-pressed',String(option===button)));
        $('[data-open-export]',dock).textContent='导出 '+format.toUpperCase();
      } else showExport();
    });
    steps.addEventListener('click',event => {
      switch (event.target.closest('button')?.dataset.step) {
        case 'upload': pickFile();break;
        case 'annotate': store.getState().setTool('callout');break;
        case 'export': showExport();break;
      }
    });

    inspector.addEventListener('click',event => {
      const button = event.target.closest('[data-cmf-field]');
      const state = store.getState();
      const annotation = state.annotations.find(item => state.selectedIds.includes(item.id));
      if (!button || !annotation) return;
      const key = button.dataset.cmfField;
      const value = button.dataset.cmfValue;
      const toggled = button.getAttribute('aria-pressed') === 'true' ? '' : value;
      updateField(state,annotation,key,toggled);
      const input = inspector.querySelector('#cmfr-field-'+key);
      if (input) input.value = toggled;
      inspector.querySelectorAll('[data-cmf-field="'+key+'"]').forEach(option =>
        option.setAttribute('aria-pressed',String(option.dataset.cmfValue===toggled))
      );
    });
    inspector.addEventListener('input',event => {
      if (event.target.matches('.studio-swatch')) {
        const state = store.getState();
        const annotation = state.annotations.find(item => state.selectedIds.includes(item.id));
        if (annotation) state.updateAnnotation(annotation.id,{cmf:{...annotation.cmf,colorPicked:event.target.value}});
      }
      const key = event.target.dataset.field;
      if (!['material','finish','process'].includes(key)) return;
      inspector.querySelectorAll('[data-cmf-field="'+key+'"]').forEach(option =>
        option.setAttribute('aria-pressed',String(option.dataset.cmfValue===event.target.value))
      );
    });

    function refresh(state,previous) {
      const hasImages = state.images.length>0;
      document.body.classList.toggle('studio-has-images',hasImages);
      steps.querySelector('[data-step="annotate"]').disabled = !hasImages;
      steps.querySelector('[data-step="export"]').disabled = !hasImages;
      steps.querySelectorAll('[data-step]').forEach(step => {
        if (step.dataset.step === (hasImages ? 'annotate':'upload')) step.setAttribute('aria-current','step');
        else step.removeAttribute('aria-current');
      });
      const selected = state.annotations.find(annotation => state.selectedIds.includes(annotation.id));
      const board = (selected && state.artboards.find(item => inBoard(item,selected.anchor))) ??
        state.artboards.find(item => state.selectedBoardIds.includes(item.id));
      if (!sameRefs(state,previous,['images','selectedBoardIds','selectedIds','artboards'])) {
        rail.innerHTML = '<button class="studio-add-image" type="button" data-add-image aria-label="添加产品图">＋</button>'+
          state.images.map((image,index) => '<button type="button" class="studio-image" data-studio-image="'+escape(image.id)+
            '" aria-label="'+escape(image.name||'产品图 '+(index+1))+'" aria-pressed="'+(!!board && boardFor(state,image)?.id===board.id)+
            '"><img src="'+escape(image.dataUrl)+'" alt=""><span>'+escape(image.name||'产品图')+'</span></button>').join('')+
          (board ? '<div class="studio-orientation" role="group" aria-label="当前画板方向">'+
            ['a4l','a4p'].map(preset => '<button type="button" data-orientation="'+preset+'" aria-pressed="'+(board.preset===preset)+'">'+
              (preset==='a4l'?'A4 横向':'A4 纵向')+'</button>').join('')+'</div>' : '');
      }
      if (!sameRefs(state,previous,['annotations','selectedIds','selectedBoardIds','artboards','tool'])) {
        const entries = state.annotations.filter(annotation => !annotation.hidden && (!board || inBoard(board,annotation.anchor)));
        parts.innerHTML = '<div class="studio-parts-head"><div><h2>部件列表</h2><span>'+entries.length+' 条标注</span></div>'+
          '<button type="button" data-new-part aria-label="添加部件标注" aria-pressed="'+(state.tool==='callout')+'">＋</button></div>'+
          (entries.length ? '<div class="studio-parts-list">'+entries.map((annotation,index) => {
            const swatch = [annotation.cmf.colorPicked,annotation.cmf.color].find(color=>/^#[\da-f]{6}$/i.test(color)) || '#adb2ba';
            return '<button type="button" data-studio-part="'+escape(annotation.id)+'" aria-pressed="'+state.selectedIds.includes(annotation.id)+
              '"><i aria-hidden="true" style="background:'+swatch+'"></i><span>'+ (index+1) +'. '+escape(annotation.cmf.name||'未命名部件')+'</span></button>';
          }).join('')+'</div>' : '<p>点击＋，再在图上选择部件位置。</p>');
      }
    }
    store.subscribe(refresh);
    refresh(store.getState());
    return true;
  }

  if (!mount()) {
    const observer = new MutationObserver(() => {
      if (mount()) observer.disconnect();
    });
    observer.observe(document.body,{childList:true,subtree:true});
  }
})();

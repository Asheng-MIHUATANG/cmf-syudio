'use strict';

(() => {
  const store = window.__cmfStore;
  if (!store) return;

  const horizontal = 297 / 210;
  function layoutImage(image, board) {
    const scale = Math.min(board.w * .67 / image.w, board.h * .70 / image.h);
    const w = Math.round(image.w * scale);
    const h = Math.round(image.h * scale);
    return {...image, w, h, x: board.x + (board.w - w) / 2, y: board.y + (board.h - h) / 2};
  }

  window.cmfLayoutImages = (state, incoming, z, makeBoard, infoScale) => {
    const artboards = [...state.artboards];
    const images = [...state.images];
    let x = Math.max(0, ...artboards.map(board => board.x + board.w + 150), ...images.map(image => image.x + image.w + 150));
    let first;
    for (const image of incoming) {
      const portrait = image.h > image.w;
      const w = portrait ? 990 : 1400;
      const h = portrait ? 1400 : 990;
      const name = image.name?.replace(/\.[^.]+$/, '') || '产品图';
      const board = makeBoard(name, portrait ? 'a4p' : 'a4l', {x,y:0,w,h});
      board.bg = '#ffffff';
      first ??= board;
      artboards.push(board);
      images.push({...layoutImage(image,board),z:z++,cmfBoardId:board.id});
      x += w + 150;
    }
    return {
      images, artboards, selectedBoardIds:first ? [first.id] : state.selectedBoardIds,
      selectedIds:[], boardFocus:false,
      infoScale:state.infoScaleAuto ? infoScale(images,state.info.fields,state.logo,state.infoScale) : state.infoScale
    };
  };

  function boardFor(state, image) {
    if (!image) return;
    return state.artboards.find(board => board.id === image.cmfBoardId) ??
      state.artboards.find(board => contains(board, {x:image.x+image.w/2,y:image.y+image.h/2}));
  }

  function contains(board, point) {
    return point.x >= board.x && point.x <= board.x + board.w &&
      point.y >= board.y && point.y <= board.y + board.h;
  }

  window.cmfShowImage = id => {
    const state = store.getState();
    const board = boardFor(state,state.images.find(image => image.id === id));
    if (board) window.cmfEditor?.showBoard(board.id);
  };

  window.cmfSetOrientation = portrait => {
    const state = store.getState();
    const board = state.artboards.find(item => state.selectedBoardIds.includes(item.id));
    if (!board) return;
    const preset = portrait ? 'a4p' : 'a4l';
    if (board.preset === preset) return;
    // Expand to the new proportions so existing positions, including callout anchors, stay on the page.
    const ratio = portrait ? 1 / horizontal : horizontal;
    const w = Math.max(board.w,board.h * ratio), h = w / ratio;
    state.updateBoard(board.id,{preset,w,h});
    requestAnimationFrame(() => window.cmfEditor?.showBoard(board.id));
  };

  function mount() {
    const stage = document.querySelector('.stage');
    const top = document.querySelector('#cmfr-top');
    if (!stage || !top) return false;
    const empty = document.createElement('div');
    empty.className = 'work-empty';
    empty.innerHTML = '<h2>导入产品渲染图</h2><p>拖入 JPG、PNG 或 WebP。可一次选择多张图片，每张图生成独立 A4 画板。</p><div class="work-empty-actions"><button type="button" class="work-primary" data-pick>选择图片</button><button type="button" class="work-secondary" data-open>打开工程</button></div><input type="file" accept=".json,application/json" hidden>';
    stage.append(empty);
    const fileInput = empty.querySelector('input');
    empty.querySelector('[data-pick]').onclick = () => document.querySelector('.app > input[type=file]')?.click();
    empty.querySelector('[data-open]').onclick = () => fileInput.click();
    fileInput.onchange = async () => {
      const file = fileInput.files[0];
      fileInput.value = '';
      if (!file) return;
      try { await window.cmfEditor.openProject(file); }
      catch { alert('无法打开工程，请检查 JSON 文件。'); }
    };

    const tip = document.createElement('div');
    tip.className = 'work-tool-tip';
    tip.setAttribute('role','status');
    tip.textContent = '点击产品部件放置锚点';
    stage.append(tip);
    window.addEventListener('cmf:place-label', () => { tip.textContent = '点击放置标签 · Esc 取消'; });
    window.addEventListener('cmf:place-anchor', () => { tip.textContent = '点击产品部件放置锚点'; });

    function sync(state, previous) {
      empty.hidden = !!(state.images.length || state.artboards.length || state.annotations.length || state.shapes.length);
      tip.hidden = state.tool !== 'callout';
      top.querySelector('[data-action=export]').disabled = !state.images.some(image => !image.hidden) || !state.artboards.length;
      if (previous && state.images.length > previous.images.length && state.artboards.length > previous.artboards.length) {
        const board = state.artboards.find(item => state.selectedBoardIds.includes(item.id));
        if (board) requestAnimationFrame(() => window.cmfEditor?.showBoard(board.id));
      }
    }
    store.subscribe(sync);
    sync(store.getState());

    const modal = document.createElement('dialog');
    modal.className = 'work-dialog';
    modal.setAttribute('aria-labelledby','work-export-title');
    modal.innerHTML = `
      <form>
        <h2 id="work-export-title">导出 CMF 规格书</h2>
        <p>按画板顺序输出。PPTX 每页放置一张可移动的成图。</p>
        <label>文件格式 <select name="format"><option value="pdf">PDF</option><option value="pptx">PPTX</option><option value="png">PNG</option></select></label>
        <label>导出范围 <select name="scope"><option value="all">所有画板</option><option value="selected">选中的画板</option></select></label>
        <fieldset><legend>附页</legend>
          <label><input type="checkbox" name="cover">封面</label>
          <label><input type="checkbox" name="process">部件工艺汇总</label>
          <label><input type="checkbox" name="sign">签字确认页</label>
        </fieldset>
        <div class="work-dialog-status" role="status"></div>
        <div class="work-dialog-actions">
          <button type="button" class="work-secondary" data-advanced>高级导出</button>
          <button type="button" class="work-secondary" data-close>取消</button>
          <button type="submit" class="work-primary">下载规格书</button>
        </div>
      </form>`;
    document.body.append(modal);

    const form = modal.querySelector('form');
    const output = modal.querySelector('.work-dialog-status');
    let exporting = false;

    window.cmfOpenExport = format => {
      if (['pdf','png','pptx'].includes(format)) form.elements.format.value = format;
      output.textContent = '';
      if (!modal.open) modal.showModal();
    };
    modal.addEventListener('cancel', event => { if (exporting) event.preventDefault(); });
    modal.querySelector('[data-close]').onclick = () => modal.close();
    modal.querySelector('[data-advanced]').onclick = () => {
      modal.close();
      const trigger = document.createElement('button');
      trigger.dataset.action = 'advanced-export';
      top.append(trigger);
      trigger.click();
      trigger.remove();
    };

    function download(blob, file) {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = file;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href),15000);
    }

    function textPages(title, heading, rows, layout, imageFormat) {
      const blocks = [];
      let canvas, ctx, topY;
      const width = layout.width, height = layout.height;
      const unit = Math.max(1,width/1200);
      const pad = Math.round(70*unit), lineHeight = Math.round(34*unit);
      function start() {
        canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0,0,width,height);
        ctx.fillStyle = '#244fce';
        ctx.fillRect(pad,pad,42*unit,5*unit);
        ctx.fillStyle = '#182134';
        ctx.font = 'bold '+Math.round(45*unit)+'px "Microsoft YaHei",sans-serif';
        ctx.fillText(heading,pad,pad+66*unit,width-2*pad);
        ctx.fillStyle = '#56637a';
        ctx.font = Math.round(22*unit)+'px "Microsoft YaHei",sans-serif';
        ctx.fillText(title,pad,pad+110*unit,width-2*pad);
        topY = pad+183*unit;
      }
      function finish() {
        if (canvas) blocks.push({url:canvas.toDataURL('image/'+imageFormat,.93),width,height,name:heading,preset:layout.preset});
      }
      start();
      for (const row of rows) {
        let line = '';
        function addLine() {
          if (topY > height-pad) {
            finish();
            start();
          }
          ctx.fillText(line,pad,topY);
          topY += lineHeight;
        }
        for (const char of String(row)) {
          if (char === '\n') { addLine(); line = ''; continue; }
          if (ctx.measureText(line+char).width > width-2*pad) { addLine(); line = ''; }
          line += char;
        }
        addLine();
        topY += 15*unit;
      }
      finish();
      return blocks;
    }

    form.onsubmit = async event => {
      event.preventDefault();
      if (exporting) return;
      const options = new FormData(form);
      const state = store.getState();
      const boards = options.get('scope') === 'all' ? state.artboards : state.artboards.filter(board => state.selectedBoardIds.includes(board.id));
      if (!boards.length) {
        output.textContent = '请在工作区选中画板，或选择导出所有画板。';
        return;
      }
      const format = options.get('format');
      const imageFormat = format === 'png' ? 'png' : 'jpeg';
      const title = state.info.fields.find(field => field.label === '项目')?.value || 'CMF 规格书';
      const filename = title.replace(/[\\/:*?"<>|]/g,'_').trim() || 'CMF 规格书';
      exporting = true;
      const controls = [...form.elements].filter(element => element instanceof HTMLButtonElement || element instanceof HTMLInputElement || element instanceof HTMLSelectElement);
      controls.forEach(element => { element.disabled = true; });
      try {
        const artwork = [];
        await document.fonts?.ready;
        for (const board of boards) {
          output.textContent = '正在生成 ' + (artwork.length+1) + ' / ' + boards.length + ' 张画板…';
          artwork.push(await window.cmfEditor.captureBoard(board,imageFormat));
        }
        const layout = artwork[0];
        const pages = [];
        const addText = (name,rows) => pages.push(...textPages(title,name,rows,layout,imageFormat));
        if (options.has('cover')) {
          addText('CMF 规格书',state.info.fields.filter(field => field.label !== '项目' && field.value && !field.hidden).map(field => field.label+'  '+field.value));
        }
        pages.push(...artwork);
        if (options.has('process')) {
          const parts = state.annotations.filter(annotation => !annotation.hidden && boards.some(board => contains(board,annotation.anchor)));
          const rows = parts.map(annotation => [annotation.cmf.name || '未命名部件', ...window.__cmfRows(annotation.cmf).filter(row => row.value && !row.hidden).map(row => row.label+'  '+row.value)].join('\n'));
          addText('部件工艺汇总',rows.length ? rows : ['当前画板暂无部件标注']);
        }
        if (options.has('sign')) {
          addText('签字确认',['设计确认  __________________________','工程确认  __________________________','供应方确认  ________________________','日期  ______________________________']);
        }
        const files = window.cmfFile;
        if (format === 'pdf') download(files.pdf(pages),filename+'.pdf');
        else if (format === 'pptx') download(await files.pptx(pages),filename+'.pptx');
        else if (pages.length === 1) download(new Blob([files.bytes(pages[0].url)],{type:'image/png'}),filename+'.png');
        else download(files.bundle(Object.fromEntries(pages.map((page,index) => [
          String(index+1).padStart(2,'0')+'-'+page.name.replace(/[\\/:*?"<>|]/g,'_')+'.png',files.bytes(page.url)
        ]))),filename+'-PNG.zip');
        output.textContent = '已生成 ' + pages.length + ' 页，请查看浏览器下载。';
      } catch (error) {
        output.textContent = error.message || '导出失败，请重试。';
      } finally {
        exporting = false;
        controls.forEach(element => { element.disabled = false; });
      }
    };
    return true;
  }
  if (!mount()) {
    const observer = new MutationObserver(() => {
      if (mount()) observer.disconnect();
    });
    observer.observe(document.body,{childList:true,subtree:true});
  }
})();

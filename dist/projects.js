'use strict';

const projectLink = id => './?doc=' + encodeURIComponent(id);
function updateNewProjectLink() {
  document.querySelector('#new-project').href = projectLink(
    Array.from(crypto.getRandomValues(new Uint32Array(2)), id => id.toString(36).padStart(7, '0')).join('')
  );
}
updateNewProjectLink();
window.addEventListener('pageshow',updateNewProjectLink);

const dbRequest = indexedDB.open('cmf-docs', 1);
dbRequest.onupgradeneeded = () => {
  for (const name of ['meta', 'data']) {
    if (!dbRequest.result.objectStoreNames.contains(name)) {
      dbRequest.result.createObjectStore(name, {keyPath: 'id'});
    }
  }
};

const status = document.querySelector('#project-status');
const list = document.querySelector('#project-list');
const showError = () => { status.textContent = '无法读取本机项目，请检查浏览器存储设置。'; };
dbRequest.onerror = showError;
dbRequest.onblocked = showError;
dbRequest.onsuccess = () => {
  const db = dbRequest.result;
  const refresh = () => {
    const request = db.transaction('meta', 'readonly').objectStore('meta').getAll();
    request.onerror = showError;
    request.onsuccess = () => {
      const items = request.result.sort((a, b) => b.updatedAt - a.updatedAt);
      status.textContent = items.length ? '' : '还没有项目。新建一个项目，导入产品渲染图开始标注。';
      list.replaceChildren(...items.map(item => {
        const link = document.createElement('a');
        link.href = projectLink(item.id);
        link.className = 'project-tile';
        const name = document.createElement('strong');
        name.textContent = item.name;
        const detail = document.createElement('span');
        detail.textContent = [item.images + ' 张图片', new Date(item.updatedAt).toLocaleString('zh-CN')].join(' · ');
        const preview = document.createElement('span');
        preview.className = 'project-thumb';
        preview.textContent = '暂无预览';
        if (item.images > 0) {
          const thumbnail = db.transaction('data','readonly').objectStore('data').get(item.id);
          thumbnail.onsuccess = () => {
            const url = thumbnail.result?.project?.images?.[0]?.dataUrl;
            if (typeof url !== 'string' || !/^data:image\//.test(url)) return;
            const image = document.createElement('img');
            image.alt = '';
            image.loading = 'lazy';
            image.src = url;
            preview.replaceChildren(image);
          };
        }
        link.append(preview,name,detail);
        return link;
      }));
    };
  };
  refresh();
  window.addEventListener('pageshow', refresh);
  if (typeof BroadcastChannel === 'function') {
    const updates = new BroadcastChannel('cmf-docs');
    updates.onmessage = refresh;
  }
};

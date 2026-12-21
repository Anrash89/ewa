'use strict';
// Match the project path as well as the origin: other GitHub Pages projects cannot use this bridge.
if (location.origin === 'https://anrash89.github.io' && location.pathname.startsWith('/ewa/')) {
  window.addEventListener('message', async event => {
    if (event.source !== window || event.origin !== location.origin || event.data?.source !== 'desyatka-site-v2') return;
    const {id, action, payload} = event.data;
    if (typeof id !== 'string' || id.length > 100 || !['ping', 'open', 'page', 'focus', 'web-open', 'web-page'].includes(action)) return;
    try {
      const result = await chrome.runtime.sendMessage({action, payload});
      window.postMessage({...result, source:'desyatka-extension-v2', id}, location.origin);
    } catch {
      window.postMessage({source:'desyatka-extension-v2', id, ok:false, error:'Расширение обновилось или отключено. Обновите страницу сайта.'}, location.origin);
    }
  });
  window.postMessage({source:'desyatka-extension-v2', ready:true, version:'4.3.0'}, location.origin);
}

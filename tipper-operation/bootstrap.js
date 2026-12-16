'use strict';

(async function () {
  const pageFiles = {
    overview: 'overview',
    vessels: 'vessels',
    stockpiles: 'stockpiles',
    delivery: 'delivery',
    reports: 'reports',
    settings: 'settings'
  };
  const pageNames = Object.keys(pageFiles);
  const page = document.body.dataset.page;
  const root = document.getElementById('shell-root');
  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone = navigator.standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches;
  if (isIOS && isStandalone) document.documentElement.classList.add('ios-standalone');

  try {
    if (!pageFiles[page]) throw new Error('Unknown Harborline page.');
    if (sessionStorage.getItem('tipper_ops_logged_in') === 'true') {
      localStorage.setItem('tipper_ops_logged_in', 'true');
    }
    if (page !== 'overview' && localStorage.getItem('tipper_ops_logged_in') !== 'true') {
      window.location.replace('index.html');
      return;
    }

    const response = await fetch('shell.html');
    if (!response.ok) throw new Error('The shared app shell could not be loaded.');
    root.innerHTML = await response.text();

    const scripts = ['app-core.js'];
    for (const src of scripts) {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.onload = resolve;
        script.onerror = () => reject(new Error('Could not load ' + src + '.'));
        document.body.appendChild(script);
      });
    }

    const renderers = Object.create(null);
    for (const name of pageNames) {
      const src = 'pages/' + pageFiles[name] + '.js';
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.onload = () => {
          if (typeof window.renderPage !== 'function') {
            reject(new Error('Could not initialize the ' + name + ' page.'));
            return;
          }
          renderers[name] = window.renderPage;
          resolve();
        };
        script.onerror = () => reject(new Error('Could not load ' + src + '.'));
        document.body.appendChild(script);
      });
    }
    window.harborlinePageRenderers = renderers;

    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'app.js';
      script.onload = resolve;
      script.onerror = () => reject(new Error('Could not load app.js.'));
      document.body.appendChild(script);
    });
  } catch (error) {
    console.error('Harborline page startup failed:', error);
    root.innerHTML = '<section class="app-startup-error" role="alert"><h1>Harborline could not open</h1><p>' +
      error.message + '</p><button type="button">Try again</button></section>';
    root.querySelector('button').addEventListener('click', () => window.location.reload());
  }
})();

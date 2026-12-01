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
  const page = document.body.dataset.page;
  const root = document.getElementById('shell-root');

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

    const scripts = ['app-core.js', 'pages/' + pageFiles[page] + '.js', 'app.js'];
    for (const src of scripts) {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.onload = resolve;
        script.onerror = () => reject(new Error('Could not load ' + src + '.'));
        document.body.appendChild(script);
      });
    }
  } catch (error) {
    console.error('Harborline page startup failed:', error);
    root.innerHTML = '<section class="app-startup-error" role="alert"><h1>Harborline could not open</h1><p>' +
      error.message + '</p><button type="button">Try again</button></section>';
    root.querySelector('button').addEventListener('click', () => window.location.reload());
  }
})();

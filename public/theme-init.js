(function () {
  try {
    if (window.localStorage.getItem('reflexion_theme_v1') === 'amoled') {
      document.documentElement.setAttribute('data-theme', 'amoled');
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', '#000000');
    }
  } catch (e) {}
})();

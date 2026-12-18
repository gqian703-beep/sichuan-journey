document.addEventListener("DOMContentLoaded", function() {
  const navHTML = `
  <header class="site-header">
    <div class="container header-inner">
      <a class="logo" href="/index.html" aria-label="Sichuan Journey home">Sichuan<span>Journey</span></a>
      <button class="menu-toggle" type="button" aria-label="Open navigation menu" aria-expanded="false" aria-controls="primary-navigation">☰</button>
      <nav class="nav" id="primary-navigation" aria-label="Main navigation">
        <a href="/attractions/index.html">Attractions</a>
        <a href="/tours/index.html">Tours</a>
        <a href="/destinations/chengdu/index.html">Chengdu</a>
        <a href="/attractions/western-sichuan/index.html">Western Sichuan</a>
        <a href="/dining/index.html">Food</a>
        <a href="/sichuan-facts/index.html">Travel Facts</a>
        <a href="/travel-tips/index.html">Travel Tips</a>
        <a class="nav-cta" href="/contact/index.html">Plan My Trip</a>
      </nav>
    </div>
  </header>
  `;
  // 直接将导航插到 body 的最前面
  document.body.insertAdjacentHTML('afterbegin', navHTML);
});
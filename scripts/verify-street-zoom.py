"""Run against npm run preview or KOTO_URL. Check the real WebGL draw, not a loading flag."""
import os
from playwright.sync_api import sync_playwright, expect

url = os.getenv('KOTO_URL', 'http://127.0.0.1:4173/')
hold_index = os.getenv('KOTO_STALL_ATLAS') == '1'
probe = """
window.streets = { requested: null, close: null, drawn: null, complete: false };
const Base = Worker;
window.Worker = class extends Base {
  constructor(...args) {
    super(...args);
    this.addEventListener('message', ({data}) => {
      if (data?.key?.startsWith?.('3/') && data.data?.mesh?.length && !data.door) streets.complete = true;
    });
  }
  postMessage(message, options) {
    if (message.door || message.tiles?.some(t => t.tier === 3)) streets.requested ??= performance.now();
    super.postMessage(message, options);
  }
};
const gl = WebGL2RenderingContext.prototype;
const names = new WeakMap();
let mode = 0;
for (const method of ['getUniformLocation', 'uniform4f', 'drawArrays']) {
  const original = gl[method];
  gl[method] = function (...args) {
    const out = original.apply(this, args);
    if (this.canvas.classList.contains('atlas-ground')) {
      if (method === 'getUniformLocation' && out) names.set(out, args[1]);
      if (method === 'uniform4f') {
        if (names.get(args[0]) === 'camera' && args[3] >= 166) streets.close ??= performance.now();
        if (names.get(args[0]) === 'mode') mode = args[1];
      }
      if (method === 'drawArrays' && mode === 2 && streets.close && args[2]) streets.drawn ??= performance.now();
    }
    return out;
  };
}
"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=p.chromium.executable_path, args=['--enable-unsafe-swiftshader'])
    for width, place in [(390, '13104'), (1300, '26100')]:
        page = browser.new_page(viewport={'width': width, 'height': 844}, has_touch=width < 500)
        held = []
        if hold_index:
            page.route('**/atlas/streets/pages.json', lambda route: held.append(route))
        page.add_init_script(script=probe)
        page.set_default_timeout(45000)
        issues = []
        page.on('pageerror', lambda e: issues.append(str(e)))
        page.goto(url + '#atlas/' + place, wait_until='domcontentloaded')
        expect(page.locator('.street-shortcut')).to_be_enabled(timeout=45000)
        if width < 500:
            page.locator('.street-shortcut').tap()
        else:
            for _ in range(8):
                page.locator('.map-zoom [aria-label="放大"]').click()
                page.wait_for_timeout(165)
        page.wait_for_function('streets.drawn !== null')
        timing = page.evaluate('streets')
        assert timing['requested'] is not None and timing['requested'] < timing['close'], timing
        if hold_index:
            assert held and not timing['complete'], timing
            for route in held:
                route.continue_()
            page.wait_for_function('streets.complete')
            print(place, 'city opens before directory, full blocks received after release')
        assert not issues, issues
        print(place, 'requested %d ms early; first roof %d ms after threshold' %
              (timing['close']-timing['requested'], timing['drawn']-timing['close']))
        page.close()
    browser.close()

// gh-proxy.js: lets the meal and water pages work with no GitHub token.
// No secrets here. The token lives only in the Cloudflare Worker
// `meal-log-proxy` (cloudflare-worker/). Load this before each page's script.
//
// If this browser has no token saved, it saves the placeholder "worker" and
// sends every GitHub contents call to the Worker instead (the Worker adds the
// real token). A browser that already has a real token keeps calling GitHub
// directly, exactly as before.
var FOOD_CONFIG = {
  workerUrl: 'https://meal-log-proxy.auckiefenstermacher19.workers.dev'
};

(function () {
  var MARK = 'worker';
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  if (!get('gh_token')) set('gh_token', MARK);
  if (!get('gh_owner')) set('gh_owner', 'auckiefenstermacher19-cmd');
  if (!get('gh_repo'))  set('gh_repo', 'MyFitnessClone');

  var realFetch = window.fetch.bind(window);
  var GH = /^https:\/\/api\.github\.com\/repos\/[^/]+\/[^/]+\/contents\/([^?]+)/;

  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    var m = url.match(GH);
    // localStorage can be unavailable (private mode): treat that as no token.
    var tok = get('gh_token');
    if (m && (tok === MARK || tok === null)) {
      init = Object.assign({}, init || {});
      var h = new Headers(init.headers || {});
      h.delete('Authorization');
      h.delete('Accept');
      init.headers = h;
      return realFetch(FOOD_CONFIG.workerUrl + '/contents/' + m[1], init);
    }
    return realFetch(input, init);
  };
})();

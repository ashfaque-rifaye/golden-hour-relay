// One live stream per page. A page that shows several role screens (the presenter view at /demo) creates ONE hub,
// which opens ONE multiplexed SSE connection (/events?roles=a,b,c). Its same-origin iframes subscribe to it
// instead of opening their own stream, so the page never uses more than one of the browser's 6 per-host connections.
// Classic script (not a module) so the hub exists before the iframes start loading.
(function () {
  function visible(m, role) { return !m.to || m.to.indexOf(role) >= 0 || role === 'control'; }
  window.GHRHub = {
    create: function (roles) {
      var subs = [], buf = [], live = false, opened = 0, es;
      function setStatus(ok) { live = ok; subs.forEach(function (s) { if (s.onStatus) try { s.onStatus(ok); } catch (e) {} }); }
      function open() {
        es = new EventSource('/events?roles=' + roles.join(','));
        es.onopen = function () { if (opened++) buf.length = 0; setStatus(true); };   // the server replays history on reconnect
        es.onerror = function () { setStatus(false); };
        es.onmessage = function (ev) {
          var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
          if (m.type === 'reset') buf.length = 0;
          else if (m.type !== 'presence') { buf.push(m); if (buf.length > 600) buf.shift(); }
          subs.slice().forEach(function (s) { if (visible(m, s.role)) try { s.fn(m); } catch (e) { console.error(e); } });
        };
      }
      open();
      return {
        roles: roles,
        subscribe: function (role, fn, onStatus) {
          var s = { role: role, fn: fn, onStatus: onStatus };
          subs.push(s);
          // a pane that loads late gets what it missed, marked as replay (not acknowledged)
          // replayed asynchronously, so the subscribing page finishes its own set-up first
          var missed = buf.filter(function (m) { return visible(m, role); });
          setTimeout(function () {
            missed.forEach(function (m) { try { fn(Object.assign({}, m, { replay: true })); } catch (e) { console.error(e); } });
            if (onStatus) onStatus(live);
          }, 0);
          return function () { var i = subs.indexOf(s); if (i >= 0) subs.splice(i, 1); };
        },
        close: function () { es && es.close(); },
      };
    },
  };
})();

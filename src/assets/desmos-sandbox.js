(function () {
  var root = document.getElementById('desmos-root');
  var calculator = null;
  var pendingExpressions = [];

  function postToParent(payload) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(payload, window.location.origin);
      }
    } catch (err) {
      // Ignore cross-origin postMessage errors
    }
  }

  function applyExpression(id, latex) {
    if (!latex) return;
    if (calculator) {
      try {
        calculator.setExpression({ id: id || 'expr_' + Date.now(), latex: latex });
      } catch (err) {
        // Ignore malformed expression errors
      }
    } else {
      pendingExpressions.push({ id: id, latex: latex });
    }
  }

  window.addEventListener('message', function (event) {
    if (event.origin !== window.location.origin) return;
    var data = event.data;
    if (!data || typeof data !== 'object') return;

    if (data.type === 'desmos:setExpression') {
      applyExpression(data.id, data.latex);
    } else if (data.type === 'desmos:resize' && calculator) {
      try {
        calculator.resize();
      } catch (err) {
        // Ignore resize errors
      }
    }
  });

  function initCalculator() {
    if (!root || !window.Desmos || !window.Desmos.GraphingCalculator) {
      postToParent({ type: 'desmos:error' });
      return;
    }
    try {
      calculator = window.Desmos.GraphingCalculator(root, {
        keypad: true,
        expressions: true,
        settingsMenu: true,
        zoomButtons: true,
        pointsOfInterest: true,
        trace: true,
        border: false,
        fontSize: 14,
        language: 'en'
      });
      while (pendingExpressions.length > 0) {
        var item = pendingExpressions.shift();
        if (item) {
          calculator.setExpression({ id: item.id || 'expr_' + Date.now(), latex: item.latex });
        }
      }
      postToParent({ type: 'desmos:ready' });
    } catch (err) {
      postToParent({ type: 'desmos:error' });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCalculator, { once: true });
  } else {
    initCalculator();
  }
})();

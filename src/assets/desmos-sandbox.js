(function () {
  var root = document.getElementById('desmos-root');
  var calculator = null;
  var pendingExpressions = [];
  var parentPort = null;
  var sessionNonce = null;
  var isCalculatorReady = false;
  var initFailed = false;

  function postToParentPort(payload) {
    if (!parentPort || !sessionNonce) return;
    try {
      var message = {};
      for (var key in payload) {
        if (Object.prototype.hasOwnProperty.call(payload, key)) {
          message[key] = payload[key];
        }
      }
      message.nonce = sessionNonce;
      parentPort.postMessage(message);
    } catch (err) {
      // Ignore closed-port postMessage errors
    }
  }

  function notifyParentBoot() {
    if (parentPort) return;
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'desmos:boot' }, '*');
      }
    } catch (err) {
      // Ignore postMessage errors
    }
  }

  function applyExpression(id, latex) {
    if (!latex || typeof latex !== 'string') return;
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

  function handlePortMessage(event) {
    var data = event.data;
    if (!data || typeof data !== 'object') return;
    if (!sessionNonce || data.nonce !== sessionNonce) return;

    if (data.type === 'desmos:setExpression') {
      applyExpression(data.id, data.latex);
    } else if (data.type === 'desmos:resize' && calculator) {
      try {
        calculator.resize();
      } catch (err) {
        // Ignore resize errors
      }
    }
  }

  window.addEventListener('message', function (event) {
    if (event.source !== window.parent) return;
    var data = event.data;
    if (!data || typeof data !== 'object') return;
    if (data.type !== 'desmos:init') return;
    if (typeof data.nonce !== 'string' || data.nonce.length < 16) return;
    if (!event.ports || !event.ports[0]) return;

    if (parentPort) {
      try {
        parentPort.onmessage = null;
        parentPort.close();
      } catch (err) {
        // Ignore prior port cleanup errors
      }
    }

    parentPort = event.ports[0];
    sessionNonce = data.nonce;
    parentPort.onmessage = handlePortMessage;
    if (typeof parentPort.start === 'function') {
      parentPort.start();
    }

    if (isCalculatorReady) {
      postToParentPort({ type: 'desmos:ready' });
    } else if (initFailed) {
      postToParentPort({ type: 'desmos:error' });
    }
  });

  function initCalculator() {
    if (!root || !window.Desmos || !window.Desmos.GraphingCalculator) {
      initFailed = true;
      postToParentPort({ type: 'desmos:error' });
      notifyParentBoot();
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
      isCalculatorReady = true;
      postToParentPort({ type: 'desmos:ready' });
      notifyParentBoot();
    } catch (err) {
      initFailed = true;
      postToParentPort({ type: 'desmos:error' });
      notifyParentBoot();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCalculator, { once: true });
  } else {
    initCalculator();
  }
})();

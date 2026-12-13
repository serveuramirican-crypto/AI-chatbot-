(function() {
  window.initAIChatbot = function(config) {
    if (document.getElementById('ai-chatbot-widget-container')) {
      return;
    }

    var host = (config.host || '').replace(/\/+$/, '');
    var projectId = config.projectId || 'default';
    var position = config.position || 'bottom-right';
    var isLeft = position === 'bottom-left';

    var ALLOWED_ACTIONS = {
      'cart:get': true,
      'cart:add': true,
      'cart:update': true,
      'cart:remove': true,
      'cart:clear': true,
      'checkout:redirect': true
    };
    var seenRequestIds = {};
    var seenQueue = [];
    var MAX_SEEN = 200;
    var MAX_SKEW_MS = 30000;

    function rememberRequestId(id) {
      seenRequestIds[id] = true;
      seenQueue.push(id);
      if (seenQueue.length > MAX_SEEN) {
        var oldest = seenQueue.shift();
        if (oldest) delete seenRequestIds[oldest];
      }
    }

    var container = document.createElement('div');
    container.id = 'ai-chatbot-widget-container';
    container.style.position = 'fixed';
    container.style.bottom = '0';
    if (isLeft) {
      container.style.left = '0';
    } else {
      container.style.right = '0';
    }
    container.style.width = '96px';
    container.style.height = '96px';
    container.style.maxWidth = '100vw';
    container.style.maxHeight = '100vh';
    container.style.zIndex = '2147483647';
    container.style.pointerEvents = 'none';
    container.style.transition = 'width 0.2s ease, height 0.2s ease';

    var iframe = document.createElement('iframe');
    iframe.src =
      host +
      '/widget?projectId=' +
      encodeURIComponent(projectId) +
      '&position=' +
      encodeURIComponent(position);
    iframe.title = 'AI Chatbot Widget';
    iframe.style.width = '100%';
    iframe.style.height = '100%';
    iframe.style.border = 'none';
    iframe.style.background = 'transparent';
    iframe.style.pointerEvents = 'auto';
    iframe.setAttribute('allowtransparency', 'true');

    function postResultToWidget(payload) {
      if (!host || !iframe.contentWindow) return;
      iframe.contentWindow.postMessage(payload, host);
    }

    function fetchVerifiedCart() {
      return fetch('/cart.js', {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' }
      }).then(function(r) {
        if (!r.ok) throw new Error('Failed to verify Shopify cart (' + r.status + ')');
        return r.json();
      });
    }

    function handleCartRequest(msg) {
      var requestId = typeof msg.requestId === 'string' ? msg.requestId.trim() : '';
      var timestamp = typeof msg.timestamp === 'number' ? msg.timestamp : NaN;
      var action = msg.action;

      if (!requestId || requestId.length < 8 || requestId.length > 128) {
        return postResultToWidget({ type: 'ai-chatbot-cart-result', requestId: requestId, ok: false, error: 'Invalid requestId' });
      }
      if (seenRequestIds[requestId]) {
        return postResultToWidget({ type: 'ai-chatbot-cart-result', requestId: requestId, ok: false, error: 'Replayed request rejected' });
      }
      if (!isFinite(timestamp) || Math.abs(Date.now() - timestamp) > MAX_SKEW_MS) {
        return postResultToWidget({ type: 'ai-chatbot-cart-result', requestId: requestId, ok: false, error: 'Expired request timestamp' });
      }
      if (!ALLOWED_ACTIONS[action]) {
        return postResultToWidget({ type: 'ai-chatbot-cart-result', requestId: requestId, ok: false, error: 'Disallowed cart action' });
      }

      rememberRequestId(requestId);

      if (action === 'checkout:redirect') {
        postResultToWidget({ type: 'ai-chatbot-cart-result', requestId: requestId, ok: true, redirected: true });
        window.location.href = '/checkout';
        return;
      }

      if (action === 'cart:get') {
        fetchVerifiedCart()
          .then(function(cart) {
            postResultToWidget({ type: 'ai-chatbot-cart-result', requestId: requestId, ok: true, action: action, cart: cart });
          })
          .catch(function(err) {
            postResultToWidget({ type: 'ai-chatbot-cart-result', requestId: requestId, ok: false, error: err.message });
          });
        return;
      }

      if (action === 'cart:add') {
        var variantId = msg.variantId !== undefined ? String(msg.variantId).trim() : '';
        var qty = Number(msg.quantity);
        if (!/^\d+$/.test(variantId) || !Number.isInteger(qty) || qty < 1 || qty > 99) {
          return postResultToWidget({ type: 'ai-chatbot-cart-result', requestId: requestId, ok: false, error: 'Invalid variantId or quantity' });
        }

        var safeAttrs = {};
        if (msg.attributes && typeof msg.attributes === 'object') {
          Object.keys(msg.attributes).forEach(function(k) {
            if (k.indexOf('_ai_chatbot_') === 0 && typeof msg.attributes[k] === 'string') {
              safeAttrs[k] = msg.attributes[k].slice(0, 255);
            }
          });
        }

        fetch('/cart/add.js', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            items: [{ id: Number(variantId), quantity: qty }],
            attributes: safeAttrs
          })
        })
          .then(function(res) {
            if (!res.ok) {
              return res.json().catch(function() { return {}; }).then(function(errBody) {
                throw new Error(errBody.description || errBody.message || 'Shopify cart add failed');
              });
            }
            return fetchVerifiedCart();
          })
          .then(function(cart) {
            var found = (cart.items || []).some(function(i) { return Number(i.variant_id) === Number(variantId); });
            if (!found) throw new Error('Added item not found in verified cart');
            postResultToWidget({ type: 'ai-chatbot-cart-result', requestId: requestId, ok: true, action: action, cart: cart });
          })
          .catch(function(err) {
            postResultToWidget({ type: 'ai-chatbot-cart-result', requestId: requestId, ok: false, error: err.message });
          });
        return;
      }

      if (action === 'cart:update' || action === 'cart:remove') {
        var targetId = msg.lineKey || (msg.variantId !== undefined ? String(msg.variantId).trim() : '');
        var nextQty = action === 'cart:remove' ? 0 : Number(msg.quantity);
        if (!targetId || !Number.isInteger(nextQty) || nextQty < 0 || nextQty > 99) {
          return postResultToWidget({ type: 'ai-chatbot-cart-result', requestId: requestId, ok: false, error: 'Invalid cart update parameters' });
        }

        fetch('/cart/change.js', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ id: targetId, quantity: nextQty })
        })
          .then(function(res) {
            if (!res.ok) throw new Error('Shopify cart update failed');
            return fetchVerifiedCart();
          })
          .then(function(cart) {
            postResultToWidget({ type: 'ai-chatbot-cart-result', requestId: requestId, ok: true, action: action, cart: cart });
          })
          .catch(function(err) {
            postResultToWidget({ type: 'ai-chatbot-cart-result', requestId: requestId, ok: false, error: err.message });
          });
        return;
      }

      if (action === 'cart:clear') {
        fetch('/cart/clear.js', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' }
        })
          .then(function(res) {
            if (!res.ok) throw new Error('Shopify cart clear failed');
            return fetchVerifiedCart();
          })
          .then(function(cart) {
            postResultToWidget({ type: 'ai-chatbot-cart-result', requestId: requestId, ok: true, action: action, cart: cart });
          })
          .catch(function(err) {
            postResultToWidget({ type: 'ai-chatbot-cart-result', requestId: requestId, ok: false, error: err.message });
          });
      }
    }

    window.addEventListener('message', function(event) {
      if (!host || event.origin !== host) return;
      if (event.source !== iframe.contentWindow) return;
      if (!event.data || typeof event.data !== 'object') return;

      if (event.data.type === 'ai-chatbot-resize') {
        if (event.data.open) {
          container.style.width = '460px';
          container.style.height = '760px';
        } else {
          container.style.width = '96px';
          container.style.height = '96px';
        }
        return;
      }

      if (event.data.type === 'ai-chatbot-cart-request') {
        handleCartRequest(event.data);
      }
    });

    container.appendChild(iframe);
    document.body.appendChild(container);
  };
})();

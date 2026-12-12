(function() {
  window.initAIChatbot = function(config) {
    if (document.getElementById('ai-chatbot-widget-container')) {
      return;
    }

    var host = (config.host || '').replace(/\/+$/, '');
    var projectId = config.projectId || 'default';
    var position = config.position || 'bottom-right';
    var isLeft = position === 'bottom-left';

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
    iframe.src = host + '/widget?projectId=' + encodeURIComponent(projectId) + '&position=' + encodeURIComponent(position);
    iframe.title = 'AI Chatbot Widget';
    iframe.style.width = '100%';
    iframe.style.height = '100%';
    iframe.style.border = 'none';
    iframe.style.background = 'transparent';
    iframe.style.pointerEvents = 'auto';
    iframe.setAttribute('allowtransparency', 'true');

    window.addEventListener('message', function(event) {
      if (host && event.origin !== host) return;
      if (!event.data || event.data.type !== 'ai-chatbot-resize') return;

      if (event.data.open) {
        container.style.width = '460px';
        container.style.height = '760px';
      } else {
        container.style.width = '96px';
        container.style.height = '96px';
      }
    });

    container.appendChild(iframe);
    document.body.appendChild(container);
  };
})();

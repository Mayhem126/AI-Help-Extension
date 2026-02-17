(function () {
    const originalOpen = XMLHttpRequest.prototype.open;
  
    XMLHttpRequest.prototype.open = function (method, url) {
      this._url = url;
      return originalOpen.apply(this, arguments);
    };
  
    const originalSend = XMLHttpRequest.prototype.send;
  
    XMLHttpRequest.prototype.send = function () {
      this.addEventListener("load", function () {
        try {
          if (
            this._url &&
            this._url.includes("/problems/user/") &&
            this.status === 200
          ) {
            const response = JSON.parse(this.responseText);
  
            if (response && response.data) {
              window.postMessage(
                {
                  source: "az-ai-helper",
                  type: "PROBLEM_CONTEXT",
                  payload: response.data,
                },
                "*"
              );
            }
          }
        } catch (e) {
          console.error("AZ interceptor error:", e);
        }
      });
  
      return originalSend.apply(this, arguments);
    };
  })();
  
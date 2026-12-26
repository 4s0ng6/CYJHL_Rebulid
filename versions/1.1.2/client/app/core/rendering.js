function followDisplayDensity() {
  const view = cc.view, gl = cc.game._renderContext;
  const viewport = gl?.getParameter?.(gl.MAX_VIEWPORT_DIMS);
  const maxSide = viewport ? Math.min(...viewport,
    gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), gl.getParameter(gl.MAX_TEXTURE_SIZE)) : Infinity;

  function updateRatio() {
    const longestSide = Math.max(1, window.innerWidth, window.innerHeight);
    // This Cocos version reads the cap when it sizes the canvas and maps input.
    // Keep only the GPU limit so every subsequent scene uses the current DPR.
    view._maxPixelRatio = maxSide / longestSide;
    const ratio = Math.min(window.devicePixelRatio || 1, view._maxPixelRatio);
    if (view.isRetinaEnabled() && view.getDevicePixelRatio() !== ratio) view._resizeEvent(true);
  }

  function watchDensity() {
    updateRatio();
    const query = window.matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)');
    query.addEventListener('change', watchDensity, {once: true});
  }
  watchDensity();
  window.addEventListener('resize', updateRatio);
}

// Cocos 2.x creates detached canvases for both whole labels and cached glyphs.
// Give those canvases a language of their own before measuring any text.
function followSystemFont() {
  const family = 'system-ui, sans-serif';
  const pool = cc.Label._canvasPool;
  if (pool) {
    const acquire = pool.get;
    pool.get = function () {
      const surface = acquire.call(this);
      surface.canvas.lang = 'zh-Hans-CN';
      return surface;
    };
  }
  for (const component of [cc.Label, cc.RichText]) {
    const enable = component.prototype.onEnable;
    component.prototype.onEnable = function () {
      if (!(this.font instanceof cc.BitmapFont)) {
        if (this.font) this.font = null;
        this.useSystemFont = true;
        this.fontFamily = family;
      }
      return enable.call(this);
    };
  }
}

export function installRendering(state){
  state.configureRendering = function () {
    cc.game.once(cc.game.EVENT_ENGINE_INITED, followSystemFont);
    cc.game.once(cc.game.EVENT_ENGINE_INITED, followDisplayDensity);
    // The original bootstrap preloads both box appearances. Use the retained
    // colour bundle for that preload after removing the comic resources.
    const loadBundle=cc.assetManager.loadBundle;
    cc.assetManager.loadBundle=function(name,...args){return loadBundle.call(this,name==='active_black'?'active':name,...args);};
    if (!/Android/i.test(navigator.userAgent)) return;
    // Some Android WebViews decode an image successfully but reject that image
    // as a WebGL upload source. A decoded canvas follows the reliable upload path
    // and also remains usable by Cocos' dynamic atlas and skeletal animations.
    cc.macro.ALLOW_IMAGE_BITMAP = false;
    const parser = cc.assetManager.parser;
    const decode = parser.parseImage;
    const canvasImage = function (file, options, done) {
      decode.call(parser, file, options, (err, image) => {
        if (err) return done(err);
        try {
          if (
            !(image instanceof HTMLImageElement) &&
            !(
              typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap
            )
          )
            return done(null, image);
          const canvas = document.createElement("canvas");
          canvas.width = image.naturalWidth || image.width;
          canvas.height = image.naturalHeight || image.height;
          if (!canvas.width || !canvas.height) throw Error("贴图没有有效尺寸");
          canvas.getContext("2d").drawImage(image, 0, 0);
          done(null, canvas);
        } catch (e) {
          done(e);
        }
      });
    };
    for (const ext of [
      ".png",
      ".jpg",
      ".jpeg",
      ".webp",
      ".bmp",
      ".image",
    ])
      parser.register(ext, canvasImage);
    state.renderCompatibility = "decoded-canvas";
  };

}

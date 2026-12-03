export function installRendering(state){
  state.configureRendering = function () {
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

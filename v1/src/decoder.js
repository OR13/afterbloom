// A circular radial-basis network. Each of eight hidden units contributes
// one learned signed RGBA weight per pixel for the requested structure.
const atlas = typeof Image === "function" ? new Image() : null,
  tiles = new Map();
// Same canvas drawing commands in the live page and optional CPU replay.
function designCanvas() {
  return typeof document === "undefined" ? new OffscreenCanvas(1, 1) : document.createElement("canvas");
}
let gpu, program, coeff, biome, cpu;
function decoder() {
  const c = designCanvas();
  c.width = 64;
  c.height = 80;
  try {
    const g = c.getContext("webgl2", {
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
    });
    if (!g) throw Error();
    program = g.createProgram();
    function shader(kind, src) {
      let s = g.createShader(kind);
      g.shaderSource(s, "#version 300 es\n" + src);
      g.compileShader(s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS))
        throw Error(g.getShaderInfoLog(s));
      g.attachShader(program, s);
    }
    shader(
      g.VERTEX_SHADER,
      "void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}",
    );
    shader(
      g.FRAGMENT_SHADER,
      `precision highp float;
 uniform highp sampler2D w;uniform int tile;uniform float k[8];out vec4 color;
 void main(){
 int x=int(gl_FragCoord.x)*4,y=79-int(gl_FragCoord.y)+640*tile;
 vec4 v=vec4(0.);
 for(int j=0;j<8;j++){
 for(int i=0;i<4;i++)v[i]+=k[j]*(texelFetch(w,ivec2(x+i,y+80*j),0).r*255.-80.)*2.;
 }
 color=v.a>127.?vec4(v.rgb/v.a,1.):vec4(0.);
 }`,
    );
    g.linkProgram(program);
    if (!g.getProgramParameter(program, g.LINK_STATUS)) throw Error();
    g.useProgram(program);
    coeff = g.getUniformLocation(program, "k[0]");
    biome = g.getUniformLocation(program, "tile");
    g.bindTexture(g.TEXTURE_2D, g.createTexture());
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST);
    g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, atlas);
    if (g.getError()) throw Error();
    gpu = g;
  } catch {
    let a = designCanvas();
    a.width = 256;
    a.height = 5120;
    let p = a.getContext("2d");
    p.drawImage(atlas, 0, 0);
    cpu = p.getImageData(0, 0, 256, 5120).data;
  }
}
function tile(t, s) {
  let id = t + ":" + s;
  if (tiles.has(id)) return tiles.get(id);
  let c = designCanvas();
  c.width = 64;
  c.height = 80;
  let p = c.getContext("2d"),
    k = Array.from({ length: 8 }, (_, i) =>
      Math.exp(5 * (Math.cos(((s - i) * Math.PI) / 4) - 1)),
    );
  if (gpu) {
    gpu.uniform1i(biome, t);
    gpu.uniform1fv(coeff, k);
    gpu.drawArrays(gpu.TRIANGLES, 0, 3);
    p.drawImage(gpu.canvas, 0, 0);
  } else {
    let im = p.createImageData(64, 80),
      u = im.data;
    for (let i = 0; i < u.length; i += 4) {
      let val = [0, 0, 0, 0];
      for (let j = 0; j < 8; j++)
        for (let a = 0; a < 4; a++)
          val[a] += k[j] * (cpu[((t * 8 + j) * u.length + i + a) * 4] - 80) * 2;
      if (val[3] > 127) {
        for (let a = 0; a < 3; a++) u[i + a] = (255 * val[a]) / val[3];
        u[i + 3] = 255;
      }
    }
    p.putImageData(im, 0, 0);
  }
  if (tiles.size > 200) tiles.clear();
  tiles.set(id, c);
  return c;
}

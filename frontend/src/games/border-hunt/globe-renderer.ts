import { GLOBE_DIAMETER_RATIO } from './mapGeometry'

const VERTEX_SHADER = `
  attribute vec3 position;
  attribute vec2 uv;
  uniform vec2 longitude;
  uniform vec2 latitude;
  uniform vec2 scale;
  varying vec2 texCoord;
  varying vec3 surface;

  void main() {
    float x = longitude.x * position.x - longitude.y * position.z;
    float z = longitude.y * position.x + longitude.x * position.z;
    float y = latitude.x * position.y - latitude.y * z;
    surface = vec3(x, y, latitude.y * position.y + latitude.x * z);
    texCoord = uv;
    gl_Position = vec4(surface.xy * scale, -surface.z * 0.5, 1.0);
  }
`

const FRAGMENT_SHADER = `
  precision mediump float;
  uniform sampler2D atlas;
  varying vec2 texCoord;
  varying vec3 surface;

  void main() {
    vec3 normal = normalize(surface);
    vec3 base = texture2D(atlas, texCoord).rgb;
    float shade = 0.73 + 0.27 * max(0.0, dot(normal, vec3(-0.37, 0.48, 0.79)));
    float rim = pow(1.0 - max(0.0, normal.z), 3.0);
    gl_FragColor = vec4(base * shade + vec3(0.08, 0.16, 0.20) * rim, 1.0);
  }
`

export interface GlobeView {
  longitude: number
  latitude: number
  zoom: number
}

function sphereMesh() {
  const rows = 64
  const columns = 128
  const vertices: number[] = []
  const triangles: number[] = []

  for (let row = 0; row <= rows; row++) {
    const v = row / rows
    const latitude = (0.5 - v) * Math.PI
    const radius = Math.cos(latitude)
    for (let column = 0; column <= columns; column++) {
      const u = column / columns
      const longitude = (u - 0.5) * 2 * Math.PI
      vertices.push(radius * Math.sin(longitude), Math.sin(latitude), radius * Math.cos(longitude), u, v)
      if (row === rows || column === columns) continue
      const top = row * (columns + 1) + column
      const bottom = top + columns + 1
      triangles.push(top, bottom, top + 1, top + 1, bottom, bottom + 1)
    }
  }
  return { vertices: new Float32Array(vertices), triangles: new Uint16Array(triangles) }
}

function compile(gl: WebGLRenderingContext, type: number, code: string) {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, code)
  gl.compileShader(shader)
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader
  gl.deleteShader(shader)
  return null
}

export function createGlobe(canvas: HTMLCanvasElement) {
  if (typeof WebGLRenderingContext === 'undefined') return null
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true })
  if (!gl) return null

  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER)
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER)
  const program = gl.createProgram()
  const vertices = gl.createBuffer()
  const triangles = gl.createBuffer()
  const texture = gl.createTexture()
  const dispose = () => {
    gl.deleteShader(vertex)
    gl.deleteShader(fragment)
    gl.deleteProgram(program)
    gl.deleteBuffer(vertices)
    gl.deleteBuffer(triangles)
    gl.deleteTexture(texture)
  }

  if (!vertex || !fragment || !program || !vertices || !triangles || !texture) {
    dispose()
    return null
  }
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    dispose()
    return null
  }

  const mesh = sphereMesh()
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices)
  gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangles)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.triangles, gl.STATIC_DRAW)

  const position = gl.getAttribLocation(program, 'position')
  const uv = gl.getAttribLocation(program, 'uv')
  gl.enableVertexAttribArray(position)
  gl.enableVertexAttribArray(uv)
  gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 20, 0)
  gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 20, 12)

  const longitude = gl.getUniformLocation(program, 'longitude')
  const latitude = gl.getUniformLocation(program, 'latitude')
  const scale = gl.getUniformLocation(program, 'scale')
  gl.uniform1i(gl.getUniformLocation(program, 'atlas'), 0)
  gl.enable(gl.DEPTH_TEST)
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)

  return {
    setTexture(atlas: HTMLCanvasElement) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas)
      gl.generateMipmap(gl.TEXTURE_2D)
    },
    draw(view: GlobeView) {
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      const width = Math.round(canvas.clientWidth * ratio)
      const height = Math.round(canvas.clientHeight * ratio)
      if (!width || !height || gl.isContextLost()) return
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      const diameter = Math.min(width, height) * GLOBE_DIAMETER_RATIO * view.zoom
      gl.viewport(0, 0, width, height)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.uniform2f(longitude, Math.cos(view.longitude), Math.sin(view.longitude))
      gl.uniform2f(latitude, Math.cos(view.latitude), Math.sin(view.latitude))
      gl.uniform2f(scale, diameter / width, diameter / height)
      gl.drawElements(gl.TRIANGLES, mesh.triangles.length, gl.UNSIGNED_SHORT, 0)
    },
    dispose,
  }
}

/**
 * Created by ghassaei on 2/24/16.
 * Refactored by Clint Wang on 11/12/25
*/

// Assuming GLBoilerPlate is imported or defined elsewhere:
import { GLBoilerPlate } from "./GLBoilerPlate";

export class GPUMath {
  private gl: WebGLRenderingContext;
  private canvas: HTMLCanvasElement;
  private glBoilerplate: ReturnType<typeof GLBoilerPlate>;

  public programs: Record<
    string,
    { program: WebGLProgram; uniforms: Record<string, WebGLUniformLocation | null> }
  > = {};
  public textures: Record<string, WebGLTexture> = {};
  public frameBuffers: Record<string, WebGLFramebuffer> = {};
  public index = 0;

  constructor(canvasId: string = "gpuMathCanvas") {
    this.canvas = document.getElementById(canvasId) as HTMLCanvasElement;
    if (!this.canvas) throw new Error(`Canvas element with id "${canvasId}" not found`);

    const gl = (this.canvas.getContext("webgl", { antialias: false }) ||
      this.canvas.getContext("experimental-webgl", { antialias: false })) as WebGLRenderingContext;

    if (!gl) throw new Error("WebGL not supported on this browser/system");

    const floatTextures = gl.getExtension("OES_texture_float");
    if (!floatTextures) this.notSupported();

    gl.disable(gl.DEPTH_TEST);

    this.gl = gl;
    this.glBoilerplate = GLBoilerPlate();

    const maxTextures = gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS);
    console.log(`${maxTextures} textures max`);
  }

  /** Handle unsupported features gracefully */
  private notSupported(): void {
    alert("Floating point textures are not supported on your system");
  }

  /** Reset all GPU state managed by GPUMath */
  public reset(): void {
    this.programs = {};
    this.frameBuffers = {};
    this.textures = {};
    this.index = 0;
  }

  /** Create a WebGL program from shader sources */
  public createProgram(programName: string, vertexShader: string, fragmentShader: string): void {
    const { gl, glBoilerplate } = this;
    const existing = this.programs[programName];
    if (existing) {
      gl.useProgram(existing.program);
      console.warn(`Program "${programName}" already exists`);
      return;
    }

    const program = glBoilerplate.createProgramFromSource(gl, vertexShader, fragmentShader);
    gl.useProgram(program);
    glBoilerplate.loadVertexData(gl, program);

    this.programs[programName] = { program, uniforms: {} };
  }

  /** Initialize texture from data */
  public initTextureFromData(
    name: string,
    width: number,
    height: number,
    typeName: keyof WebGLRenderingContextBase,
    data: Float32Array | Uint8Array | null,
    shouldReplace = false
  ): void {
    const { gl, glBoilerplate } = this;

    const existing = this.textures[name];
    if (existing) {
      if (!shouldReplace) {
        console.warn(`Texture "${name}" already exists`);
        return;
      }
      gl.deleteTexture(existing);
    }

    const texture = glBoilerplate.makeTexture(gl, width, height, (gl as any)[typeName], data);
    this.textures[name] = texture;
  }

  /** Initialize framebuffer for a texture */
  public initFrameBufferForTexture(textureName: string, shouldReplace = false): void {
    const { gl } = this;
    const existing = this.frameBuffers[textureName];
    if (existing) {
      if (!shouldReplace) {
        console.warn(`Framebuffer already exists for texture "${textureName}"`);
        return;
      }
      gl.deleteFramebuffer(existing);
    }

    const texture = this.textures[textureName];
    if (!texture) {
      console.warn(`Texture "${textureName}" does not exist`);
      return;
    }

    const framebuffer = gl.createFramebuffer();
    if (!framebuffer) throw new Error("Failed to create framebuffer");

    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);

    const check = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (check !== gl.FRAMEBUFFER_COMPLETE) this.notSupported();

    this.frameBuffers[textureName] = framebuffer;
  }

  /** Set a uniform variable for a program */
  public setUniformForProgram(
    programName: string,
    name: string,
    val: number | number[],
    type: "1f" | "2f" | "3f" | "1i"
  ): void {
    const { gl } = this;
    const program = this.programs[programName];
    if (!program) {
      console.warn(`No program with name "${programName}"`);
      return;
    }

    const uniforms = program.uniforms;
    let location = uniforms[name];
    if (!location) {
      location = gl.getUniformLocation(program.program, name);
      uniforms[name] = location;
    }
    if (!location) return;

    switch (type) {
      case "1f":
        gl.uniform1f(location, val as number);
        break;
      case "2f":
        gl.uniform2f(location, (val as number[])[0], (val as number[])[1]);
        break;
      case "3f":
        gl.uniform3f(location, (val as number[])[0], (val as number[])[1], (val as number[])[2]);
        break;
      case "1i":
        gl.uniform1i(location, val as number);
        break;
      default:
        console.warn(`Unsupported uniform type: ${type}`);
    }
  }

  /** Update WebGL viewport and canvas size */
  public setSize(width: number, height: number): void {
    const { gl, canvas } = this;
    gl.viewport(0, 0, width, height);

    // Set the actual drawing buffer size
    canvas.width = width;
    canvas.height = height;

    // Optionally set display size for layout
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }

  /** Use a program by name */
  public setProgram(programName: string): void {
    const program = this.programs[programName];
    if (program) this.gl.useProgram(program.program);
  }

  /** Execute one GPU computation step */
  public step(programName: string, inputTextures: string[], outputTexture: string, time?: number): void {
    const { gl } = this;
    const program = this.programs[programName];
    if (!program) {
      console.warn(`Program "${programName}" not found`);
      return;
    }

    gl.useProgram(program.program);
    if (time !== undefined) this.setUniformForProgram(programName, "u_time", time, "1f");

    const framebuffer = this.frameBuffers[outputTexture];
    if (!framebuffer) throw new Error(`Framebuffer for "${outputTexture}" not found`);

    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);

    inputTextures.forEach((texName, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, this.textures[texName]);
    });

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** Swap 2 textures */
  public swapTextures(texture1: string, texture2: string): void {
    [this.textures[texture1], this.textures[texture2]] = [this.textures[texture2], this.textures[texture1]];
    [this.frameBuffers[texture1], this.frameBuffers[texture2]] = [
      this.frameBuffers[texture2],
      this.frameBuffers[texture1],
    ];
  }

  /** Swap 3 textures (cyclic) */
  public swap3Textures(texture1: string, texture2: string, texture3: string): void {
    const tTex = this.textures[texture3];
    this.textures[texture3] = this.textures[texture2];
    this.textures[texture2] = this.textures[texture1];
    this.textures[texture1] = tTex;

    const tFB = this.frameBuffers[texture3];
    this.frameBuffers[texture3] = this.frameBuffers[texture2];
    this.frameBuffers[texture2] = this.frameBuffers[texture1];
    this.frameBuffers[texture1] = tFB;
  }

  /** Check if framebuffer is ready */
  public readyToRead(): boolean {
    return this.gl.checkFramebufferStatus(this.gl.FRAMEBUFFER) === this.gl.FRAMEBUFFER_COMPLETE;
  }

  /** Read pixels into a buffer */
  public readPixels(xMin: number, yMin: number, width: number, height: number, array: Uint8Array): void {
    this.gl.readPixels(xMin, yMin, width, height, this.gl.RGBA, this.gl.UNSIGNED_BYTE, array);
  }
}

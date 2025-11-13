/**
 * Created by ghassaei on 10/7/16.
 * Refactored to TypeScript
 */
import {GPUMath} from "@/simulation/lib/GPUMath";
import {Color, Vector3} from "three";
import { Globals, Node, Edge, Face, Crease, Model, VideoAnimator, Controls } from "@/simulation/models/models";
import centerTexture from "@/simulation/shaders/centerTexture.frag.glsl";
import copyTexture from "@/simulation/shaders/copyTexture.frag.glsl";
import normalCalc from "@/simulation/shaders/normalCalc.frag.glsl";
import packToBytesShader from "@/simulation/shaders/packToBytesShader.frag.glsl";
import positionCalcShader from "@/simulation/shaders/positionCalcShader.frag.glsl";
import positionCalcVerletShader from "@/simulation/shaders/positionCalcVerletShader.frag.glsl";
import thetaCalcShader from "@/simulation/shaders/thetaCalcShader.frag.glsl";
import updateCreaseGeo from "@/simulation/shaders/updateCreaseGeo.frag.glsl";
import velocityCalcShader from "@/simulation/shaders/velocityCalcShader.frag.glsl";
import velocityCalcVerletShader from "@/simulation/shaders/velocityCalcVerletShader.frag.glsl";
import vertexShader from "@/simulation/shaders/vertexShader.vert.glsl";
import zeroTexture from "@/simulation/shaders/zeroTexture.frag.glsl";
import zeroThetaTexture from "@/simulation/shaders/zeroThetaTexture.frag.glsl";


interface DynamicSolver {
  syncNodesAndEdges(): void;
  updateFixed(): void;
  solve(numSteps?: number): void;
  render(): void;
  reset(): void;
}

function initDynamicSolver(globals: Globals): DynamicSolver {
  globals.gpuMath = new GPUMath();

  let nodes: Node[];
  let edges: Edge[];
  let faces: Face[];
  let creases: Crease[];
  let positions: Float32Array;
  let colors: Float32Array;

  let originalPosition: Float32Array;
  let position: Float32Array;
  let lastPosition: Float32Array;
  let lastLastPosition: Float32Array; // for verlet integration
  let velocity: Float32Array;
  let lastVelocity: Float32Array;
  let externalForces: Float32Array;
  let mass: Float32Array;
  let meta: Float32Array; // [beamMetaIndex, numBeams, nodeCreaseMetaIndex, numCreases]
  let meta2: Float32Array; // [nodeFaceMetaIndex, numFaces]
  let beamMeta: Float32Array; // [K, D, length, otherNodeIndex]

  let normals: Float32Array;
  let faceVertexIndices: Float32Array; // [a,b,c] textureDimFaces
  let nominalTriangles: Float32Array; // [angleA, angleB, angleC]
  let nodeFaceMeta: Float32Array; // [faceIndex, a, b, c] textureNodeFaces
  let creaseMeta: Float32Array; // [k, d, targetTheta, -] textureDimCreases
  let creaseMeta2: Float32Array; // [node1Index, node2Index, node3index, node4index]
  let nodeCreaseMeta: Float32Array; // [creaseIndex (thetaIndex), nodeIndex (1/2/3/4), -, -]
  let creaseGeo: Float32Array; // [h1, h2, coef1, coef2]
  let creaseVectors: Float32Array; // indices of crease nodes
  let theta: Float32Array; // [theta, w, normalIndex1, normalIndex2]
  let lastTheta: Float32Array; // [theta, w, normalIndex1, normalIndex2]

  function syncNodesAndEdges(): void {
    nodes = globals.model.getNodes();
    edges = globals.model.getEdges();
    faces = globals.model.getFaces();
    creases = globals.model.getCreases();

    positions = globals.model.getPositionsArray();
    colors = globals.model.getColorsArray();

    initTypedArrays();
    initTexturesAndPrograms(globals.gpuMath);
    setSolveParams();
  }

  let programsInited = false; // flag for initial setup

  let textureDim = 0;
  let textureDimEdges = 0;
  let textureDimFaces = 0;
  let textureDimCreases = 0;
  let textureDimNodeCreases = 0;
  let textureDimNodeFaces = 0;

  function reset(): void {
    globals.gpuMath.step("zeroTexture", [], "u_position");
    globals.gpuMath.step("zeroTexture", [], "u_lastPosition");
    globals.gpuMath.step("zeroTexture", [], "u_lastLastPosition");
    globals.gpuMath.step("zeroTexture", [], "u_velocity");
    globals.gpuMath.step("zeroTexture", [], "u_lastVelocity");
    globals.gpuMath.step("zeroThetaTexture", ["u_lastTheta"], "u_theta");
    globals.gpuMath.step("zeroThetaTexture", ["u_theta"], "u_lastTheta");
    render();
  }

  function solve(_numSteps?: number): void {
    if (globals.shouldAnimateFoldPercent) {
      globals.creasePercent = globals.videoAnimator.nextFoldAngle(0);
      globals.controls.updateCreasePercent();
      setCreasePercent(globals.creasePercent);
      globals.shouldChangeCreasePercent = true;
    }

    if (globals.forceHasChanged) {
      updateExternalForces();
      globals.forceHasChanged = false;
    }
    if (globals.fixedHasChanged) {
      updateFixed();
      globals.fixedHasChanged = false;
    }
    if (globals.nodePositionHasChanged) {
      updateLastPosition();
      globals.nodePositionHasChanged = false;
    }
    if (globals.creaseMaterialHasChanged) {
      updateCreasesMeta();
      globals.creaseMaterialHasChanged = false;
    }
    if (globals.materialHasChanged) {
      updateMaterials();
      globals.materialHasChanged = false;
    }
    if (globals.shouldChangeCreasePercent) {
      setCreasePercent(globals.creasePercent);
      globals.shouldChangeCreasePercent = false;
    }
    if (globals.shouldCenterGeo) {
      const avgPosition = getAvgPosition();
      globals.gpuMath.setProgram("centerTexture");
      globals.gpuMath.setUniformForProgram("centerTexture", "u_center",
        [avgPosition.x, avgPosition.y, avgPosition.z], "3f");
      globals.gpuMath.step("centerTexture", ["u_lastPosition"], "u_position");
      if (globals.integrationType === "verlet") {
        globals.gpuMath.step("copyTexture", ["u_position"], "u_lastLastPosition");
      }
      globals.gpuMath.swapTextures("u_position", "u_lastPosition");
      globals.gpuMath.step("zeroTexture", [], "u_lastVelocity");
      globals.gpuMath.step("zeroTexture", [], "u_velocity");
      globals.shouldCenterGeo = false;
    }

    const numSteps = _numSteps ?? globals.numSteps;
    for (let j = 0; j < numSteps; j++) {
      solveStep();
    }
    render();
  }

  function solveStep(): void {
    const gpuMath = globals.gpuMath;

    gpuMath.setProgram("normalCalc");
    gpuMath.setSize(textureDimFaces, textureDimFaces);
    gpuMath.step("normalCalc", ["u_faceVertexIndices", "u_lastPosition", "u_originalPosition"], "u_normals");

    gpuMath.setProgram("thetaCalc");
    gpuMath.setSize(textureDimCreases, textureDimCreases);
    gpuMath.step("thetaCalc", ["u_normals", "u_lastTheta", "u_creaseVectors", "u_lastPosition",
      "u_originalPosition"], "u_theta");

    gpuMath.setProgram("updateCreaseGeo");
    gpuMath.step("updateCreaseGeo", ["u_lastPosition", "u_originalPosition", "u_creaseMeta2"], "u_creaseGeo");

    if (globals.integrationType === "verlet") {
      gpuMath.setProgram("positionCalcVerlet");
      gpuMath.setSize(textureDim, textureDim);
      gpuMath.step("positionCalcVerlet", ["u_lastPosition", "u_lastLastPosition", "u_lastVelocity", "u_originalPosition", "u_externalForces",
        "u_mass", "u_meta", "u_beamMeta", "u_creaseMeta", "u_nodeCreaseMeta", "u_normals", "u_theta", "u_creaseGeo",
        "u_meta2", "u_nodeFaceMeta", "u_nominalTriangles"], "u_position");
      gpuMath.step("velocityCalcVerlet", ["u_position", "u_lastPosition", "u_mass"], "u_velocity");
      gpuMath.swapTextures("u_lastPosition", "u_lastLastPosition");
    } else {
      gpuMath.setProgram("velocityCalc");
      gpuMath.setSize(textureDim, textureDim);
      gpuMath.step("velocityCalc", ["u_lastPosition", "u_lastVelocity", "u_originalPosition", "u_externalForces",
        "u_mass", "u_meta", "u_beamMeta", "u_creaseMeta", "u_nodeCreaseMeta", "u_normals", "u_theta", "u_creaseGeo",
        "u_meta2", "u_nodeFaceMeta", "u_nominalTriangles"], "u_velocity");
      gpuMath.step("positionCalc", ["u_velocity", "u_lastPosition", "u_mass"], "u_position");
    }

    gpuMath.swapTextures("u_theta", "u_lastTheta");
    gpuMath.swapTextures("u_velocity", "u_lastVelocity");
    gpuMath.swapTextures("u_position", "u_lastPosition");
  }

  const errorOutput = document.getElementById("globalError") as HTMLElement;

  function getAvgPosition(): Vector3 {
    let xavg = 0;
    let yavg = 0;
    let zavg = 0;
    for (let i = 0; i < positions.length; i += 3) {
      xavg += positions[i];
      yavg += positions[i + 1];
      zavg += positions[i + 2];
    }
    const avgPosition = new Vector3(xavg, yavg, zavg);
    avgPosition.multiplyScalar(3 / positions.length);
    return avgPosition;
  }

  function render(): void {
    const vectorLength = 4;
    globals.gpuMath.setProgram("packToBytes");
    globals.gpuMath.setUniformForProgram("packToBytes", "u_vectorLength", vectorLength, "1f");
    globals.gpuMath.setUniformForProgram("packToBytes", "u_floatTextureDim", [textureDim, textureDim], "2f");
    globals.gpuMath.setSize(textureDim * vectorLength, textureDim);
    globals.gpuMath.step("packToBytes", ["u_lastPosition"], "outputBytes");

    if (globals.gpuMath.readyToRead()) {
      const numPixels = nodes.length * vectorLength;
      const height = Math.ceil(numPixels / (textureDim * vectorLength));
      const pixels = new Uint8Array(height * textureDim * 4 * vectorLength);
      globals.gpuMath.readPixels(0, 0, textureDim * vectorLength, height, pixels);
      const parsedPixels = new Float32Array(pixels.buffer);
      let globalError = 0;
      const shouldUpdateColors = globals.colorMode === "axialStrain";

      for (let i = 0; i < nodes.length; i++) {
        const rgbaIndex = i * vectorLength;
        let nodeError = parsedPixels[rgbaIndex + 3] * 100;
        globalError += nodeError;
        const nodePosition = new Vector3(
          parsedPixels[rgbaIndex],
          parsedPixels[rgbaIndex + 1],
          parsedPixels[rgbaIndex + 2]
        );
        nodePosition.add(nodes[i]._originalPosition);
        positions[3 * i] = nodePosition.x;
        positions[3 * i + 1] = nodePosition.y;
        positions[3 * i + 2] = nodePosition.z;

        if (shouldUpdateColors) {
          if (nodeError > globals.strainClip) nodeError = globals.strainClip;
          const scaledVal = (1 - nodeError / globals.strainClip) * 0.7;
          const color = new Color();
          color.setHSL(scaledVal, 1, 0.5);
          colors[3 * i] = color.r;
          colors[3 * i + 1] = color.g;
          colors[3 * i + 2] = color.b;
        }
      }
      if (errorOutput) {
        errorOutput.innerHTML = ((globalError / nodes.length).toFixed(7) + " %");
      }
    } else {
      console.log("shouldn't be here");
    }
  }

  function setSolveParams(): void {
    const dt = calcDt();
    const deltaTElement = document.getElementById("deltaT");
    if (deltaTElement) {
      deltaTElement.innerHTML = dt.toString();
    }
    globals.gpuMath.setProgram("thetaCalc");
    globals.gpuMath.setUniformForProgram("thetaCalc", "u_dt", dt, "1f");
    globals.gpuMath.setProgram("velocityCalc");
    globals.gpuMath.setUniformForProgram("velocityCalc", "u_dt", dt, "1f");
    globals.gpuMath.setProgram("positionCalcVerlet");
    globals.gpuMath.setUniformForProgram("positionCalcVerlet", "u_dt", dt, "1f");
    globals.gpuMath.setProgram("positionCalc");
    globals.gpuMath.setUniformForProgram("positionCalc", "u_dt", dt, "1f");
    globals.gpuMath.setProgram("velocityCalcVerlet");
    globals.gpuMath.setUniformForProgram("velocityCalcVerlet", "u_dt", dt, "1f");
    globals.controls.setDeltaT(dt);
  }

  function calcDt(): number {
    let maxFreqNat = 0;
    for (const beam of edges) {
      const freq = beam.getNaturalFrequency();
      if (freq > maxFreqNat) maxFreqNat = freq;
    }
    return (1 / (2 * Math.PI * maxFreqNat)) * 0.9; // 0.9 of max delta t for good measure
  }

  function initTexturesAndPrograms(gpuMath: GPUMath): void {

    gpuMath.initTextureFromData("u_position", textureDim, textureDim, "FLOAT", position, true);
    gpuMath.initTextureFromData("u_lastPosition", textureDim, textureDim, "FLOAT", lastPosition, true);
    gpuMath.initTextureFromData("u_lastLastPosition", textureDim, textureDim, "FLOAT", lastLastPosition, true);
    gpuMath.initTextureFromData("u_velocity", textureDim, textureDim, "FLOAT", velocity, true);
    gpuMath.initTextureFromData("u_lastVelocity", textureDim, textureDim, "FLOAT", lastVelocity, true);
    gpuMath.initTextureFromData("u_theta", textureDimCreases, textureDimCreases, "FLOAT", theta, true);
    gpuMath.initTextureFromData("u_lastTheta", textureDimCreases, textureDimCreases, "FLOAT", lastTheta, true);
    gpuMath.initTextureFromData("u_normals", textureDimFaces, textureDimFaces, "FLOAT", normals, true);

    gpuMath.initFrameBufferForTexture("u_position", true);
    gpuMath.initFrameBufferForTexture("u_lastPosition", true);
    gpuMath.initFrameBufferForTexture("u_lastLastPosition", true);
    gpuMath.initFrameBufferForTexture("u_velocity", true);
    gpuMath.initFrameBufferForTexture("u_lastVelocity", true);
    gpuMath.initFrameBufferForTexture("u_theta", true);
    gpuMath.initFrameBufferForTexture("u_lastTheta", true);
    gpuMath.initFrameBufferForTexture("u_normals", true);

    gpuMath.initTextureFromData("u_meta", textureDim, textureDim, "FLOAT", meta, true);
    gpuMath.initTextureFromData("u_meta2", textureDim, textureDim, "FLOAT", meta2, true);
    gpuMath.initTextureFromData("u_nominalTrinagles", textureDimFaces, textureDimFaces, "FLOAT", nominalTriangles, true);
    gpuMath.initTextureFromData("u_nodeCreaseMeta", textureDimNodeCreases, textureDimNodeCreases, "FLOAT", nodeCreaseMeta, true);
    gpuMath.initTextureFromData("u_creaseMeta2", textureDimCreases, textureDimCreases, "FLOAT", creaseMeta2, true);
    gpuMath.initTextureFromData("u_nodeFaceMeta", textureDimNodeFaces, textureDimNodeFaces, "FLOAT", nodeFaceMeta, true);
    gpuMath.initTextureFromData("u_creaseGeo", textureDimCreases, textureDimCreases, "FLOAT", creaseGeo, true);
    gpuMath.initFrameBufferForTexture("u_creaseGeo", true);
    gpuMath.initTextureFromData("u_faceVertexIndices", textureDimFaces, textureDimFaces, "FLOAT", faceVertexIndices, true);
    gpuMath.initTextureFromData("u_nominalTriangles", textureDimFaces, textureDimFaces, "FLOAT", nominalTriangles, true);

    // Position calculation programs
    gpuMath.createProgram("positionCalc", vertexShader, positionCalcShader);
    gpuMath.setUniformForProgram("positionCalc", "u_velocity", 0, "1i");
    gpuMath.setUniformForProgram("positionCalc", "u_lastPosition", 1, "1i");
    gpuMath.setUniformForProgram("positionCalc", "u_mass", 2, "1i");
    gpuMath.setUniformForProgram("positionCalc", "u_textureDim", [textureDim, textureDim], "2f");

    gpuMath.createProgram("velocityCalcVerlet", vertexShader, velocityCalcVerletShader);
    gpuMath.setUniformForProgram("velocityCalcVerlet", "u_position", 0, "1i");
    gpuMath.setUniformForProgram("velocityCalcVerlet", "u_lastPosition", 1, "1i");
    gpuMath.setUniformForProgram("velocityCalcVerlet", "u_mass", 2, "1i");
    gpuMath.setUniformForProgram("velocityCalcVerlet", "u_textureDim", [textureDim, textureDim], "2f");

    // Velocity calculation
    gpuMath.createProgram("velocityCalc", vertexShader, velocityCalcShader);
    const velocityUniforms: [string, number][] = [
      ["u_lastPosition", 0], ["u_lastVelocity", 1], ["u_originalPosition", 2],
      ["u_externalForces", 3], ["u_mass", 4], ["u_meta", 5], ["u_beamMeta", 6],
      ["u_creaseMeta", 7], ["u_nodeCreaseMeta", 8], ["u_normals", 9], ["u_theta", 10],
      ["u_creaseGeo", 11], ["u_meta2", 12], ["u_nodeFaceMeta", 13], ["u_nominalTriangles", 14]
    ];
    velocityUniforms.forEach(([name, val]) => {
      gpuMath.setUniformForProgram("velocityCalc", name, val, "1i");
    });
    gpuMath.setUniformForProgram("velocityCalc", "u_textureDim", [textureDim, textureDim], "2f");
    gpuMath.setUniformForProgram("velocityCalc", "u_textureDimEdges", [textureDimEdges, textureDimEdges], "2f");
    gpuMath.setUniformForProgram("velocityCalc", "u_textureDimFaces", [textureDimFaces, textureDimFaces], "2f");
    gpuMath.setUniformForProgram("velocityCalc", "u_textureDimCreases", [textureDimCreases, textureDimCreases], "2f");
    gpuMath.setUniformForProgram("velocityCalc", "u_textureDimNodeCreases", [textureDimNodeCreases, textureDimNodeCreases], "2f");
    gpuMath.setUniformForProgram("velocityCalc", "u_textureDimNodeFaces", [textureDimNodeFaces, textureDimNodeFaces], "2f");
    gpuMath.setUniformForProgram("velocityCalc", "u_creasePercent", globals.creasePercent, "1f");
    gpuMath.setUniformForProgram("velocityCalc", "u_axialStiffness", globals.axialStiffness, "1f");
    gpuMath.setUniformForProgram("velocityCalc", "u_faceStiffness", globals.faceStiffness, "1f");
    gpuMath.setUniformForProgram("velocityCalc", "u_calcFaceStrain", globals.calcFaceStrain, "1f");

    // Position calculation Verlet
    gpuMath.createProgram("positionCalcVerlet", vertexShader, positionCalcVerletShader);
    const verletUniforms: [string, number][] = [
      ["u_lastPosition", 0], ["u_lastLastPosition", 1], ["u_lastVelocity", 2],
      ["u_originalPosition", 3], ["u_externalForces", 4], ["u_mass", 5], ["u_meta", 6],
      ["u_beamMeta", 7], ["u_creaseMeta", 8], ["u_nodeCreaseMeta", 9], ["u_normals", 10],
      ["u_theta", 11], ["u_creaseGeo", 12], ["u_meta2", 13], ["u_nodeFaceMeta", 14],
      ["u_nominalTriangles", 15]
    ];
    verletUniforms.forEach(([name, val]) => {
      gpuMath.setUniformForProgram("positionCalcVerlet", name, val, "1i");
    });
    gpuMath.setUniformForProgram("positionCalcVerlet", "u_textureDim", [textureDim, textureDim], "2f");
    gpuMath.setUniformForProgram("positionCalcVerlet", "u_textureDimEdges", [textureDimEdges, textureDimEdges], "2f");
    gpuMath.setUniformForProgram("positionCalcVerlet", "u_textureDimFaces", [textureDimFaces, textureDimFaces], "2f");
    gpuMath.setUniformForProgram("positionCalcVerlet", "u_textureDimCreases", [textureDimCreases, textureDimCreases], "2f");
    gpuMath.setUniformForProgram("positionCalcVerlet", "u_textureDimNodeCreases", [textureDimNodeCreases, textureDimNodeCreases], "2f");
    gpuMath.setUniformForProgram("positionCalcVerlet", "u_textureDimNodeFaces", [textureDimNodeFaces, textureDimNodeFaces], "2f");
    gpuMath.setUniformForProgram("positionCalcVerlet", "u_creasePercent", globals.creasePercent, "1f");
    gpuMath.setUniformForProgram("positionCalcVerlet", "u_axialStiffness", globals.axialStiffness, "1f");
    gpuMath.setUniformForProgram("positionCalcVerlet", "u_faceStiffness", globals.faceStiffness, "1f");
    gpuMath.setUniformForProgram("positionCalcVerlet", "u_calcFaceStrain", globals.calcFaceStrain, "1f");

    // Theta calculation
    gpuMath.createProgram("thetaCalc", vertexShader, thetaCalcShader);
    gpuMath.setUniformForProgram("thetaCalc", "u_normals", 0, "1i");
    gpuMath.setUniformForProgram("thetaCalc", "u_lastTheta", 1, "1i");
    gpuMath.setUniformForProgram("thetaCalc", "u_creaseVectors", 2, "1i");
    gpuMath.setUniformForProgram("thetaCalc", "u_lastPosition", 3, "1i");
    gpuMath.setUniformForProgram("thetaCalc", "u_originalPosition", 4, "1i");
    gpuMath.setUniformForProgram("thetaCalc", "u_textureDim", [textureDim, textureDim], "2f");
    gpuMath.setUniformForProgram("thetaCalc", "u_textureDimFaces", [textureDimFaces, textureDimFaces], "2f");
    gpuMath.setUniformForProgram("thetaCalc", "u_textureDimCreases", [textureDimCreases, textureDimCreases], "2f");

    // Normal calculation
    gpuMath.createProgram("normalCalc", vertexShader, normalCalc);
    gpuMath.setUniformForProgram("normalCalc", "u_faceVertexIndices", 0, "1i");
    gpuMath.setUniformForProgram("normalCalc", "u_lastPosition", 1, "1i");
    gpuMath.setUniformForProgram("normalCalc", "u_originalPosition", 2, "1i");
    gpuMath.setUniformForProgram("normalCalc", "u_textureDim", [textureDim, textureDim], "2f");
    gpuMath.setUniformForProgram("normalCalc", "u_textureDimFaces", [textureDimFaces, textureDimFaces], "2f");

    // Utility programs
    gpuMath.createProgram("packToBytes", vertexShader, packToBytesShader);
    gpuMath.initTextureFromData("outputBytes", textureDim * 4, textureDim, "UNSIGNED_BYTE", null, true);
    gpuMath.initFrameBufferForTexture("outputBytes", true);
    gpuMath.setUniformForProgram("packToBytes", "u_floatTextureDim", [textureDim, textureDim], "2f");
    gpuMath.setUniformForProgram("packToBytes", "u_floatTexture", 0, "1i");

    gpuMath.createProgram("zeroTexture", vertexShader, zeroTexture);
    gpuMath.createProgram("zeroThetaTexture", vertexShader, zeroThetaTexture);
    gpuMath.setUniformForProgram("zeroThetaTexture", "u_theta", 0, "1i");
    gpuMath.setUniformForProgram("zeroThetaTexture", "u_textureDimCreases", [textureDimCreases, textureDimCreases], "2f");

    gpuMath.createProgram("centerTexture", vertexShader, centerTexture);
    gpuMath.setUniformForProgram("centerTexture", "u_lastPosition", 0, "1i");
    gpuMath.setUniformForProgram("centerTexture", "u_textureDim", [textureDim, textureDim], "2f");

    gpuMath.createProgram("copyTexture", vertexShader, copyTexture);
    gpuMath.setUniformForProgram("copyTexture", "u_orig", 0, "1i");
    gpuMath.setUniformForProgram("copyTexture", "u_textureDim", [textureDim, textureDim], "2f");

    gpuMath.createProgram("updateCreaseGeo", vertexShader, updateCreaseGeo);
    gpuMath.setUniformForProgram("updateCreaseGeo", "u_lastPosition", 0, "1i");
    gpuMath.setUniformForProgram("updateCreaseGeo", "u_originalPosition", 1, "1i");
    gpuMath.setUniformForProgram("updateCreaseGeo", "u_creaseMeta2", 2, "1i");
    gpuMath.setUniformForProgram("updateCreaseGeo", "u_textureDim", [textureDim, textureDim], "2f");
    gpuMath.setUniformForProgram("updateCreaseGeo", "u_textureDimCreases", [textureDimCreases, textureDimCreases], "2f");

    gpuMath.setSize(textureDim, textureDim);

    programsInited = true;
  }

  function calcTextureSize(numNodes: number): number {
    if (numNodes === 1) return 2;
    for (let i = 0; i < numNodes; i++) {
      if (Math.pow(2, 2 * i) >= numNodes) {
        return Math.pow(2, i);
      }
    }
    console.warn(`no texture size found for ${numNodes} items`);
    return 2;
  }

  function updateMaterials(initing?: boolean): void {
    let index = 0;
    for (let i = 0; i < nodes.length; i++) {
      if (initing) {
        meta[4 * i] = index;
        meta[4 * i + 1] = nodes[i].numBeams();
      }
      for (let j = 0; j < nodes[i].beams.length; j++) {
        const beam = nodes[i].beams[j];
        beamMeta[4 * index] = beam.getK();
        beamMeta[4 * index + 1] = beam.getD();
        if (initing) {
          beamMeta[4 * index + 2] = beam.getLength();
          beamMeta[4 * index + 3] = beam.getOtherNode(nodes[i]).getIndex();
        }
        index += 1;
      }
    }
    globals.gpuMath.initTextureFromData("u_beamMeta", textureDimEdges, textureDimEdges, "FLOAT", beamMeta, true);

    if (programsInited) {
      globals.gpuMath.setProgram("velocityCalc");
      globals.gpuMath.setUniformForProgram("velocityCalc", "u_axialStiffness", globals.axialStiffness, "1f");
      globals.gpuMath.setUniformForProgram("velocityCalc", "u_faceStiffness", globals.faceStiffness, "1f");
      globals.gpuMath.setProgram("positionCalcVerlet");
      globals.gpuMath.setUniformForProgram("positionCalcVerlet", "u_axialStiffness", globals.axialStiffness, "1f");
      globals.gpuMath.setUniformForProgram("positionCalcVerlet", "u_faceStiffness", globals.faceStiffness, "1f");
      setSolveParams(); // recalc dt
    }
  }

  function updateExternalForces(): void {
    for (let i = 0; i < nodes.length; i++) {
      const externalForce = nodes[i].getExternalForce();
      externalForces[4 * i] = externalForce.x;
      externalForces[4 * i + 1] = externalForce.y;
      externalForces[4 * i + 2] = externalForce.z;
    }
    globals.gpuMath.initTextureFromData("u_externalForces", textureDim, textureDim, "FLOAT", externalForces, true);
  }

  function updateFixed(): void {
    for (let i = 0; i < nodes.length; i++) {
      mass[4 * i + 1] = nodes[i].isFixed() ? 1 : 0;
    }
    globals.gpuMath.initTextureFromData("u_mass", textureDim, textureDim, "FLOAT", mass, true);
  }

  function updateOriginalPosition(): void {
    for (let i = 0; i < nodes.length; i++) {
      const origPosition = nodes[i].getOriginalPosition();
      originalPosition[4 * i] = origPosition.x;
      originalPosition[4 * i + 1] = origPosition.y;
      originalPosition[4 * i + 2] = origPosition.z;
    }
    globals.gpuMath.initTextureFromData("u_originalPosition", textureDim, textureDim, "FLOAT", originalPosition, true);
  }

  function updateCreaseVectors(): void {
    for (let i = 0; i < creases.length; i++) {
      const rgbaIndex = i * 4;
      const nodes = creases[i].edge.nodes;
      creaseVectors[rgbaIndex] = nodes[0].getIndex();
      creaseVectors[rgbaIndex + 1] = nodes[1].getIndex();
    }
    globals.gpuMath.initTextureFromData("u_creaseVectors", textureDimCreases, textureDimCreases, "FLOAT", creaseVectors, true);
  }

  function updateCreasesMeta(initing?: boolean): void {
    for (let i = 0; i < creases.length; i++) {
      const crease = creases[i];
      creaseMeta[i * 4] = crease.getK();
      if (initing) creaseMeta[i * 4 + 2] = crease.getTargetTheta();
    }
    globals.gpuMath.initTextureFromData("u_creaseMeta", textureDimCreases, textureDimCreases, "FLOAT", creaseMeta, true);
  }

  function updateLastPosition(): void {
    for (let i = 0; i < nodes.length; i++) {
      const _position = nodes[i].getRelativePosition();
      lastPosition[4 * i] = _position.x;
      lastPosition[4 * i + 1] = _position.y;
      lastPosition[4 * i + 2] = _position.z;
    }
    globals.gpuMath.initTextureFromData("u_lastPosition", textureDim, textureDim, "FLOAT", lastPosition, true);
    globals.gpuMath.initFrameBufferForTexture("u_lastPosition", true);
  }

  function setCreasePercent(percent: number): void {
    if (!programsInited) return;
    globals.gpuMath.setProgram("velocityCalc");
    globals.gpuMath.setUniformForProgram("velocityCalc", "u_creasePercent", percent, "1f");
    globals.gpuMath.setProgram("positionCalcVerlet");
    globals.gpuMath.setUniformForProgram("positionCalcVerlet", "u_creasePercent", percent, "1f");
  }

  function initTypedArrays(): void {
    textureDim = calcTextureSize(nodes.length);

    const numNodeFaces = 0;
    const nodeFaces: number[][] = [];
    let totalNodeFaces = 0;

    for (let i = 0; i < nodes.length; i++) {
      nodeFaces.push([]);
      for (let j = 0; j < faces.length; j++) {
        if (faces[j].indexOf(i) >= 0) {
          nodeFaces[i].push(j);
          totalNodeFaces++;
        }
      }
    }
    textureDimNodeFaces = calcTextureSize(totalNodeFaces);

    let numEdges = 0;
    for (let i = 0; i < nodes.length; i++) {
      numEdges += nodes[i].numBeams();
    }
    textureDimEdges = calcTextureSize(numEdges);

    const numCreases = creases.length;
    textureDimCreases = calcTextureSize(numCreases);

    let numNodeCreases = 0;
    for (let i = 0; i < nodes.length; i++) {
      numNodeCreases += nodes[i].numCreases();
    }
    numNodeCreases += numCreases * 2; // reactions
    textureDimNodeCreases = calcTextureSize(numNodeCreases);

    const numFaces = faces.length;
    textureDimFaces = calcTextureSize(numFaces);

    originalPosition = new Float32Array(textureDim * textureDim * 4);
    position = new Float32Array(textureDim * textureDim * 4);
    lastPosition = new Float32Array(textureDim * textureDim * 4);
    lastLastPosition = new Float32Array(textureDim * textureDim * 4);
    velocity = new Float32Array(textureDim * textureDim * 4);
    lastVelocity = new Float32Array(textureDim * textureDim * 4);
    externalForces = new Float32Array(textureDim * textureDim * 4);
    mass = new Float32Array(textureDim * textureDim * 4);
    meta = new Float32Array(textureDim * textureDim * 4);
    meta2 = new Float32Array(textureDim * textureDim * 4);
    beamMeta = new Float32Array(textureDimEdges * textureDimEdges * 4);

    normals = new Float32Array(textureDimFaces * textureDimFaces * 4);
    faceVertexIndices = new Float32Array(textureDimFaces * textureDimFaces * 4);
    creaseMeta = new Float32Array(textureDimCreases * textureDimCreases * 4);
    nodeFaceMeta = new Float32Array(textureDimNodeFaces * textureDimNodeFaces * 4);
    nominalTriangles = new Float32Array(textureDimFaces * textureDimFaces * 4);
    nodeCreaseMeta = new Float32Array(textureDimNodeCreases * textureDimNodeCreases * 4);
    creaseMeta2 = new Float32Array(textureDimCreases * textureDimCreases * 4);
    creaseGeo = new Float32Array(textureDimCreases * textureDimCreases * 4);
    creaseVectors = new Float32Array(textureDimCreases * textureDimCreases * 4);
    theta = new Float32Array(textureDimCreases * textureDimCreases * 4);
    lastTheta = new Float32Array(textureDimCreases * textureDimCreases * 4);

    for (let i = 0; i < faces.length; i++) {
      const face = faces[i];
      faceVertexIndices[4 * i] = face[0];
      faceVertexIndices[4 * i + 1] = face[1];
      faceVertexIndices[4 * i + 2] = face[2];

      const a = nodes[face[0]].getOriginalPosition();
      const b = nodes[face[1]].getOriginalPosition();
      const c = nodes[face[2]].getOriginalPosition();
      const ab = b.clone().sub(a).normalize();
      const ac = c.clone().sub(a).normalize();
      const bc = c.clone().sub(b).normalize();
      nominalTriangles[4 * i] = Math.acos(ab.dot(ac));
      nominalTriangles[4 * i + 1] = Math.acos(-1 * ab.dot(bc));
      nominalTriangles[4 * i + 2] = Math.acos(ac.dot(bc));

      if (Math.abs(nominalTriangles[4 * i] + nominalTriangles[4 * i + 1] + nominalTriangles[4 * i + 2] - Math.PI) > 0.1) {
        console.warn("bad angles");
      }
    }

    for (let i = 0; i < textureDim * textureDim; i++) {
      mass[4 * i + 1] = 1; // set all fixed by default
    }

    for (let i = 0; i < textureDimCreases * textureDimCreases; i++) {
      if (i >= numCreases) {
        lastTheta[i * 4 + 2] = -1;
        lastTheta[i * 4 + 3] = -1;
        continue;
      }
      lastTheta[i * 4 + 2] = creases[i].getNormal1Index();
      lastTheta[i * 4 + 3] = creases[i].getNormal2Index();
    }

    let index = 0;
    for (let i = 0; i < nodes.length; i++) {
      meta2[4 * i] = index;
      const num = nodeFaces[i].length;
      meta2[4 * i + 1] = num;
      for (let j = 0; j < num; j++) {
        const _index = (index + j) * 4;
        const face = faces[nodeFaces[i][j]];
        nodeFaceMeta[_index] = nodeFaces[i][j];
        nodeFaceMeta[_index + 1] = face[0] === i ? -1 : face[0];
        nodeFaceMeta[_index + 2] = face[1] === i ? -1 : face[1];
        nodeFaceMeta[_index + 3] = face[2] === i ? -1 : face[2];
      }
      index += num;
    }

    index = 0;
    for (let i = 0; i < nodes.length; i++) {
      mass[4 * i] = nodes[i].getSimMass();
      meta[i * 4 + 2] = index;
      const nodeCreases = nodes[i].creases;
      const nodeInvCreases = nodes[i].invCreases;
      meta[i * 4 + 3] = nodeCreases.length + nodeInvCreases.length;

      for (let j = 0; j < nodeCreases.length; j++) {
        nodeCreaseMeta[index * 4] = nodeCreases[j].getIndex();
        nodeCreaseMeta[index * 4 + 1] = nodeCreases[j].getNodeIndex(nodes[i]);
        index++;
      }
      for (let j = 0; j < nodeInvCreases.length; j++) {
        nodeCreaseMeta[index * 4] = nodeInvCreases[j].getIndex();
        nodeCreaseMeta[index * 4 + 1] = nodeInvCreases[j].getNodeIndex(nodes[i]);
        index++;
      }
    }

    for (let i = 0; i < creases.length; i++) {
      const crease = creases[i];
      creaseMeta2[i * 4] = crease.node1.getIndex();
      creaseMeta2[i * 4 + 1] = crease.node2.getIndex();
      creaseMeta2[i * 4 + 2] = crease.edge.nodes[0].getIndex();
      creaseMeta2[i * 4 + 3] = crease.edge.nodes[1].getIndex();
      index++;
    }

    updateOriginalPosition();
    updateMaterials(true);
    updateFixed();
    updateExternalForces();
    updateCreasesMeta(true);
    updateCreaseVectors();
    setCreasePercent(globals.creasePercent);
  }

  return {
    syncNodesAndEdges,
    updateFixed,
    solve,
    render,
    reset
  };
}

// Export for use in modules
export { initDynamicSolver, type DynamicSolver, type Globals };
// Type definitions
import {GPUMath} from "@/simulation/lib/GPUMath";
import {Vector3} from "three";

export interface Node {
  beams: Edge[];
  creases: Crease[];
  invCreases: Crease[];
  _originalPosition: Vector3;
  getIndex(): number;
  numBeams(): number;
  numCreases(): number;
  getSimMass(): number;
  getExternalForce(): Vector3;
  isFixed(): boolean;
  getOriginalPosition(): Vector3;
  getRelativePosition(): Vector3;
}

export interface Edge {
  nodes: [Node, Node];
  getK(): number;
  getD(): number;
  getLength(): number;
  getNaturalFrequency(): number;
  getOtherNode(node: Node): Node;
}

export interface Face extends Array<number> {
  length: 3;
}

export interface Crease {
  edge: Edge;
  node1: Node;
  node2: Node;
  getIndex(): number;
  getK(): number;
  getTargetTheta(): number;
  getNodeIndex(node: Node): number;
  getNormal1Index(): number;
  getNormal2Index(): number;
}

export interface Model {
  getNodes(): Node[];
  getEdges(): Edge[];
  getFaces(): Face[];
  getCreases(): Crease[];
  getPositionsArray(): Float32Array;
  getColorsArray(): Float32Array;
}

export interface VideoAnimator {
  nextFoldAngle(param: number): number;
}

export interface Controls {
  updateCreasePercent(): void;
  setDeltaT(dt: number): void;
}

export interface Globals {
  gpuMath: GPUMath;
  model: Model;
  shouldAnimateFoldPercent: boolean;
  creasePercent: number;
  videoAnimator: VideoAnimator;
  controls: Controls;
  shouldChangeCreasePercent: boolean;
  forceHasChanged: boolean;
  fixedHasChanged: boolean;
  nodePositionHasChanged: boolean;
  creaseMaterialHasChanged: boolean;
  materialHasChanged: boolean;
  shouldCenterGeo: boolean;
  integrationType: string;
  numSteps: number;
  colorMode: string;
  strainClip: number;
  axialStiffness: number;
  faceStiffness: number;
  calcFaceStrain: number;
}
import { GLView, type ExpoWebGLRenderingContext } from "expo-gl";
import * as THREE from "three";
import { Chess, type Square } from "chess.js";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AppState,
  PanResponder,
  PixelRatio,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from "react-native";
import { createNativeRenderer } from "./createNativeRenderer";

type Props = {
  fen: string;
  selectedSquare: Square | null;
  legalTargets: Square[];
  onSquarePress: (square: Square) => void;
  height?: number;
};

type TouchPoint = { pageX: number; pageY: number };

type SceneController = {
  resize: (width: number, height: number) => void;
  updatePosition: (fen: string) => void;
  updateHighlights: (selected: Square | null, targets: Square[]) => void;
  pickSquare: (x: number, y: number) => Square | null;
  orbit: (dx: number, dy: number) => void;
  zoom: (delta: number) => void;
  pan: (dx: number, dy: number) => void;
  render: () => void;
  dispose: () => void;
};

const FILES = "abcdefgh";
const BOARD_SIZE = 8;

function squareCoordinates(square: Square): { x: number; z: number } {
  const file = FILES.indexOf(square[0]);
  const rank = Number(square[1]);
  return { x: file - 3.5, z: 8 - rank - 3.5 };
}

function disposeObject(object: THREE.Object3D): void {
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.geometry.dispose();
    const materials = Array.isArray(child.material)
      ? child.material
      : [child.material];
    materials.forEach((material) => material.dispose());
  });
}

function createPiece(type: string, color: "w" | "b"): THREE.Group {
  const group = new THREE.Group();
  const light = color === "w";
  const body = new THREE.MeshStandardMaterial({
    color: light ? 0xd8c9a8 : 0x292725,
    roughness: 0.58,
    metalness: light ? 0.12 : 0.35,
  });
  const gold = new THREE.MeshStandardMaterial({
    color: light ? 0xb89a60 : 0x8c7042,
    metalness: 0.62,
    roughness: 0.36,
  });

  const cylinder = (
    top: number,
    bottom: number,
    height: number,
    y: number,
    material: THREE.Material = body,
  ) => {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(top, bottom, height, 20),
      material,
    );
    mesh.position.y = y;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);
  };

  cylinder(0.31, 0.37, 0.12, 0.08, gold);
  cylinder(0.23, 0.3, 0.16, 0.21);
  cylinder(0.18, 0.2, 0.28, 0.42);

  if (type === "p") {
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), gold);
    head.position.y = 0.67;
    group.add(head);
  } else if (type === "r") {
    cylinder(0.2, 0.18, 0.12, 0.62, gold);
    const crown = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.18, 0.34),
      body,
    );
    crown.position.y = 0.76;
    group.add(crown);
  } else if (type === "n") {
    const neck = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 5), body);
    neck.position.set(0, 0.72, 0);
    neck.rotation.z = -0.22;
    group.add(neck);
  } else if (type === "b") {
    cylinder(0.12, 0.18, 0.18, 0.65, gold);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), body);
    tip.position.y = 0.82;
    group.add(tip);
  } else if (type === "q" || type === "k") {
    cylinder(0.14, 0.19, 0.16, 0.66, gold);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), body);
    orb.position.y = 0.83;
    group.add(orb);
    if (type === "k") {
      const vertical = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.3, 0.055),
        gold,
      );
      const horizontal = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.055, 0.055),
        gold,
      );
      vertical.position.y = 1.08;
      horizontal.position.y = 1.1;
      group.add(vertical, horizontal);
    }
  }

  return group;
}

function createSceneController(
  gl: ExpoWebGLRenderingContext,
  initialFen: string,
  initialSelected: Square | null,
  initialTargets: Square[],
): SceneController {
  const width = gl.drawingBufferWidth;
  const height = gl.drawingBufferHeight;
  const renderer = createNativeRenderer(gl);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#11100e");
  scene.fog = new THREE.Fog("#11100e", 15, 28);

  const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
  const target = new THREE.Vector3(0, 0, 0);
  camera.position.set(8.8, 10.5, 11.5);
  camera.lookAt(target);

  scene.add(new THREE.HemisphereLight("#d9c9aa", "#29221a", 2.1));
  const keyLight = new THREE.DirectionalLight("#ffe4b4", 2.6);
  keyLight.position.set(-5, 11, 7);
  scene.add(keyLight);
  const rimLight = new THREE.PointLight("#9b7946", 18, 20);
  rimLight.position.set(5, 5, -5);
  scene.add(rimLight);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshStandardMaterial({ color: "#171512", roughness: 0.95 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.38;
  scene.add(floor);

  const board = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(8.35, 0.34, 8.35),
    new THREE.MeshStandardMaterial({
      color: "#4b3825",
      roughness: 0.62,
      metalness: 0.18,
    }),
  );
  base.position.y = -0.19;
  board.add(base);

  const squares: THREE.Mesh[] = [];
  const lightSquare = new THREE.MeshStandardMaterial({
    color: "#c9b58f",
    roughness: 0.82,
  });
  const darkSquare = new THREE.MeshStandardMaterial({
    color: "#51402e",
    roughness: 0.86,
  });

  for (let rank = 0; rank < BOARD_SIZE; rank += 1) {
    for (let file = 0; file < BOARD_SIZE; file += 1) {
      const square = new THREE.Mesh(
        new THREE.BoxGeometry(1, 0.055, 1),
        (file + rank) % 2 === 0 ? lightSquare : darkSquare,
      );
      square.position.set(file - 3.5, 0, rank - 3.5);
      square.userData.square = FILES[file] + String(8 - rank);
      squares.push(square);
      board.add(square);
    }
  }

  const pieces = new THREE.Group();
  const highlights = new THREE.Group();
  board.add(pieces, highlights);
  scene.add(board);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const spherical = new THREE.Spherical();

  const updatePosition = (fen: string) => {
    while (pieces.children.length > 0) {
      const child = pieces.children[0];
      pieces.remove(child);
      disposeObject(child);
    }
    const game = new Chess(fen);
    const rows = game.board();
    rows.forEach((row, rowIndex) => {
      row.forEach((piece, fileIndex) => {
        if (!piece) return;
        const mesh = createPiece(piece.type, piece.color);
        mesh.position.set(fileIndex - 3.5, 0.04, rowIndex - 3.5);
        pieces.add(mesh);
      });
    });
  };

  const updateHighlights = (
    selected: Square | null,
    targets: Square[],
  ) => {
    while (highlights.children.length > 0) {
      const child = highlights.children[0];
      highlights.remove(child);
      disposeObject(child);
    }
    if (selected) {
      const position = squareCoordinates(selected);
      const selectedMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.94, 0.94),
        new THREE.MeshBasicMaterial({
          color: "#e5b84f",
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        }),
      );
      selectedMesh.rotation.x = -Math.PI / 2;
      selectedMesh.position.set(position.x, 0.036, position.z);
      highlights.add(selectedMesh);
    }
    targets.forEach((square) => {
      const position = squareCoordinates(square);
      const dot = new THREE.Mesh(
        new THREE.CircleGeometry(0.13, 20),
        new THREE.MeshBasicMaterial({
          color: "#28623b",
          transparent: true,
          opacity: 0.82,
          depthWrite: false,
        }),
      );
      dot.rotation.x = -Math.PI / 2;
      dot.position.set(position.x, 0.038, position.z);
      highlights.add(dot);
    });
  };

  const resize = (nextWidth: number, nextHeight: number) => {
    const safeWidth = Math.max(1, nextWidth);
    const safeHeight = Math.max(1, nextHeight);
    camera.aspect = safeWidth / safeHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(safeWidth, safeHeight, false);
  };

  const orbit = (dx: number, dy: number) => {
    spherical.setFromVector3(camera.position.clone().sub(target));
    spherical.theta -= dx * 0.006;
    spherical.phi = THREE.MathUtils.clamp(
      spherical.phi - dy * 0.006,
      0.2,
      1.35,
    );
    camera.position.copy(target).add(
      new THREE.Vector3().setFromSpherical(spherical),
    );
    camera.lookAt(target);
  };

  const zoom = (delta: number) => {
    spherical.setFromVector3(camera.position.clone().sub(target));
    spherical.radius = THREE.MathUtils.clamp(
      spherical.radius - delta * 0.012,
      7.5,
      21,
    );
    camera.position.copy(target).add(
      new THREE.Vector3().setFromSpherical(spherical),
    );
    camera.lookAt(target);
  };

  const pan = (dx: number, dy: number) => {
    camera.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
    const scale = camera.position.distanceTo(target) * 0.0018;
    const offset = right.multiplyScalar(-dx * scale).add(
      up.multiplyScalar(dy * scale),
    );
    camera.position.add(offset);
    target.add(offset);
    camera.lookAt(target);
  };

  const pickSquare = (x: number, y: number): Square | null => {
    pointer.set(x * 2 - 1, -(y * 2 - 1));
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(squares, false);
    return hits.length > 0
      ? (hits[0].object.userData.square as Square)
      : null;
  };

  updatePosition(initialFen);
  updateHighlights(initialSelected, initialTargets);

  return {
    resize,
    updatePosition,
    updateHighlights,
    pickSquare,
    orbit,
    zoom,
    pan,
    render: () => {
      renderer.render(scene, camera);
      gl.endFrameEXP();
    },
    dispose: () => {
      disposeObject(scene);
      renderer.dispose();
    },
  };
}

function touchPoints(event: GestureResponderEvent): TouchPoint[] {
  const nativeEvent = event.nativeEvent as unknown as {
    touches?: TouchPoint[];
  };
  return nativeEvent.touches ?? [];
}

function distanceBetween(a: TouchPoint, b: TouchPoint): number {
  return Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
}

export function ChessScene3D({
  fen,
  selectedSquare,
  legalTargets,
  onSquarePress,
  height = 420,
}: Props) {
  const controllerRef = useRef<SceneController | null>(null);
  const frameRef = useRef<number | null>(null);
  const propsRef = useRef({ fen, selectedSquare, legalTargets, onSquarePress });
  const layoutRef = useRef({ width: 1, height });
  const [contextKey, setContextKey] = useState(0);
  const [sceneError, setSceneError] = useState<string | null>(null);
  const multiTouchRef = useRef(false);
  const gestureRef = useRef({
    lastDx: 0,
    lastDy: 0,
    lastDistance: 0,
    lastCentroidX: 0,
    lastCentroidY: 0,
    startX: 0,
    startY: 0,
  });

  propsRef.current = { fen, selectedSquare, legalTargets, onSquarePress };

  const stopLoop = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
  }, []);

  const startLoop = useCallback(() => {
    stopLoop();
    const tick = () => {
      controllerRef.current?.render();
      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
  }, [stopLoop]);

  useEffect(() => {
    controllerRef.current?.updatePosition(fen);
  }, [fen]);

  useEffect(() => {
    controllerRef.current?.updateHighlights(selectedSquare, legalTargets);
  }, [selectedSquare, legalTargets]);

  useEffect(() => {
    const previousState = { current: AppState.currentState };
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active") {
        previousState.current = nextState;
        stopLoop();
        return;
      }
      if (
        previousState.current === "background" ||
        previousState.current === "inactive"
      ) {
        stopLoop();
        setContextKey((key) => key + 1);
      } else {
        startLoop();
      }
      previousState.current = nextState;
    });
    return () => subscription.remove();
  }, [startLoop, stopLoop]);

  useEffect(() => {
    return () => {
      stopLoop();
      controllerRef.current?.dispose();
      controllerRef.current = null;
    };
  }, [contextKey, stopLoop]);

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height: measuredHeight } = event.nativeEvent.layout;
    layoutRef.current = { width, height: measuredHeight };
    controllerRef.current?.resize(
      Math.round(width * PixelRatio.get()),
      Math.round(measuredHeight * PixelRatio.get()),
    );
  };

  const onContextCreate = (gl: ExpoWebGLRenderingContext) => {
    try {
      setSceneError(null);
      const controller = createSceneController(
        gl,
        propsRef.current.fen,
        propsRef.current.selectedSquare,
        propsRef.current.legalTargets,
      );
      controllerRef.current = controller;
      const dimensions = layoutRef.current;
      controller.resize(
        Math.round(dimensions.width * PixelRatio.get()),
        Math.round(dimensions.height * PixelRatio.get()),
      );
      startLoop();
    } catch (error) {
      setSceneError(
        error instanceof Error ? error.message : "Unable to initialize 3D scene.",
      );
    }
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (event) => {
          const point = event.nativeEvent;
          gestureRef.current.startX = point.locationX;
          gestureRef.current.startY = point.locationY;
          gestureRef.current.lastDx = 0;
          gestureRef.current.lastDy = 0;
          const touches = touchPoints(event);
          multiTouchRef.current = touches.length >= 2;
          if (touches.length >= 2) {
            gestureRef.current.lastDistance = distanceBetween(
              touches[0],
              touches[1],
            );
            gestureRef.current.lastCentroidX =
              (touches[0].pageX + touches[1].pageX) / 2;
            gestureRef.current.lastCentroidY =
              (touches[0].pageY + touches[1].pageY) / 2;
          }
        },
        onPanResponderMove: (event, gesture) => {
          const touches = touchPoints(event);
          if (touches.length >= 2) {
            multiTouchRef.current = true;
            const distance = distanceBetween(touches[0], touches[1]);
            const centroidX = (touches[0].pageX + touches[1].pageX) / 2;
            const centroidY = (touches[0].pageY + touches[1].pageY) / 2;
            controllerRef.current?.zoom(
              distance - gestureRef.current.lastDistance,
            );
            controllerRef.current?.pan(
              centroidX - gestureRef.current.lastCentroidX,
              centroidY - gestureRef.current.lastCentroidY,
            );
            gestureRef.current.lastDistance = distance;
            gestureRef.current.lastCentroidX = centroidX;
            gestureRef.current.lastCentroidY = centroidY;
            return;
          }
          const deltaX = gesture.dx - gestureRef.current.lastDx;
          const deltaY = gesture.dy - gestureRef.current.lastDy;
          controllerRef.current?.orbit(deltaX, deltaY);
          gestureRef.current.lastDx = gesture.dx;
          gestureRef.current.lastDy = gesture.dy;
        },
        onPanResponderRelease: (event, gesture) => {
          if (
            !multiTouchRef.current &&
            Math.abs(gesture.dx) < 8 &&
            Math.abs(gesture.dy) < 8
          ) {
            const { width, height: measuredHeight } = layoutRef.current;
            const x = event.nativeEvent.locationX / Math.max(width, 1);
            const y = event.nativeEvent.locationY / Math.max(measuredHeight, 1);
            const square = controllerRef.current?.pickSquare(x, y);
            if (square) propsRef.current.onSquarePress(square);
          }
          multiTouchRef.current = false;
        },
        onPanResponderTerminate: () => undefined,
        onShouldBlockNativeResponder: () => true,
      }),
    [stopLoop],
  );

  return (
    <View
      onLayout={onLayout}
      style={[styles.frame, { height }]}
      {...panResponder.panHandlers}
    >
      <GLView
        key={contextKey}
        style={StyleSheet.absoluteFill}
        msaaSamples={0}
        onContextCreate={onContextCreate}
      />
      {sceneError ? (
        <View style={styles.errorOverlay}>
          <Text style={styles.errorText}>{sceneError}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: "100%",
    overflow: "hidden",
    backgroundColor: "#11100e",
    borderWidth: 1,
    borderColor: "rgba(184,154,96,0.32)",
  },
  errorOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(17,16,14,0.88)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  errorText: {
    color: "#e8d8b8",
    fontSize: 13,
    textAlign: "center",
  },
});

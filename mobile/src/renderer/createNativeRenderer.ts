import type { ExpoWebGLRenderingContext } from "expo-gl";
import * as THREE from "three";

/**
 * Three.js r163+ rejects Expo GL's WebGL2 context because Expo GL 58
 * currently makes it pass instanceof WebGLRenderingContext.
 *
 * Keep the compatibility workaround scoped to the synchronous renderer
 * constructor. Do not patch Three.js or the WebGL prototypes globally.
 * Upstream fix: Expo SDK 59 / expo-gl 59.
 */
export function createNativeRenderer(
  gl: ExpoWebGLRenderingContext,
): THREE.WebGLRenderer {
  const capabilities = gl as unknown as { supportsWebGL2?: boolean };
  const supportsWebGL2 =
    capabilities.supportsWebGL2 === true ||
    (typeof WebGL2RenderingContext !== "undefined" &&
      gl instanceof WebGL2RenderingContext);

  if (!supportsWebGL2) {
    throw new Error(
      "Shah Shqip 3D requires a WebGL2-capable device. Use the 2D fallback on this device.",
    );
  }

  const canvas = {
    width: gl.drawingBufferWidth,
    height: gl.drawingBufferHeight,
    clientWidth: gl.drawingBufferWidth,
    clientHeight: gl.drawingBufferHeight,
    style: {},
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    getContext: () => gl,
  } as unknown as HTMLCanvasElement;

  const globalScope = globalThis as unknown as Record<string, unknown>;
  const originalDescriptor = Object.getOwnPropertyDescriptor(
    globalScope,
    "WebGLRenderingContext",
  );

  // This is the narrowly-scoped workaround reproduced by the Expo issue
  // reporter and confirmed by Expo maintainers on Android and iOS.
  Object.defineProperty(globalScope, "WebGLRenderingContext", {
    configurable: true,
    writable: true,
    value: undefined,
  });
  try {
    const renderer = new THREE.WebGLRenderer({
      canvas,
      context: gl as unknown as WebGLRenderingContext,
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(1);
    renderer.setSize(gl.drawingBufferWidth, gl.drawingBufferHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = false;
    return renderer;
  } finally {
    if (originalDescriptor) {
      Object.defineProperty(
        globalScope,
        "WebGLRenderingContext",
        originalDescriptor,
      );
    } else {
      delete globalScope.WebGLRenderingContext;
    }
  }
}

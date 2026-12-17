import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AutumnSoundscape } from '../audio/soundscape';
import { createCityAndPark } from '../scene/architecture';
import { createCoupleRig } from '../scene/characters';
import {
  CameraMode,
  SWING_POSITION,
  SwingState,
  evaluateCameraRig,
  evaluatePathPoint,
  evaluateWalkCycle,
  stepSwingPendulum,
} from '../scene/narrative';
import { createSceneTextures } from '../scene/textures';
import { createWeatherSystem } from '../scene/weather';

export interface SceneControlState {
  started: boolean;
  isPlaying: boolean;
  progress: number;
  cameraMode: CameraMode;
  rainIntensity: number;
  windStrength: number;
  lanternGlow: number;
  mistDensity: number;
  swingImpulseToken: number;
}

interface CinematicViewportProps {
  controlsState: SceneControlState;
  soundscape: AutumnSoundscape;
  onProgressTick: (nextProgress: number) => void;
  onOrbitSelected: () => void;
}

const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _currentLook = new THREE.Vector3(0, 1.4, 14);

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function CinematicViewport({
  controlsState,
  soundscape,
  onProgressTick,
  onOrbitSelected,
}: CinematicViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const stateRef = useRef(controlsState);
  stateRef.current = controlsState;

  const progressCbRef = useRef(onProgressTick);
  progressCbRef.current = onProgressTick;

  const orbitCbRef = useRef(onOrbitSelected);
  orbitCbRef.current = onOrbitSelected;

  const soundRef = useRef(soundscape);
  soundRef.current = soundscape;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setContextLost(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const bgHex = 0x0c111a;
    scene.background = new THREE.Color(bgHex);
    const fog = new THREE.FogExp2(bgHex, 0.032);
    scene.fog = fog;

    // Studio/Twilight reflections for wet cobblestones, brass, leather, iron
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.34;
    pmremGenerator.dispose();

    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    const camera = new THREE.PerspectiveCamera(38, aspect, 0.15, 160);

    // Initial camera pose matching Act I
    const initCam = evaluateCameraRig('director', stateRef.current.progress, 0);
    camera.position.set(initCam.posX, initCam.posY, initCam.posZ);
    _currentLook.set(initCam.lookX, initCam.lookY, initCam.lookZ);
    camera.lookAt(_currentLook);

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = !isSoftwareGl;
    orbit.dampingFactor = 0.06;
    orbit.maxPolarAngle = Math.PI * 0.49;
    orbit.minDistance = 2.0;
    orbit.maxDistance = 38.0;
    orbit.enabled = stateRef.current.cameraMode === 'orbit';
    orbit.target.copy(_currentLook);

    const handleOrbitStart = () => {
      if (stateRef.current.cameraMode !== 'orbit') {
        orbitCbRef.current();
      }
    };
    orbit.addEventListener('start', handleOrbitStart);

    // Warm/Cool Lighting Rig (1 shadow-casting DirectionalLight + cool HemisphereLight)
    const hemiLight = new THREE.HemisphereLight(0x52698c, 0x161412, 0.72);
    scene.add(hemiLight);

    const moonKey = new THREE.DirectionalLight(0x88a4cc, 0.92);
    moonKey.position.set(14, 24, 12);
    moonKey.castShadow = !isSoftwareGl;
    moonKey.shadow.mapSize.set(1024, 1024);
    moonKey.shadow.camera.near = 2;
    moonKey.shadow.camera.far = 85;
    moonKey.shadow.camera.left = -28;
    moonKey.shadow.camera.right = 28;
    moonKey.shadow.camera.top = 28;
    moonKey.shadow.camera.bottom = -28;
    moonKey.shadow.bias = -0.0005;
    moonKey.shadow.normalBias = 0.02;
    scene.add(moonKey);

    // Build procedural textures, city/park, couple, and weather
    const textures = createSceneTextures(renderer.capabilities.getMaxAnisotropy());
    const cityPark = createCityAndPark(textures, isSoftwareGl);
    scene.add(cityPark.group);

    const couple = createCoupleRig(textures);
    scene.add(couple.root);

    const weather = createWeatherSystem(textures);
    scene.add(weather.group);

    // Subtle soft silhouette rim light trailing gently behind the couple
    const coupleRim = new THREE.PointLight(0x90a8cc, 1.4, 7.5, 1.8);
    coupleRim.position.set(0, 2.4, 20);
    scene.add(coupleRim);

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;
    let walkPhase = 0;
    let lastProgressReport = 0;
    let localProgress = stateRef.current.progress;
    let lastCameraMode = stateRef.current.cameraMode;
    let lastSwingToken = stateRef.current.swingImpulseToken;

    let swingState: SwingState = {
      angle: 0.14,
      angularVelocity: 0.06,
      impulseEnergy: 0,
    };

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 8) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(cityPark.swingHitTarget, false);
      if (hits.length > 0) {
        swingState = {
          ...swingState,
          angularVelocity: swingState.angularVelocity + 0.62,
          impulseEnergy: 1.0,
        };
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    window.addEventListener('resize', handleResize);

    // Software-WebGL frame pacer (never setTimeout right after render)
    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const st = stateRef.current;

      // Detect manual scrubber / chapter jump vs continuous playback
      const jumpedChapterOrScrub = Math.abs(st.progress - localProgress) > 0.035;
      if (Math.abs(st.progress - localProgress) > 0.008) {
        localProgress = st.progress;
      }

      const switchedCamera = st.cameraMode !== lastCameraMode;
      lastCameraMode = st.cameraMode;

      // Advance narrative walk (~68 seconds full poetic walk across city -> park -> swing)
      if (st.started && st.isPlaying && localProgress < 1) {
        localProgress = Math.min(1, localProgress + dt / 68);
      }

      // Throttle React progress HUD updates to ~10Hz
      if (now - lastProgressReport > 95 && Math.abs(localProgress - st.progress) > 0.001) {
        lastProgressReport = now;
        progressCbRef.current(localProgress);
      }

      // Trigger gentle push impulse on antique swing if requested
      if (st.swingImpulseToken !== lastSwingToken) {
        lastSwingToken = st.swingImpulseToken;
        swingState = {
          ...swingState,
          angularVelocity: swingState.angularVelocity + 0.58,
          impulseEnergy: 1.0,
        };
      }

      // Step pendulum physics
      swingState = stepSwingPendulum(swingState, dt, elapsed, st.windStrength);
      cityPark.swingPivot.rotation.x = swingState.angle;

      // Update Couple Kinematics
      const pathSample = evaluatePathPoint(localProgress);
      const effectiveSpeed = st.started && st.isPlaying ? pathSample.speedFactor : 0;
      walkPhase += dt * 3.15 * effectiveSpeed;

      const poseA = evaluateWalkCycle(walkPhase, effectiveSpeed, 1, elapsed);
      const poseB = evaluateWalkCycle(walkPhase + 0.22, effectiveSpeed, -1, elapsed);
      couple.updatePose(poseA, poseB, pathSample.x, pathSample.z, pathSample.yaw, elapsed);

      // Move directional shadow frustum & rim highlight smoothly with couple
      moonKey.target.position.set(pathSample.x, 0, pathSample.z);
      moonKey.target.updateMatrixWorld();
      coupleRim.position.set(
        pathSample.x - Math.sin(pathSample.yaw) * 1.4,
        2.35,
        pathSample.z - Math.cos(pathSample.yaw) * 1.4,
      );

      // Fog & gaslight atmosphere
      fog.density = 0.02 + st.mistDensity * 0.026;
      cityPark.updateAtmosphere(elapsed, st.lanternGlow);

      // Weather particles centered around active focus (couple or swing)
      const weatherFocusX = st.cameraMode === 'swing' ? SWING_POSITION.x : pathSample.x;
      const weatherFocusZ = st.cameraMode === 'swing' ? SWING_POSITION.z : pathSample.z;
      weather.update(
        dt,
        elapsed,
        weatherFocusX,
        weatherFocusZ,
        st.rainIntensity,
        st.windStrength,
        st.mistDensity,
      );

      // Camera Choreography
      const isOrbit = st.cameraMode === 'orbit';
      orbit.enabled = isOrbit;
      if (isOrbit) {
        orbit.update();
      } else {
        const camRig = evaluateCameraRig(st.cameraMode, localProgress, elapsed);
        _camTargetPos.set(camRig.posX, camRig.posY, camRig.posZ);
        _camTargetLook.set(camRig.lookX, camRig.lookY, camRig.lookZ);

        if (jumpedChapterOrScrub || switchedCamera) {
          camera.position.copy(_camTargetPos);
          _currentLook.copy(_camTargetLook);
          camera.fov = camRig.fov;
          camera.updateProjectionMatrix();
        } else {
          const lambda = st.started ? 2.8 : 1.4;
          const alpha = 1 - Math.exp(-lambda * dt);
          camera.position.lerp(_camTargetPos, alpha);
          _currentLook.lerp(_camTargetLook, alpha);
          const nextFov = THREE.MathUtils.damp(camera.fov, camRig.fov, 2.5, dt);
          if (Math.abs(nextFov - camera.fov) > 0.02) {
            camera.fov = nextFov;
            camera.updateProjectionMatrix();
          }
        }
        camera.lookAt(_currentLook);
        orbit.target.copy(_currentLook);
      }

      // Update Procedural Soundscape
      soundRef.current.update(
        elapsed,
        st.rainIntensity,
        st.windStrength,
        walkPhase,
        effectiveSpeed,
        localProgress,
        swingState.angularVelocity,
      );

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      // Draw initial frame then pace
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      orbit.removeEventListener('start', handleOrbitStart);
      orbit.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      cityPark.dispose();
      couple.dispose();
      weather.dispose();
      textures.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (contextLost) {
    return (
      <div
        data-testid="webgl-fallback"
        className="fixed inset-0 flex flex-col items-center justify-center bg-[#0b0e13] px-6 text-center"
      >
        <p className="font-serif-display text-3xl text-[#e6dfd3]">Rue d&apos;Automne</p>
        <p className="mt-3 max-w-md text-sm text-[#9ca3af]">
          WebGL rendering was interrupted or is unavailable on this device. Reload the page to restore the evening scene.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      data-testid="cinematic-canvas-mount"
      className="fixed inset-0 h-full w-full overflow-hidden bg-[#0b0e13]"
      aria-label="Interactive 3D autumn evening cityscape and park"
    />
  );
}

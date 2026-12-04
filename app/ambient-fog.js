export async function loadFog() {
  const [THREE, library] = await Promise.all([
    import("three"),
    import("vanta/dist/vanta.fog.min"),
  ]);

  return (element) => library.default({
    el: element,
    THREE,
    mouseControls: false,
    touchControls: false,
    gyroControls: false,
    minHeight: 160,
    minWidth: 240,
    highlightColor: 0x986044,
    midtoneColor: 0x593326,
    lowlightColor: 0x271816,
    baseColor: 0x140e0d,
    blurFactor: 0.55,
    speed: 0.6,
    zoom: 0.8,
    scale: 2,
  });
}

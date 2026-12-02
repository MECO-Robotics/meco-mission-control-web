export async function createOptimizedCadFile(file: File, signal: AbortSignal): Promise<File> {
  const { loadCadGlb } = await import("./loadCadGeometry");
  const glb = await loadCadGlb(file, signal);
  const baseName = file.name.replace(/\.(step|stp)$/i, "");
  return new File([glb], `${baseName}.glb`, { type: "model/gltf-binary" });
}

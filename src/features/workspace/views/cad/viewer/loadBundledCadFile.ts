import type { CadAssemblyNode, CadMesh } from "./cadGeometry";

export async function loadOptimizedRobotPreview(scope: { projectId?: string | null; seasonId?: string | null }): Promise<File | null> {
  const params = new URLSearchParams();
  if (scope.projectId) params.set("projectId", scope.projectId);
  if (scope.seasonId) params.set("seasonId", scope.seasonId);
  const query = params.size ? `?${params.toString()}` : "";
  const response = await fetch(`/api/cad/optimized-preview${query}`, { credentials: "include" });
  if (response.ok) {
    const sourceName = decodeURIComponent(response.headers.get("X-CAD-Source-Name") ?? "Robot assembly.step");
    return new File([await response.blob()], sourceName.replace(/\.(step|stp)$/i, ".glb"), { type: "model/gltf-binary" });
  }
  if (response.status === 404) return null;
  throw new Error("The optimized CAD preview could not be loaded.");
}

export async function loadBundledMainAssembly(): Promise<File> {
  const bundled = await fetch("/cad/main-assembly.glb.gzdata");
  if (!bundled.ok || !bundled.body) throw new Error("No optimized robot CAD preview is available.");
  if (typeof DecompressionStream === "undefined") throw new Error("This browser cannot decompress the optimized robot CAD preview.");
  const decompressed = bundled.body.pipeThrough(new DecompressionStream("gzip"));
  const blob = await new Response(decompressed).blob();
  return new File([blob], "MAIN ASSEMBLY.glb", { type: "model/gltf-binary" });
}

export async function loadBundledAssemblyHierarchy(meshes: CadMesh[]): Promise<CadAssemblyNode> {
  const response = await fetch("/cad/main-assembly-hierarchy.json");
  if (!response.ok) throw new Error("The assembly hierarchy could not be loaded.");
  const metadata = await response.json() as { meshes: Array<{ vertexCount: number; indexCount: number }>; root: CadAssemblyNode };
  const matches = metadata.meshes.length === meshes.length && meshes.every((mesh, index) => {
    const signature = metadata.meshes[index];
    return signature.vertexCount === mesh.attributes.position.array.length / 3
      && signature.indexCount === mesh.index.array.length;
  });
  if (!matches) throw new Error("The assembly hierarchy does not match this preview.");
  return metadata.root;
}

export async function downloadBundledStep() {
  const response = await fetch("/cad/main-assembly.step.gzdata");
  if (!response.ok || !response.body) throw new Error("STEP source unavailable.");
  const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
  const url = URL.createObjectURL(await new Response(stream).blob());
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "MAIN ASSEMBLY.step";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

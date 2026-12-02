/// <reference types="jest" />

import contract from "../../../../contracts/platform/bootstrap/v1/contract.json";
import { MATERIAL_CATEGORY_OPTIONS } from "../shared/model/workspaceOptions";
import { renderMaterialModal } from "./WorkspaceModals.manufacturing.test.helpers";

describe("Workspace modals - manufacturing and materials", () => {
  it("offers the platform material categories in the editor and inventory filter", () => {
    const categories = contract.properties.materials.items.properties.category.enum;
    const options = categories.map((id) => ({ id, name: id[0].toUpperCase() + id.slice(1) }));
    expect(MATERIAL_CATEGORY_OPTIONS).toEqual(options);

    const categorySelect = renderMaterialModal("create").match(/>Category<\/span><select[^>]*>(.*?)<\/select>/)?.[1];
    const choices = Array.from((categorySelect ?? "").matchAll(/<option value="([^"]+)"[^>]*>([^<]+)<\/option>/g),
      ([, id, name]) => ({ id, name }));
    expect(choices).toEqual(options);
  });

  it("hides the unit field in material create and edit modals", () => {
    expect(renderMaterialModal("create")).not.toContain(">Unit</span>");
    expect(renderMaterialModal("edit")).not.toContain(">Unit</span>");
  });
});

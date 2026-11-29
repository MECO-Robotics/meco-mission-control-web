import { groupSiblingParts } from "../CadAssemblyTree";

describe("CAD viewer sibling part groups", () => {
  const rivet = (id: string, meshIndex: number) => ({
    id,
    label: "3/16\" Blind Rivet (.063\" - .125\" Grip Length, Steel)",
    meshIndex,
    meshIndices: [meshIndex],
    children: [],
    groupingKey: "3/16\" blind rivet (.063\" - .125\" grip length, steel)",
  });

  it("groups repeated parts among siblings and retains each selectable mesh", () => {
    const children = groupSiblingParts("drivetrain-occurrence-1", [
      rivet("rivet-1", 1),
      { id: "gear", label: "Gear", meshIndex: 2, meshIndices: [2], children: [] },
      rivet("rivet-2", 3),
      rivet("rivet-3", 4),
    ]);

    expect(children).toHaveLength(2);
    expect(children[0]).toMatchObject({
      label: "3/16\" Blind Rivet (.063\" - .125\" Grip Length, Steel)",
      partCount: 3,
      meshIndices: [1, 3, 4],
    });
    expect(children[0]?.children.map((child) => child.meshIndex)).toEqual([1, 3, 4]);
  });

  it("keeps identically named parts separate when they belong to different assembly occurrences", () => {
    const left = groupSiblingParts("drivetrain-occurrence-1", [rivet("left-rivet", 1)]);
    const right = groupSiblingParts("drivetrain-occurrence-2", [rivet("right-rivet", 2)]);

    expect(left[0]?.meshIndices).toEqual([1]);
    expect(right[0]?.meshIndices).toEqual([2]);
    expect(left[0]?.id).not.toBe(right[0]?.id);
  });

  it("groups CAD importer occurrence suffixes such as _1 and _2", () => {
    const suffixed = ["rivet", "rivet_1", "rivet_2"].map((name, index) => ({
      id: name,
      label: name,
      meshIndex: index,
      meshIndices: [index],
      children: [],
    }));

    const groups = groupSiblingParts("drivetrain", suffixed);

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ label: "rivet", partCount: 3, meshIndices: [0, 1, 2] });
  });
});

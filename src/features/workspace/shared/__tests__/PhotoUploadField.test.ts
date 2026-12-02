/// <reference types="jest" />

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { PhotoUploadField } from "@/features/workspace/shared/media/PhotoUploadField";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

describe("PhotoUploadField", () => {
  it("renders a photo input and preview controls", () => {
    const markup = renderToStaticMarkup(
      React.createElement(PhotoUploadField, {
        currentUrl: "https://cdn.example.test/photo.png",
        label: "Subsystem photo",
        onUpload: jest.fn(),
        onChange: jest.fn(),
      }),
    );

    expect(markup).toContain("Subsystem photo");
    expect(markup).toContain('type="file"');
    expect(markup).toContain('accept="image/');
    expect(markup).toContain("Clear file");
  });

  it("renders video media previews when the upload accepts video files", () => {
    const markup = renderToStaticMarkup(
      React.createElement(PhotoUploadField, {
        accept: "image/*,video/*",
        currentUrl: "https://cdn.example.test/review-clip.mp4",
        label: "QA report media",
        onUpload: jest.fn(),
        onChange: jest.fn(),
      }),
    );

    expect(markup).toContain("QA report media");
    expect(markup).toContain('accept="image/*,video/*"');
    expect(markup).toContain("<video");
    expect(markup).toContain("controls");
  });
});

it("blocks form submission during upload and ignores a late result from a closed editor", async () => {
  const changeDraft = jest.fn();
  let closeEditor = () => {};
  const layout = jest.spyOn(React, "useLayoutEffect").mockImplementation(effect => { closeEditor = effect() as () => void; });
  const state = jest.spyOn(React, "useState").mockImplementation((initial?: unknown) => [initial, jest.fn()]);
  const ref = jest.spyOn(React, "useRef").mockImplementation(initial => ({ current: initial }));
  const render = (onUpload: () => Promise<string>) => {
    const field = PhotoUploadField({ label: "Profile photo", currentUrl: "", onChange: changeDraft, onUpload });
    return field.props.children[2].props.children[0].props.onChange;
  };
  const input = () => ({ files: [{ name: "photo.png" }], value: "photo.png", setCustomValidity: jest.fn() });
  try {
    let finish!: (uri: string) => void;
    const a = input();
    const pending = render(() => new Promise(resolve => { finish = resolve; }))({ currentTarget: a });
    expect(a.setCustomValidity).toHaveBeenCalledWith("Wait for the upload to finish before saving.");
    closeEditor();
    const b = input();
    await render(async () => "person-b.png")({ currentTarget: b });
    expect(b.setCustomValidity).toHaveBeenLastCalledWith("");
    finish("person-a.png");
    await pending;
    expect(changeDraft.mock.calls).toEqual([["person-b.png"]]);
  } finally {
    layout.mockRestore();
    state.mockRestore();
    ref.mockRestore();
  }
});

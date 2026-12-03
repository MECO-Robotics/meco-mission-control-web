/// <reference types="jest" />

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { createOptimizedCadFile } from "../viewer/createOptimizedCadFile";
import { useCadStepWorkflow } from "../hooks/useCadStepWorkflow";
import { uploadCadStepFile } from "../api/cadStepApi";

jest.mock("../viewer/createOptimizedCadFile");

jest.mock("../api/cadStepApi", () => ({ uploadCadStepFile: jest.fn() }));

it("drops a pending model conversion when the selected file changes", async () => {
  const source = new File(["model"], "original.step");
  let workflow!: ReturnType<typeof useCadStepWorkflow>;
  function Probe() {
    workflow = useCadStepWorkflow({ projectId: "robot", seasonId: "season" });
    if (!workflow.stepFile) workflow.setStepFile(source);
    return null;
  }
  renderToStaticMarkup(React.createElement(Probe));
  let finish!: (file: File) => void;
  jest.mocked(createOptimizedCadFile).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  const pending = workflow.handleStepUpload({ preventDefault() {} } as React.FormEvent<HTMLFormElement>);
  const [, signal] = jest.mocked(createOptimizedCadFile).mock.lastCall!;
  workflow.setStepFile(null);
  expect(signal.aborted).toBe(true);
  finish(new File(["preview"], "original.glb"));
  await pending;
  expect(uploadCadStepFile).not.toHaveBeenCalled();
});

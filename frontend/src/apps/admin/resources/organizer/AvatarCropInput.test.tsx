import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  notify: vi.fn(),
  onChange: vi.fn(),
  value: undefined as unknown,
  crop: vi.fn(),
}));

vi.mock("react-admin", () => ({
  useInput: () => ({ field: { value: mocks.value, onChange: mocks.onChange } }),
  useNotify: () => mocks.notify,
}));

// The real cropper needs layout measurements jsdom cannot provide; this stub
// reports a fixed crop area once when it mounts.
vi.mock("react-easy-crop", async () => {
  const { useEffect, useRef } = await import("react");

  const FakeCropper = ({
    onCropComplete,
  }: {
    onCropComplete: (area: unknown, pixels: unknown) => void;
  }) => {
    const reportRef = useRef(onCropComplete);

    useEffect(() => {
      reportRef.current(
        { x: 0, y: 0, width: 100, height: 100 },
        { x: 10, y: 20, width: 300, height: 300 },
      );
    }, []);

    return <div data-testid="cropper" />;
  };

  return { default: FakeCropper };
});

vi.mock("./avatarCrop.logic", () => ({ cropAvatar: mocks.crop }));

import { AvatarCropInput } from "./AvatarCropInput";

describe("AvatarCropInput", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.value = undefined;
    globalThis.URL.createObjectURL = vi.fn(() => "blob:preview");
    globalThis.URL.revokeObjectURL = vi.fn();
  });

  it("crops the picked file and stores the result in the field", async () => {
    const cropped = new File(["x"], "me.jpg", { type: "image/jpeg" });
    mocks.crop.mockResolvedValue(cropped);

    render(<AvatarCropInput source="media_upload" />);

    fireEvent.change(screen.getByTestId("avatar-file-input"), {
      target: {
        files: [new File(["img"], "me.png", { type: "image/png" })],
      },
    });

    expect(await screen.findByTestId("cropper")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Use picture" }));

    await waitFor(() =>
      expect(mocks.onChange).toHaveBeenCalledWith({
        rawFile: cropped,
        src: "blob:preview",
        title: "me.jpg",
      }),
    );
    expect(mocks.crop).toHaveBeenCalledWith(
      "blob:preview",
      { x: 10, y: 20, width: 300, height: 300 },
      "me.png",
    );
  });

  it("rejects files that are not images", () => {
    render(<AvatarCropInput source="media_upload" />);

    fireEvent.change(screen.getByTestId("avatar-file-input"), {
      target: { files: [new File(["x"], "notes.txt", { type: "text/plain" })] },
    });

    expect(mocks.notify).toHaveBeenCalledWith("Please choose an image file", {
      type: "warning",
    });
    expect(screen.queryByTestId("cropper")).toBeNull();
  });

  it("clears the field when the picture is removed", () => {
    mocks.value = { src: "/media/old.jpg" };

    render(<AvatarCropInput source="media_upload" />);

    fireEvent.click(screen.getByRole("button", { name: "Remove" }));

    expect(mocks.onChange).toHaveBeenCalledWith(null);
  });
});

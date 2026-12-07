export interface CropArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Largest edge of the cropped avatar sent to the server. */
export const AVATAR_OUTPUT_MAX = 1024;

/**
 * Size of the square output image: the cropped area's edge, but never larger
 * than `max`. The server scales to its final size anyway, so there is no need
 * to upload more pixels than that.
 */
export const avatarOutputSize = (
  area: CropArea,
  max: number = AVATAR_OUTPUT_MAX,
): number => Math.max(1, Math.round(Math.min(area.width, area.height, max)));

/** Replaces the file extension with .jpg, keeping the base name. */
export const croppedAvatarFileName = (original: string): string => {
  const base = original.replace(/\.[^./\\]+$/, "");

  return `${base || "avatar"}.jpg`;
};

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener("load", () => resolve(image));
    image.addEventListener("error", () =>
      reject(new Error("Failed to load image")),
    );
    image.src = src;
  });

/** Draws the chosen square area of the image into a JPEG file. */
export const cropAvatar = async (
  src: string,
  area: CropArea,
  fileName: string,
): Promise<File> => {
  const image = await loadImage(src);
  const size = avatarOutputSize(area);

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not supported");

  // Transparent PNG areas become white instead of black in the JPEG.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(
    image,
    area.x,
    area.y,
    area.width,
    area.height,
    0,
    0,
    size,
    size,
  );

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.92),
  );
  if (!blob) throw new Error("Failed to encode image");

  return new File([blob], croppedAvatarFileName(fileName), {
    type: "image/jpeg",
  });
};
